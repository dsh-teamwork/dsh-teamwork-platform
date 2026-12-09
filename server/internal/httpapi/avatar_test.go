package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func squarePNG(t *testing.T, side int) string {
	t.Helper()
	var b bytes.Buffer
	if err := png.Encode(&b, image.NewRGBA(image.Rect(0, 0, side, side))); err != nil {
		t.Fatal(err)
	}
	return b.String()
}

// An avatar is uploaded as the picture itself, served to anyone holding its
// address, and its bytes go when it is replaced, by another or by a drawn
// face, removed or its account is deleted (ADR 0085, 0089).
func TestAvatars(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		ann, _ := e.person("ann@x.io")
		upload := func(body, kind string) response {
			return do(t, ann.client, "PUT", e.url+"/api/profile/avatar", body, map[string]string{"Origin": ann.origin, "Content-Type": kind})
		}
		fetch := func(path string) (*http.Response, []byte) {
			t.Helper()
			res, err := http.Get(e.url + path)
			if err != nil {
				t.Fatal(err)
			}
			defer res.Body.Close()
			b, _ := io.ReadAll(res.Body)
			return res, b
		}

		picture := squarePNG(t, 64)
		first := must(t, upload(picture, "image/png"), 200)["image"].(string)
		if !strings.HasPrefix(first, "/api/avatars/") {
			t.Fatalf("image: %q", first)
		}
		res, body := fetch(first)
		if res.StatusCode != 200 || string(body) != picture || res.Header.Get("Content-Type") != "image/png" ||
			res.Header.Get("X-Content-Type-Options") != "nosniff" || !strings.Contains(res.Header.Get("Cache-Control"), "immutable") {
			t.Fatalf("served: %d %v", res.StatusCode, res.Header)
		}
		if got := must(t, ann.get("/api/auth/session"), 200)["user"].(map[string]any)["image"]; got != first {
			t.Fatalf("session image: %v", got)
		}
		teamID := newTeam(t, ann, "Faces")
		if got := must(t, ann.get("/api/teams/"+teamID), 200)["members"].([]any)[0].(map[string]any)["image"]; got != first {
			t.Fatalf("member image: %v", got)
		}
		// Whatever names the person carries their picture: a document's and
		// a comment's author, and an artifact's owner.
		kb := "/api/teams/" + teamID + "/knowledge"
		space := must(t, ann.post(kb+"/spaces", map[string]string{"name": "Faces"}), 201)["id"].(string)
		doc := must(t, ann.post(kb+"/documents", map[string]any{"spaceId": space, "title": "Faces", "text": "Hello"}), 201)["id"].(string)
		if got := must(t, ann.get(kb+"/documents/"+doc), 200)["versions"].([]any)[0].(map[string]any)["author"].(map[string]any)["image"]; got != first {
			t.Fatalf("author image: %v", got)
		}
		if got := must(t, ann.get(kb), 200)["spaces"].([]any)[0].(map[string]any)["documents"].([]any)[0].(map[string]any)["updatedBy"].(map[string]any)["image"]; got != first {
			t.Fatalf("the tree's updatedBy image: %v", got)
		}
		if got := must(t, ann.get(kb+"/documents/"+doc), 200)["updatedBy"].(map[string]any)["image"]; got != first {
			t.Fatalf("the document's updatedBy image: %v", got)
		}
		if got := must(t, ann.get(kb+"/spaces/"+space+"/documents"), 200)["rows"].([]any)[0].(map[string]any)["updatedBy"].(map[string]any)["id"]; got == "" || got == nil {
			t.Fatalf("a row's updatedBy: %v", got)
		}
		if got := must(t, ann.post(kb+"/documents/"+doc+"/comments", map[string]any{"version": 1, "body": "Hi"}), 201)["author"].(map[string]any)["image"]; got != first {
			t.Fatalf("comment author image: %v", got)
		}
		artifact := must(t, publish(t, e.pluginFor(ann), "/api/teams/"+teamID+"/artifacts", map[string]any{"title": "Faces", "kind": "svg"}, map[string]string{"index.svg": "<svg/>"}), 201)["id"].(string)
		if got := must(t, ann.get("/api/teams/"+teamID+"/artifacts/"+artifact), 200)["owner"].(map[string]any)["image"]; got != first {
			t.Fatalf("owner image: %v", got)
		}

		refused(t, "bytes that are no picture", upload("<svg xmlns='http://www.w3.org/2000/svg'/>", "image/png"), 400, "avatar_invalid")
		refused(t, "a picture over 512 KiB", upload(picture+strings.Repeat("x", 512<<10), "image/png"), 413, "payload_too_large")

		second := must(t, upload(squarePNG(t, 32), "image/png"), 200)["image"].(string)
		if res, _ := fetch(first); res.StatusCode != 404 {
			t.Fatalf("the replaced avatar is still served: %d", res.StatusCode)
		}
		if res, _ := fetch(second); res.StatusCode != 200 {
			t.Fatalf("the new avatar: %d", res.StatusCode)
		}

		// A drawn face replaces the picture, which goes (ADR 0089); a value
		// that is not a face's shape is refused.
		face := func(f string) response {
			return ann.send("PUT", "/api/profile/face", map[string]string{"face": f})
		}
		if v := must(t, face("pf:tide.bun.left"), 200); v["image"] != "pf:tide.bun.left" {
			t.Fatalf("face: %v", v)
		}
		if res, _ := fetch(second); res.StatusCode != 404 {
			t.Fatalf("the avatar a face replaced is still served: %d", res.StatusCode)
		}
		if got := must(t, ann.get("/api/teams/"+teamID), 200)["members"].([]any)[0].(map[string]any)["image"]; got != "pf:tide.bun.left" {
			t.Fatalf("member face: %v", got)
		}
		for _, bad := range []string{"pf:tide.bun", "pf:Tide.bun.left", "pf:tide.mohawk.left", "tw:tide", "https://example.com/x.png", "/api/avatars/abc", ""} {
			refused(t, "face "+bad, face(bad), 400, "face_invalid")
		}
		must(t, face("pf:orbit.long.right"), 200)

		if v := must(t, ann.send("DELETE", "/api/profile/avatar", nil), 200); v["image"] != nil {
			t.Fatalf("removed: %v", v)
		}

		third := must(t, upload(picture, "image/png"), 200)["image"].(string)
		must(t, ann.send("DELETE", "/api/teams/"+teamID, map[string]string{"confirm": "Faces"}), 204)
		must(t, ann.send("DELETE", "/api/profile", map[string]string{"confirm": "ann@x.io"}), 204)
		if res, _ := fetch(third); res.StatusCode != 404 {
			t.Fatalf("a deleted account's avatar is still served: %d", res.StatusCode)
		}
		if res, _ := fetch("/api/avatars/not..an-id"); res.StatusCode != 404 {
			t.Fatalf("a malformed id: %d", res.StatusCode)
		}
	})
}

// googleHosts sends Google's hosts to a stub, keeping the path.
type googleHosts struct{ stub *url.URL }

func (g googleHosts) RoundTrip(r *http.Request) (*http.Response, error) {
	switch r.URL.Host {
	case "oauth2.googleapis.com", "www.googleapis.com", "lh3.googleusercontent.com":
		r = r.Clone(r.Context())
		r.URL.Scheme, r.URL.Host, r.Host = g.stub.Scheme, g.stub.Host, g.stub.Host
		return http.DefaultTransport.RoundTrip(r)
	}
	return nil, &url.Error{Op: "Get", URL: r.URL.String(), Err: io.ErrUnexpectedEOF}
}

// Signing in with Google keeps a copy of its picture as the account's avatar,
// so no client loads it from Google (ADR 0087): on the first sign-in, and on
// one whose account still points at Google; an account whose owner removed
// the picture stays without one, and one whose owner chose a face keeps it.
func TestGooglePictureIsKept(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		picture := squarePNG(t, 32)
		var userinfo map[string]any
		stub := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/token":
				w.Header().Set("Content-Type", "application/json")
				json.NewEncoder(w).Encode(map[string]any{"access_token": "stub", "token_type": "Bearer", "expires_in": 3600})
			case "/oauth2/v2/userinfo":
				w.Header().Set("Content-Type", "application/json")
				json.NewEncoder(w).Encode(userinfo)
			case "/a/face=s512-c":
				w.Write([]byte(picture))
			default:
				http.NotFound(w, r)
			}
		}))
		t.Cleanup(stub.Close)
		to, _ := url.Parse(stub.URL)
		google := auth.NewGoogle("id", "secret", "http://unused.test", &http.Client{Transport: googleHosts{to}})
		e := start(t, d, options{google: google})
		const googlePicture = "https://lh3.googleusercontent.com/a/face=s96-c"

		signIn := func(subject, email string) any {
			t.Helper()
			userinfo = map[string]any{"id": subject, "email": email, "verified_email": true, "name": "Ada", "picture": googlePicture}
			jar, _ := cookiejar.New(nil)
			c := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
			req, err := http.NewRequest(http.MethodGet, e.url+"/api/auth/google", nil)
			if err != nil {
				t.Fatal(err)
			}
			req.Header.Set("Accept-Language", "zh-SG")
			res, err := c.Do(req)
			if err != nil {
				t.Fatal(err)
			}
			res.Body.Close()
			away, _ := url.Parse(res.Header.Get("Location"))
			res, err = c.Get(e.url + auth.GoogleCallbackPath + "?code=c&state=" + url.QueryEscape(away.Query().Get("state")))
			if err != nil {
				t.Fatal(err)
			}
			res.Body.Close()
			if res.StatusCode != http.StatusFound || res.Header.Get("Location") != "/teams" {
				t.Fatalf("callback: %d %s", res.StatusCode, res.Header.Get("Location"))
			}
			return must(t, do(t, c, "GET", e.url+"/api/auth/session", nil, nil), 200)["user"].(map[string]any)["image"]
		}
		served := func(image any) {
			t.Helper()
			path, _ := image.(string)
			if !strings.HasPrefix(path, "/api/avatars/") {
				t.Fatalf("image %v", image)
			}
			res, err := http.Get(e.url + path)
			if err != nil {
				t.Fatal(err)
			}
			b, _ := io.ReadAll(res.Body)
			res.Body.Close()
			if string(b) != picture {
				t.Fatalf("served %d bytes", len(b))
			}
		}

		served(signIn("g-ada", "ada@x.io"))
		if locale := d.Client.User.Query().OnlyX(context.Background()).Locale; locale == nil || *locale != "zh-CN" {
			t.Fatal("Google registration lost the initiating browser language")
		}

		ctx := context.Background()
		bob := d.Client.User.Create().SetEmail("bob@x.io").SetImage(googlePicture).SaveX(ctx)
		d.Client.Identity.Create().SetProvider("google").SetSubject("g-bob").SetUserID(bob.ID).ExecX(ctx)
		served(signIn("g-bob", "bob@x.io"))

		// A face its owner chose is theirs, as a removed picture is.
		di := d.Client.User.Create().SetEmail("di@x.io").SetImage("pf:tide.bun.left").SaveX(ctx)
		d.Client.Identity.Create().SetProvider("google").SetSubject("g-di").SetUserID(di.ID).ExecX(ctx)
		if image := signIn("g-di", "di@x.io"); image != "pf:tide.bun.left" {
			t.Fatalf("a chosen face was replaced: %v", image)
		}

		cy := d.Client.User.Create().SetEmail("cy@x.io").SaveX(ctx)
		d.Client.Identity.Create().SetProvider("google").SetSubject("g-cy").SetUserID(cy.ID).ExecX(ctx)
		if image := signIn("g-cy", "cy@x.io"); image != nil {
			t.Fatalf("a removed picture came back: %v", image)
		}
	})
}
