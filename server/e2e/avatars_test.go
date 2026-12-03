//go:build e2e

package e2e

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

// The plugin's panel draws preset avatars, team icons and people's faces from its own copies
// of the shared libraries, since it cannot import the package; the copies must
// stay exact, so the panel, the web console and the phone draw the same ones.
func TestPluginKeepsTheSharedArt(t *testing.T) {
	plugin := os.Getenv("DSH_TEAMWORK_PLUGIN")
	if plugin == "" {
		plugin = filepath.Join(here(), "..", "..", "..", "dsh-teamwork")
	}
	for _, name := range []string{"avatars.ts", "team-icons.ts", "person-avatars.ts"} {
		t.Run(name, func(t *testing.T) {
			source, err := os.ReadFile(filepath.Join(here(), "..", "..", "packages", "shared", "src", name))
			if err != nil {
				t.Fatal(err)
			}
			copied, err := os.ReadFile(filepath.Join(plugin, "src", "web", name))
			if err != nil {
				t.Fatalf("the DSH plugin at %s has no %s (set DSH_TEAMWORK_PLUGIN): %v", plugin, name, err)
			}
			if !bytes.Equal(source, copied) {
				t.Fatalf("%s differs from packages/shared/src/%s: copy it over", filepath.Join(plugin, "src", "web", name), name)
			}
		})
	}
}
