package httpapi_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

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
func TestPluginIconsComeFromThePackage(t *testing.T) {
	var fetched atomic.Int32
	registry := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fetched.Add(1)
		switch r.URL.Path {
		case "/@scope/exported/-/exported-2.0.0.tgz":
			// A registry tarball's root need not be "package".
			w.Write(tarball(t, "exported", map[string]string{
				"package.json":    `{"name":"@scope/exported","version":"2.0.0","exports":{".":"./index.js","./icon":{"default":"./assets/mark.svg"}}}`,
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
