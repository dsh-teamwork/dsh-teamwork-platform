package httpapi_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

const iconSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>`

func tarball(t *testing.T, root string, files map[string]string) []byte {
	t.Helper()
	var b bytes.Buffer
	gz := gzip.NewWriter(&b)
	tw := tar.NewWriter(gz)
	for name, content := range files {
		if err := tw.WriteHeader(&tar.Header{Name: root + "/" + name, Mode: 0600, Size: int64(len(content))}); err != nil {
			t.Fatal(err)
		}
		tw.Write([]byte(content))
	}
	tw.Close()
	gz.Close()
	return b.Bytes()
}

func svgURL() string {
	return "data:image/svg+xml;base64," + base64.StdEncoding.EncodeToString([]byte(iconSVG))
}

// A plugin's icon is read from its package as DSH reads it, by the server
// alone: an uploaded archive's package.json `icon`, a pinned npm version's
// tarball and its `./icon` export, and never what the caller sends (ADR 0103).
// Its description comes from the same package.json where the caller left it
// empty, so pinning an npm version takes only its name and version.
func TestPluginIconsComeFromThePackage(t *testing.T) {
	var fetched atomic.Int32
	registry := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fetched.Add(1)
		switch r.URL.Path {
		case "/@scope/exported/-/exported-2.0.0.tgz":
			// A registry tarball's root need not be "package".
			w.Write(tarball(t, "exported", map[string]string{
				"package.json":    `{"name":"@scope/exported","version":"2.0.0","description":"Exports its mark.","exports":{".":"./index.js","./icon":{"default":"./assets/mark.svg"}}}`,
				"assets/mark.svg": iconSVG,
			}))
		case "/escaping/-/escaping-1.0.0.tgz":
			w.Write(tarball(t, "package", map[string]string{
				"package.json": `{"name":"escaping","version":"1.0.0","icon":"../outside.svg"}`,
				"outside.svg":  iconSVG,
			}))
		default:
			http.NotFound(w, r)
		}
	}))
	defer registry.Close()

	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		fetched.Store(0)
		e := start(t, d, options{npmRegistry: registry.URL})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Icons")
		base := "/api/teams/" + teamID
		forged := "data:image/png;base64,AAAA"
		plugin := func(name, pkg, version string, extra map[string]any) map[string]any {
			data := map[string]any{"package": pkg, "version": version, "icon": forged}
			for k, v := range extra {
				data[k] = v
			}
			return map[string]any{"kind": "plugin", "name": name, "data": data}
		}
		iconOf := func(config map[string]any) any { return config["data"].(map[string]any)["icon"] }

		// An uploaded archive's package.json names its icon.
		archive := tarball(t, "package", map[string]string{
			"package.json": `{"name":"@test/marked","version":"1.0.0","icon":"icon.svg"}`,
			"icon.svg":     iconSVG,
		})
		uploaded := must(t, admin.post(base+"/packages", string(archive)), 200)
		created := must(t, admin.post(base+"/configs", plugin("Marked", "@test/marked", "1.0.0", map[string]any{"packageId": uploaded["id"], "sha256": uploaded["sha256"]})), 201)
		if iconOf(created) != svgURL() {
			t.Fatalf("archive icon: %v", iconOf(created))
		}

		// A pinned npm version is read from the registry, through its ./icon export.
		pinned := must(t, admin.post(base+"/configs", plugin("Exported", "@scope/exported", "2.0.0", nil)), 201)
		if iconOf(pinned) != svgURL() {
			t.Fatalf("npm icon: %v", iconOf(pinned))
		}
		if d := pinned["data"].(map[string]any)["description"]; d != "Exports its mark." {
			t.Fatalf("npm description: %v", d)
		}
		// The admin's own description is kept.
		described := must(t, admin.post(base+"/configs", plugin("Described", "@scope/exported", "2.0.0", map[string]any{"description": "Ours."})), 201)
		if d := described["data"].(map[string]any)["description"]; d != "Ours." {
			t.Fatalf("own description: %v", d)
		}
		// Renaming keeps the package and its icon without asking the registry again.
		before := fetched.Load()
		renamed := must(t, admin.send("PATCH", base+"/configs/"+pinned["id"].(string), map[string]any{"kind": "plugin", "name": "Renamed", "version": pinned["version"], "data": map[string]any{"package": "@scope/exported", "version": "2.0.0"}}), 200)
		if iconOf(renamed) != svgURL() || fetched.Load() != before {
			t.Fatalf("rename: icon %v, fetches %d → %d", iconOf(renamed), before, fetched.Load())
		}

		// A path out of the package, a package with none and an unreachable version are no icon, and still save.
		for _, p := range [][2]string{{"escaping", "1.0.0"}, {"missing", "1.0.0"}} {
			c := must(t, admin.post(base+"/configs", plugin(p[0], p[0], p[1], nil)), 201)
			if icon := iconOf(c); icon != nil {
				t.Fatalf("%s: icon %v", p[0], icon)
			}
		}
	})
}

// A caller's own icon value is refused when it is not an image data URL.
func TestPluginIconMustBeAnImage(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Icons")
		for _, icon := range []string{"https://tracker.example/pixel.png", "data:text/html;base64,PGI+", strings.Repeat("A", 10)} {
			refused(t, icon, admin.post("/api/teams/"+teamID+"/configs", map[string]any{"kind": "plugin", "name": "P", "data": map[string]any{"package": "p", "version": "1.0.0", "icon": icon}}), 400, "invalid_request")
		}
	})
}

// A skill's icon is the one its folder declares, read from the uploaded
// archive by the server: SKILL.md's `icon`, else agents/openai.yaml's as Codex
// reads it, else an icon file beside SKILL.md; never one outside the folder.
func TestSkillIconsComeFromTheFolder(t *testing.T) {
	manifest := func(extra string) string {
		return "---\nname: release-notes\ndescription: Write release notes.\n" + extra + "---\nWrite them.\n"
	}
	cases := []struct {
		name  string
		files map[string]string
		icon  bool
	}{
		{"front matter", map[string]string{"SKILL.md": manifest("icon: ./assets/logo.svg\n"), "assets/logo.svg": iconSVG}, true},
		{"codex", map[string]string{"SKILL.md": manifest(""), "agents/openai.yaml": "interface:\n  display_name: Notes\n  icon_small: ./assets/small.svg\n", "assets/small.svg": iconSVG}, true},
		{"beside", map[string]string{"SKILL.md": manifest(""), "icon.svg": iconSVG}, true},
		{"outside", map[string]string{"SKILL.md": manifest("icon: ../logo.svg\n"), "logo.svg": iconSVG}, false},
		{"not an image", map[string]string{"SKILL.md": manifest(""), "icon.svg": "<html><body>hello</body></html>"}, false},
	}
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Icons")
		base := "/api/teams/" + teamID
		for _, c := range cases {
			uploaded := must(t, admin.post(base+"/skill-archives", string(skillArchive(t, c.files))), 201)
			data := map[string]any{"archiveId": uploaded["id"], "sha256": uploaded["sha256"], "name": uploaded["name"], "description": uploaded["description"], "files": uploaded["files"], "icon": "data:image/png;base64,AAAA"}
			created := must(t, admin.post(base+"/configs", map[string]any{"kind": "skill", "name": c.name, "data": data}), 201)
			icon := created["data"].(map[string]any)["icon"]
			if (icon == svgURL()) != c.icon || (!c.icon && icon != nil) {
				t.Fatalf("%s: icon %v", c.name, icon)
			}
		}
	})
}

// An MCP server's icon is asked of the server with no credential: the icons
// its initialize answer lists, light before dark, else its site's favicon;
// a page that is not an image is no icon, a stream left open is not waited
// on, and an edit keeping the address asks nothing again.
func TestMcpIconsComeFromTheServer(t *testing.T) {
	var pngIcon bytes.Buffer
	png.Encode(&pngIcon, image.NewRGBA(image.Rect(0, 0, 1, 1)))
	var asked atomic.Int32
	var leaked atomic.Bool
	declaring := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		asked.Add(1)
		if r.Header.Get("Authorization") != "" {
			leaked.Store(true)
		}
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/mcp":
			w.Header().Set("Content-Type", "text/event-stream")
			w.Header().Set("Mcp-Session-Id", "s1")
			answer, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": 1, "result": map[string]any{"serverInfo": map[string]any{"name": "docs", "version": "1",
				"icons": []map[string]any{{"src": "/dark.png", "theme": "dark"}, {"src": svgURL(), "theme": "light"}}}}})
			w.Write([]byte("event: message\ndata: " + string(answer) + "\n\n"))
			// A server may keep its stream open after answering.
			w.(http.Flusher).Flush()
			<-r.Context().Done()
		case r.Method == http.MethodDelete:
		default:
			http.NotFound(w, r)
		}
	}))
	defer declaring.Close()
	locked := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/favicon.ico" {
			w.Write(pngIcon.Bytes())
			return
		}
		w.WriteHeader(http.StatusUnauthorized)
	}))
	defer locked.Close()
	pageOnly := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/favicon.ico" {
			w.Write([]byte("<!doctype html><html><body>Not found</body></html>"))
			return
		}
		w.WriteHeader(http.StatusUnauthorized)
	}))
	defer pageOnly.Close()

	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true, mcpIcons: true})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Icons")
		base := "/api/teams/" + teamID
		server := func(name, address string) map[string]any {
			data := docsServer()
			data["serverName"], data["url"], data["icon"] = name, address, "data:image/png;base64,AAAA"
			return map[string]any{"kind": "mcp", "name": name, "data": data}
		}
		iconOf := func(config map[string]any) any { return config["data"].(map[string]any)["icon"] }

		began := time.Now()
		declared := must(t, admin.post(base+"/configs", server("declared", declaring.URL+"/mcp")), 201)
		if time.Since(began) > 3*time.Second {
			t.Fatalf("waited %v on a stream left open", time.Since(began))
		}
		if iconOf(declared) != svgURL() || leaked.Load() {
			t.Fatalf("declared: icon %v, credential sent %v", iconOf(declared), leaked.Load())
		}
		before := asked.Load()
		renamed := server("declared", declaring.URL+"/mcp")
		renamed["name"], renamed["version"] = "Renamed", declared["version"]
		if got := must(t, admin.send("PATCH", base+"/configs/"+declared["id"].(string), renamed), 200); iconOf(got) != svgURL() || asked.Load() != before {
			t.Fatalf("rename: icon %v, requests %d → %d", iconOf(got), before, asked.Load())
		}

		favicon := must(t, admin.post(base+"/configs", server("favicon", locked.URL+"/mcp")), 201)
		if want := "data:image/png;base64," + base64.StdEncoding.EncodeToString(pngIcon.Bytes()); iconOf(favicon) != want {
			t.Fatalf("favicon: icon %v", iconOf(favicon))
		}
		if none := must(t, admin.post(base+"/configs", server("page", pageOnly.URL+"/mcp")), 201); iconOf(none) != nil {
			t.Fatalf("page: icon %v", iconOf(none))
		}
	})
}
