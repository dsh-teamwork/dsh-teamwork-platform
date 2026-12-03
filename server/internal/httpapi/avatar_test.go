package httpapi_test

import (
	"bytes"
	"image"
	"image/png"
	"io"
	"net/http"
	"strings"
	"testing"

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
// address, and its bytes go when it is replaced, removed or its account is
// deleted (ADR 0085).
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

		if v := must(t, ann.send("DELETE", "/api/profile/avatar", nil), 200); v["image"] != nil {
			t.Fatalf("removed: %v", v)
		}
		if res, _ := fetch(second); res.StatusCode != 404 {
			t.Fatalf("the removed avatar is still served: %d", res.StatusCode)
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
