package httpapi_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/artifacts"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// publish is the plugin's upload: a meta part and one part per file.
func publish(t *testing.T, p *plugin, path string, meta map[string]any, files map[string]string) response {
	t.Helper()
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	m, _ := json.Marshal(meta)
	w.WriteField("meta", string(m))
	for name, content := range files {
		part, _ := w.CreateFormFile(name, filepath.Base(name))
		part.Write([]byte(content))
	}
	w.Close()
	h := p.headers()
	h["Content-Type"] = w.FormDataContentType()
	return do(t, http.DefaultClient, "POST", p.e.url+path, body.String(), h)
}

// fetch is a browser loading a view address: no cookie, whatever host it names.
func fetch(t *testing.T, address, host string, header map[string]string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest("GET", address, nil)
	if err != nil {
		t.Fatal(err)
	}
	if host != "" {
		req.Host = host
	}
	for k, v := range header {
		req.Header.Set(k, v)
	}
	res, err := (&http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}).Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return res, string(b)
}

const artifactHTML = `<!doctype html><link rel="stylesheet" href="style.css"><h1>Q4</h1>`

func TestArtifactsArePrivateToTheirOwner(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		store := objectstore.Local{Dir: t.TempDir()}
		e := start(t, d, options{objects: store})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Artifacts")
		a, _ := e.person("a@x.io")
		b, _ := e.person("b@x.io")
		for _, person := range []*browser{a, b} {
			_, token := invite(t, admin, teamID)
			admitByInvite(t, admin, person, token)
		}
		pa, pb := e.pluginFor(a), e.pluginFor(b)
		base := "/api/teams/" + teamID + "/artifacts"
		files := map[string]string{"index.html": artifactHTML, "style.css": "h1{color:red}"}

		created := must(t, publish(t, pa.as(map[string]string{"Teamwork-Session": "s-1", "Teamwork-Computer": "MacBook"}), base, map[string]any{"title": "Q4 usage", "kind": "html", "note": "first"}, files), 201)
		id := created["id"].(string)
		if created["version"].(float64) != 1 {
			t.Fatalf("created %v", created)
		}

		// Its owner lists and reads it; a teammate neither lists, reads, views
		// nor adds to it. The team's admin reads it by its link (ADR 0082) but
		// lists only what a member would (ADR 0106), and their agent adds no
		// version to it.
		mine := must(t, a.get(base), 200)["artifacts"].([]any)
		if len(mine) != 1 || mine[0].(map[string]any)["sharing"] != "private" {
			t.Fatalf("mine %v", mine)
		}
		for who, c := range map[string]*browser{"teammate": b, "admin": admin} {
			if got := must(t, c.get(base), 200)["artifacts"].([]any); len(got) != 0 {
				t.Fatalf("%s lists %v", who, got)
			}
		}
		refused(t, "teammate views", b.post(base+"/"+id+"/versions/1/view", nil), 404, "artifact_not_found")
		refused(t, "teammate reads", b.get(base+"/"+id), 404, "artifact_not_found")
		if gov := must(t, admin.get(base+"/"+id), 200); gov["access"] != "admin" || len(gov["versions"].([]any)) != 1 {
			t.Fatalf("admin's view %v", gov)
		}
		adminView := must(t, admin.post(base+"/"+id+"/versions/1/view", nil), 200)["url"].(string)
		if res, _ := fetch(t, adminView, "", nil); res.StatusCode != 200 {
			t.Fatalf("admin's view address %d", res.StatusCode)
		}
		refused(t, "teammate adds a version", publish(t, pb, base+"/"+id+"/versions", map[string]any{"kind": "html", "baseVersion": 1}, files), 404, "artifact_not_found")
		refused(t, "admin's agent adds a version", publish(t, e.pluginFor(admin), base+"/"+id+"/versions", map[string]any{"kind": "html", "baseVersion": 1}, files), 404, "artifact_not_found")

		// A version goes on top of the current one only.
		files["index.html"] = artifactHTML + "<p>v2</p>"
		must(t, publish(t, pa.as(map[string]string{"Teamwork-Session": "s-2"}), base+"/"+id+"/versions", map[string]any{"kind": "html", "baseVersion": 1, "note": "second"}, files), 201)
		refused(t, "a stale base", publish(t, pa, base+"/"+id+"/versions", map[string]any{"kind": "html", "baseVersion": 1}, files), 409, "artifact_stale")
		detail := must(t, a.get(base+"/"+id), 200)
		versions := detail["versions"].([]any)
		if detail["currentVersion"].(float64) != 2 || len(versions) != 2 || versions[0].(map[string]any)["note"] != "second" {
			t.Fatalf("detail %v", detail)
		}
		// Each records who made it and from where (ADR 0090).
		second, first := versions[0].(map[string]any), versions[1].(map[string]any)
		if second["actor"] != "agent" || second["client"] != "plugin" || second["sessionId"] != "s-2" || first["sessionId"] != "s-1" || first["computer"] != "MacBook" {
			t.Fatalf("versions %v", versions)
		}

		// The unchanged stylesheet is stored once.
		objects, _ := filepath.Glob(filepath.Join(store.Dir, "teams", teamID, "pages", "*"))
		if len(objects) != 3 {
			t.Fatalf("%d objects, want 3 (two artifacts and one stylesheet)", len(objects))
		}

		// Version 1 is served as it was, sandboxed, from its view address.
		view := must(t, a.post(base+"/"+id+"/versions/1/view", nil), 200)
		address := view["url"].(string)
		res, body := fetch(t, address, "", map[string]string{"Cookie": "dsh-teamwork.session=whatever"})
		if res.StatusCode != 200 || body != artifactHTML {
			t.Fatalf("view: %d %q", res.StatusCode, body)
		}
		h := res.Header
		// An artifact may save a file it makes (a deck's PowerPoint export), and nothing more: never its viewer's origin, the
		// top window or a popup outside the sandbox.
		sandbox := strings.Split(strings.Split(h.Get("Content-Security-Policy"), ";")[0], " ")
		if !slices.Contains(sandbox, "allow-downloads") || slices.ContainsFunc(sandbox, func(f string) bool {
			return f == "allow-same-origin" || strings.HasPrefix(f, "allow-top-navigation") || f == "allow-popups-to-escape-sandbox"
		}) {
			t.Fatalf("sandbox flags: %v", sandbox)
		}
		if csp := h.Get("Content-Security-Policy"); !strings.HasPrefix(csp, "sandbox allow-scripts") || strings.Contains(csp, "allow-same-origin") || !strings.Contains(csp, "frame-ancestors "+e.url) {
			t.Fatalf("CSP %q", csp)
		}
		// Its scripts may fetch its own folder (a film's player reads its clips) and the CDNs, and no other address on
		// this server: never the API. The fetch comes from origin null, which only * admits, and carries no cookie.
		if connect := cspDirective(h.Get("Content-Security-Policy"), "connect-src"); !slices.Contains(connect, address) || slices.ContainsFunc(connect, func(f string) bool {
			return f == "'self'" || f == e.url || f == e.url+"/" || f == "*"
		}) {
			t.Fatalf("connect-src %v", connect)
		}
		if h.Get("Access-Control-Allow-Origin") != "*" || h.Get("Access-Control-Allow-Credentials") != "" {
			t.Fatalf("CORS headers %v", h)
		}
		if h.Get("X-Frame-Options") != "" || h.Get("Set-Cookie") != "" || h.Get("X-Content-Type-Options") != "nosniff" || h.Get("Cache-Control") != "private, no-cache" {
			t.Fatalf("headers %v", h)
		}
		// The sandboxed artifact has an opaque origin, so to the browser its own deck.js or style.css is another site's:
		// a same-site resource policy blocks every file but the entry (net::ERR_BLOCKED_BY_RESPONSE.NotSameSite).
		if got := h.Get("Cross-Origin-Resource-Policy"); got != "cross-origin" {
			t.Fatalf("Cross-Origin-Resource-Policy %q blocks the artifact's own files", got)
		}
		if res, body := fetch(t, address+"style.css", "", nil); res.StatusCode != 200 || body != "h1{color:red}" || !strings.HasPrefix(res.Header.Get("Content-Type"), "text/css") {
			t.Fatalf("stylesheet: %d %q", res.StatusCode, body)
		}
		if res, _ := fetch(t, address, "", map[string]string{"If-None-Match": h.Get("ETag")}); res.StatusCode != 304 {
			t.Fatalf("revalidation: %d", res.StatusCode)
		}
		for _, bad := range []string{address + "missing.css", address + "..%2Fsecret", strings.TrimSuffix(address, "/") + "x/"} {
			if res, _ := fetch(t, bad, "", nil); res.StatusCode != 404 {
				t.Fatalf("%s: %d", bad, res.StatusCode)
			}
		}
		if res, _ := fetch(t, strings.TrimSuffix(address, "/"), "", nil); res.StatusCode != 302 {
			t.Fatalf("no trailing slash: %d", res.StatusCode)
		}

		// A view address dies with its hour, and with its reader's membership.
		u, _ := url.Parse(address)
		token := strings.Split(strings.TrimPrefix(u.Path, "/a/"), "/")[0]
		claims, err := auth.NewSealer(secret, nil).Open(auth.ArtifactView, token)
		if err != nil {
			t.Fatal(err)
		}
		old, _, _ := auth.NewSealer(secret, func() time.Time { return time.Now().Add(-2 * time.Hour) }).Seal(auth.ArtifactView, claims, auth.ArtifactViewTTL)
		if res, _ := fetch(t, e.url+"/a/"+old+"/", "", nil); res.StatusCode != 404 {
			t.Fatalf("expired address: %d", res.StatusCode)
		}
		other := newTeam(t, a, "Elsewhere")
		claims.Team = other
		moved, _, _ := auth.NewSealer(secret, nil).Seal(auth.ArtifactView, claims, auth.ArtifactViewTTL)
		if res, _ := fetch(t, e.url+"/a/"+moved+"/", "", nil); res.StatusCode != 404 {
			t.Fatalf("another team's id: %d", res.StatusCode)
		}
		var aID string
		for _, m := range must(t, admin.get("/api/teams/"+teamID), 200)["members"].([]any) {
			if m.(map[string]any)["email"] == "a@x.io" {
				aID = m.(map[string]any)["userId"].(string)
			}
		}
		must(t, admin.send("DELETE", "/api/teams/"+teamID+"/members/"+aID, nil), 204)
		if res, _ := fetch(t, address, "", nil); res.StatusCode != 404 {
			t.Fatalf("after leaving the team: %d", res.StatusCode)
		}
	})
}

func TestArtifactUploadsAreRefusedBeforeStoring(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		store := objectstore.Local{Dir: t.TempDir()}
		e := start(t, d, options{objects: store})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Artifacts")
		p := e.pluginFor(admin)
		base := "/api/teams/" + teamID + "/artifacts"
		html := map[string]any{"title": "T", "kind": "html"}
		for what, c := range map[string]struct {
			meta  map[string]any
			files map[string]string
		}{
			"a path out of the artifact":     {html, map[string]string{"index.html": "x", "../x.css": "y"}},
			"a hidden file":                  {html, map[string]string{"index.html": "x", ".env": "y"}},
			"a type an artifact never uses":  {html, map[string]string{"index.html": "x", "run.exe": "y"}},
			"no entry":                       {html, map[string]string{"main.html": "x"}},
			"markdown, which is knowledge's": {map[string]any{"title": "T", "kind": "markdown"}, map[string]string{"index.md": "# x"}},
			"no title":                       {map[string]any{"kind": "svg"}, map[string]string{"index.svg": "<svg/>"}},
			"an unknown kind":                {map[string]any{"title": "T", "kind": "pdf"}, map[string]string{"index.html": "x"}},
		} {
			refused(t, what, publish(t, p, base, c.meta, c.files), 400, "invalid_request")
		}
		defer func(q int64) { artifacts.TeamQuota = q }(artifacts.TeamQuota)
		artifacts.TeamQuota = 10
		refused(t, "past the team's quota", publish(t, p, base, map[string]any{"title": "T", "kind": "svg"}, map[string]string{"index.svg": "<svg>too much</svg>"}), 413, "artifact_team_full")
		artifacts.TeamQuota = 1 << 30
		refused(t, "a file over 32 MiB", publish(t, p, base, html, map[string]string{"index.html": strings.Repeat("x", artifacts.MaxFileSize+1)}), 413, "artifact_too_large")
		if entries, _ := os.ReadDir(filepath.Join(store.Dir, "teams")); len(entries) != 0 {
			t.Fatalf("refused uploads stored %d team directories", len(entries))
		}
		// The browser's session publishes nothing: artifacts come from a DSH.
		refused(t, "a session uploads", admin.post(base, "x"), 400, "invalid_request")
	})
}

func TestArtifactsHaveAHostOfTheirOwn(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		const content = "artifacts.test"
		// An edition that serves every subdomain of the content host's domain
		// (as the hosted one serves cloud computers) still never gets it.
		edition := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusTeapot) })
		e := start(t, d, options{contentURL: "http://" + content, subdomains: map[string]http.Handler{"test": edition}})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Artifacts")
		base := "/api/teams/" + teamID + "/artifacts"
		id := must(t, publish(t, e.pluginFor(admin), base, map[string]any{"title": "T", "kind": "svg"}, map[string]string{"index.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>"}), 201)["id"].(string)
		address := must(t, admin.post(base+"/"+id+"/versions/1/view", nil), 200)["url"].(string)
		if !strings.HasPrefix(address, "http://"+content+"/a/") {
			t.Fatalf("address %s", address)
		}
		path := strings.TrimPrefix(address, "http://"+content)
		if res, body := fetch(t, e.url+path, content, nil); res.StatusCode != 200 || !strings.HasPrefix(body, "<svg") || res.Header.Get("Content-Type") != "image/svg+xml" {
			t.Fatalf("content host: %d %s", res.StatusCode, body)
		}
		if res, _ := fetch(t, e.url+path, "", nil); res.StatusCode != 404 {
			t.Fatalf("the site's own host serves an artifact: %d", res.StatusCode)
		}
		if res, _ := fetch(t, e.url+"/api/teams", content, nil); res.StatusCode != 404 {
			t.Fatalf("the content host serves the API: %d", res.StatusCode)
		}
		if res, body := fetch(t, e.url+"/robots.txt", content, nil); res.StatusCode != 200 || !strings.Contains(body, "Disallow: /") {
			t.Fatalf("robots: %d %s", res.StatusCode, body)
		}
		if res, _ := fetch(t, e.url+"/", "computer.test", nil); res.StatusCode != http.StatusTeapot {
			t.Fatalf("the edition's other subdomains: %d", res.StatusCode)
		}
	})
}

// An edition's runtime reaches an HTML artifact's entry alone, on both hosts
// /a/ is served from, and without one every file is served as stored.
func TestTheRuntimeIsInjectedIntoHTMLEntriesOnly(t *testing.T) {
	const content = "artifacts.test"
	js := []byte("window.dsh = {};")
	for _, c := range []struct {
		name, contentURL, host string
		runtime                []byte
	}{
		{"none", "", "", nil},
		{"the site's own host", "", "", js},
		{"a host of their own", "http://" + content, content, js},
	} {
		testdb.Each(t, func(t *testing.T, d *testdb.DB) {
			e := start(t, d, options{contentURL: c.contentURL, runtime: c.runtime})
			admin := e.admin("admin@x.io")
			teamID := newTeam(t, admin, "Runtime")
			base := "/api/teams/" + teamID + "/artifacts"
			p := e.pluginFor(admin)
			page := "<!doctype html><script>first()</script>"
			html := must(t, publish(t, p, base, map[string]any{"title": "H", "kind": "html"}, map[string]string{"index.html": page, "more.html": page, "app.js": "x()"}), 201)["id"].(string)
			svg := must(t, publish(t, p, base, map[string]any{"title": "S", "kind": "svg"}, map[string]string{"index.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>"}), 201)["id"].(string)
			view := func(id string) string {
				u, _ := url.Parse(must(t, admin.post(base+"/"+id+"/versions/1/view", nil), 200)["url"].(string))
				return e.url + u.Path
			}
			res, body := fetch(t, view(html), c.host, nil)
			if c.runtime == nil {
				if body != page || res.Header.Get("Content-Length") != fmt.Sprint(len(page)) {
					t.Fatalf("%s: the entry is not as stored: %q", c.name, body)
				}
				if res, _ := fetch(t, e.url+"/_rt/x.js", c.host, nil); res.StatusCode != 404 {
					t.Fatalf("%s: a runtime route without a runtime: %d", c.name, res.StatusCode)
				}
				return
			}
			sum := sha256.Sum256(js)
			src := "/_rt/" + hex.EncodeToString(sum[:]) + ".js"
			want := `<!doctype html><script src="` + src + `"></script><script>first()</script>`
			if res.StatusCode != 200 || body != want || res.Header.Get("Content-Length") != fmt.Sprint(len(want)) {
				t.Fatalf("%s: entry %d %q", c.name, res.StatusCode, body)
			}
			etag := res.Header.Get("ETag")
			if !strings.Contains(etag, hex.EncodeToString(sum[:])) {
				t.Fatalf("%s: the ETag %s does not name the runtime", c.name, etag)
			}
			if res, _ := fetch(t, view(html), c.host, map[string]string{"If-None-Match": etag}); res.StatusCode != 304 {
				t.Fatalf("%s: revalidation %d", c.name, res.StatusCode)
			}
			for _, f := range []string{"more.html", "app.js"} {
				if _, body := fetch(t, view(html)+f, c.host, nil); strings.Contains(body, "_rt") {
					t.Fatalf("%s: %s was rewritten: %q", c.name, f, body)
				}
			}
			if _, body := fetch(t, view(svg), c.host, nil); strings.Contains(body, "_rt") {
				t.Fatalf("%s: an SVG was rewritten: %q", c.name, body)
			}
			res, body = fetch(t, e.url+src, c.host, nil)
			if res.StatusCode != 200 || body != string(js) || !strings.Contains(res.Header.Get("Cache-Control"), "immutable") || !strings.HasPrefix(res.Header.Get("Content-Type"), "text/javascript") {
				t.Fatalf("%s: runtime %d %q %v", c.name, res.StatusCode, body, res.Header)
			}
			if res, _ := fetch(t, e.url+"/_rt/0.js", c.host, nil); res.StatusCode != 404 {
				t.Fatalf("%s: another digest: %d", c.name, res.StatusCode)
			}
			if c.host != "" {
				if res, _ := fetch(t, e.url+src, "", nil); res.StatusCode != 404 {
					t.Fatalf("the site's own host serves the runtime beside a content host: %d", res.StatusCode)
				}
			}
		})
	}
}

// joined is a person who joined the team, with their id.
func joined(t *testing.T, e *env, admin *browser, teamID, email string) (*browser, string) {
	t.Helper()
	b, id := e.person(email)
	_, token := invite(t, admin, teamID)
	admitByInvite(t, admin, b, token)
	return b, id
}

func listed(t *testing.T, b *browser, path string) []string {
	t.Helper()
	var ids []string
	for _, p := range must(t, b.get(path), 200)["artifacts"].([]any) {
		ids = append(ids, p.(map[string]any)["id"].(string))
	}
	return ids
}

func TestArtifactSharingAdmitsOnlyWhomItNames(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		store := objectstore.Local{Dir: t.TempDir()}
		e := start(t, d, options{objects: store})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Artifacts")
		a, _ := joined(t, e, admin, teamID, "a@x.io")
		b, bID := joined(t, e, admin, teamID, "b@x.io")
		c, cID := joined(t, e, admin, teamID, "c@x.io")
		_, outsiderID := e.person("out@x.io")
		pa, pb := e.pluginFor(a), e.pluginFor(b)
		base := "/api/teams/" + teamID + "/artifacts"
		shared := map[string]string{"index.html": "<h1>v1</h1>", "logo.svg": "<svg/>"}
		id := must(t, publish(t, pa, base, map[string]any{"title": "Plan", "kind": "html"}, shared), 201)["id"].(string)
		artifact := base + "/" + id
		share := func(who *browser, mode string, members ...string) response {
			body := map[string]any{"mode": mode}
			if members != nil {
				body["members"] = members
			}
			return who.send("PUT", artifact+"/sharing", body)
		}
		reads := func(who *browser) bool {
			r := who.get(artifact)
			return r.status == 200 && len(r.json(t)["versions"].([]any)) > 0
		}

		// Chosen members read it and add to it; nobody else does.
		must(t, share(a, "members", bID), 204)
		if !reads(b) || reads(c) {
			t.Fatal("members: b should read and c should not")
		}
		if got := listed(t, b, base+"?list=shared"); len(got) != 1 || got[0] != id {
			t.Fatalf("b's shared %v", got)
		}
		if via := must(t, b.get(base+"?list=shared"), 200)["artifacts"].([]any)[0].(map[string]any)["via"]; via != "you" {
			t.Fatalf("via %v", via)
		}
		// Counts follow the same rule: c, who may not read it, does not count it.
		counts := func(who *browser) map[string]any {
			return must(t, who.get(base+"?list=mine"), 200)["counts"].(map[string]any)
		}
		if got := counts(b); got["mine"] != 0.0 || got["shared"] != 1.0 || len(got) != 2 {
			t.Fatalf("b's counts %v", got)
		}
		if got := counts(c); got["shared"] != 0.0 {
			t.Fatalf("c's counts %v", got)
		}
		if got := counts(admin); got["mine"] != 0.0 || got["shared"] != 0.0 || len(got) != 2 {
			t.Fatalf("admin's counts %v", got)
		}
		refused(t, "c views", c.post(artifact+"/versions/1/view", nil), 404, "artifact_not_found")
		must(t, publish(t, pb, artifact+"/versions", map[string]any{"kind": "html", "baseVersion": 1}, map[string]string{"index.html": "<h1>v2</h1>", "logo.svg": "<svg/>"}), 201)

		// The team's admin reads and governs it.
		gov := must(t, admin.get(artifact), 200)
		if gov["access"] != "admin" || len(gov["versions"].([]any)) != 2 || len(gov["members"].([]any)) != 1 {
			t.Fatalf("admin's view %v", gov)
		}
		must(t, admin.post(artifact+"/versions/1/view", nil), 200)
		refused(t, "an admin lists the whole team", admin.get(base+"?list=all"), 400, "invalid_request")
		refused(t, "admin widens to the team", share(admin, "team"), 403, "artifact_sharing_widened")
		refused(t, "admin adds a member", share(admin, "members", bID, cID), 403, "artifact_sharing_widened")

		// Only the owner widens, renames and restores; a reader cannot, and
		// someone it does not admit learns nothing.
		refused(t, "a reader shares", share(b, "team"), 403, "artifact_not_owner")
		refused(t, "a reader renames", b.send("PATCH", artifact, map[string]string{"title": "Mine now"}), 403, "artifact_not_owner")
		refused(t, "a reader restores", b.post(artifact+"/versions/1/restore", nil), 403, "artifact_not_owner")
		refused(t, "a reader deletes", b.send("DELETE", artifact, nil), 403, "artifact_not_owner")
		refused(t, "an outsider shares", share(c, "team"), 404, "artifact_not_found")
		refused(t, "someone outside the team", share(a, "members", outsiderID), 400, "artifact_member_not_in_team")
		refused(t, "the owner as a member", share(a, "members", bID, mustID(t, a)), 400, "invalid_request")

		// Everyone in the team, then a narrower list that starts afresh.
		must(t, share(a, "team"), 204)
		if !reads(c) {
			t.Fatal("team: c should read")
		}
		if via := must(t, c.get(base+"?list=shared"), 200)["artifacts"].([]any)[0].(map[string]any)["via"]; via != "team" {
			t.Fatalf("via %v", via)
		}
		must(t, share(admin, "members", cID), 204) // narrowing from the team is an admin's to do
		if reads(b) || !reads(c) {
			t.Fatal("narrowed to c: b should not read")
		}
		must(t, share(admin, "private"), 204)
		refused(t, "admin widens from private", share(admin, "members", cID), 403, "artifact_sharing_widened")
		must(t, share(a, "team"), 204)
		must(t, share(a, "private"), 204)
		if n := len(must(t, a.get(artifact), 200)["members"].([]any)); n != 0 {
			t.Fatalf("private keeps %d members", n)
		}

		// The owner renames and restores; a restored version is the old files.
		must(t, a.send("PATCH", artifact, map[string]string{"title": "Plan B"}), 204)
		restored := must(t, a.post(artifact+"/versions/1/restore", nil), 201)
		if restored["version"].(float64) != 3 || restored["title"] != "Plan B" {
			t.Fatalf("restored %v", restored)
		}
		address := must(t, a.post(artifact+"/versions/3/view", nil), 200)["url"].(string)
		if _, body := fetch(t, address, "", nil); body != "<h1>v1</h1>" {
			t.Fatalf("restored artifact %q", body)
		}

		// Archiving keeps the page readable through its links, and refuses every change.
		must(t, a.post(artifact+"/archive", nil), 204)
		archived := must(t, a.get(artifact), 200)
		if archived["archived"] != true || archived["access"] != "owner" {
			t.Fatalf("archive detail %v", archived)
		}
		if res, _ := fetch(t, address, "", nil); res.StatusCode != 200 {
			t.Fatalf("archived view %d", res.StatusCode)
		}
		refused(t, "rename archived", a.send("PATCH", artifact, map[string]string{"title": "wrong"}), 404, "artifact_not_found")
		must(t, admin.post(base+"/deleted/"+id+"/restore", nil), 204)

		// DELETE archives too: the page leaves the lists, keeps its versions
		// for its owner and the team's admin, and deleting it for good keeps
		// a file another artifact still names.
		other := must(t, publish(t, pa, base, map[string]any{"title": "Other", "kind": "svg"}, map[string]string{"index.svg": "<svg/>"}), 201)["id"].(string)
		must(t, admin.send("DELETE", artifact, nil), 204)
		if got := must(t, a.get(artifact), 200); got["archived"] != true {
			t.Fatalf("an archived artifact %v", got)
		}
		if objects, _ := filepath.Glob(filepath.Join(store.Dir, "teams", teamID, "pages", "*")); len(objects) != 3 {
			t.Fatalf("%d objects kept while deleted, want 3", len(objects))
		}
		gone := must(t, a.get(base+"/deleted"), 200)["artifacts"].([]any)
		if len(gone) != 1 || gone[0].(map[string]any)["id"] != id || gone[0].(map[string]any)["title"] != "Plan B" {
			t.Fatalf("a's recently deleted %v", gone)
		}
		for who, c := range map[string]*browser{"b": b, "admin": admin} {
			if got := must(t, c.get(base+"/deleted"), 200)["artifacts"].([]any); len(got) != 0 {
				t.Fatalf("%s's archive %v", who, got)
			}
		}
		refused(t, "b restores", b.post(base+"/deleted/"+id+"/restore", nil), 404, "artifact_not_found")
		must(t, a.post(base+"/deleted/"+id+"/restore", nil), 204)
		if got := must(t, a.get(artifact), 200); got["title"] != "Plan B" {
			t.Fatalf("restored from deleted %v", got)
		}
		trail := must(t, a.get(artifact+"/activity"), 200)["entries"].([]any)
		if len(trail) < 2 || trail[0].(map[string]any)["action"] != "restored" || trail[1].(map[string]any)["action"] != "deleted" ||
			trail[1].(map[string]any)["by"].(map[string]any)["id"] == trail[0].(map[string]any)["by"].(map[string]any)["id"] {
			t.Fatalf("the artifact's activity %v", trail)
		}
		must(t, admin.send("DELETE", artifact, nil), 204)
		refused(t, "deleting for good without confirming", admin.send("DELETE", base+"/deleted/"+id, nil), 400, "invalid_request")
		must(t, admin.send("DELETE", base+"/deleted/"+id+confirmed(t, admin, artifact), nil), 204)
		objects, _ := filepath.Glob(filepath.Join(store.Dir, "teams", teamID, "pages", "*"))
		if len(objects) != 1 {
			t.Fatalf("%d objects left, want the one artifact %s still names", len(objects), other)
		}
		must(t, admin.send("DELETE", base+"/permanent/"+other+confirmed(t, admin, base+"/"+other), nil), 204)
		refused(t, "permanent delete invalidates link", a.get(base+"/"+other), 404, "artifact_not_found")
	})
}

// mustID is a signed-in person's own id.
func mustID(t *testing.T, b *browser) string {
	t.Helper()
	return must(t, b.get("/api/profile"), 200)["id"].(string)
}

// A deleted account takes its private artifacts and its own team's artifacts with it;
// the artifacts it shared stay with their team, and lists that named it forget it.
func TestDeletingAnAccountDeletesWhatOnlyItCouldRead(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		store := objectstore.Local{Dir: t.TempDir()}
		e := start(t, d, options{objects: store})
		admin := e.admin("admin@x.io")
		shared := newTeam(t, admin, "Shared")
		leaver, leaverID := joined(t, e, admin, shared, "leaver@x.io")
		_, otherID := joined(t, e, admin, shared, "other@x.io")
		own := newTeam(t, leaver, "Own")
		p := e.pluginFor(leaver)
		svg := func(s string) map[string]string { return map[string]string{"index.svg": "<svg>" + s + "</svg>"} }
		private := must(t, publish(t, p, "/api/teams/"+shared+"/artifacts", map[string]any{"title": "Private", "kind": "svg"}, svg("private")), 201)["id"].(string)
		team := must(t, publish(t, p, "/api/teams/"+shared+"/artifacts", map[string]any{"title": "Team", "kind": "svg"}, svg("team")), 201)["id"].(string)
		must(t, leaver.send("PUT", "/api/teams/"+shared+"/artifacts/"+team+"/sharing", map[string]any{"mode": "team"}), 204)
		named := must(t, publish(t, e.pluginFor(admin), "/api/teams/"+shared+"/artifacts", map[string]any{"title": "Named", "kind": "svg"}, svg("named")), 201)["id"].(string)
		must(t, admin.send("PUT", "/api/teams/"+shared+"/artifacts/"+named+"/sharing", map[string]any{"mode": "members", "members": []string{leaverID, otherID}}), 204)
		must(t, publish(t, p, "/api/teams/"+own+"/artifacts", map[string]any{"title": "Mine alone", "kind": "svg"}, svg("own")), 201)

		must(t, leaver.send("DELETE", "/api/profile", map[string]string{"confirm": "leaver@x.io"}), 204)

		left := d.Client.Artifact.Query().IDsX(ctx)
		if len(left) != 2 || !slices.Contains(left, team) || !slices.Contains(left, named) || slices.Contains(left, private) {
			t.Fatalf("artifacts left %v, want the shared one and the admin's", left)
		}
		if n := d.Client.ArtifactMember.Query().CountX(ctx); n != 1 {
			t.Fatalf("%d members named, want only the other member", n)
		}
		for teamID, want := range map[string]int{shared: 2, own: 0} {
			objects, _ := filepath.Glob(filepath.Join(store.Dir, "teams", teamID, "pages", "*"))
			if len(objects) != want {
				t.Fatalf("team %s keeps %d objects, want %d", teamID, len(objects), want)
			}
		}
	})
}

// cspDirective is the sources one directive of a Content-Security-Policy names.
func cspDirective(csp, name string) []string {
	for _, d := range strings.Split(csp, ";") {
		if f := strings.Fields(d); len(f) > 0 && f[0] == name {
			return f[1:]
		}
	}
	return nil
}
