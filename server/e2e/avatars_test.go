//go:build e2e

package e2e

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

// The separately distributed plugin uses the same art and attention rules as web and mobile.
func TestPluginKeepsTheSharedSources(t *testing.T) {
	plugin := os.Getenv("DSH_TEAMWORK_PLUGIN")
	if plugin == "" {
		plugin = filepath.Join(here(), "..", "..", "..", "dsh-teamwork")
	}
	// Each file, and the directory of the plugin's repository its copy lives in.
	for name, dir := range map[string]string{
		"attention-rules.ts": filepath.Join("src", "web"),
		"avatars.ts":         filepath.Join("src", "web"),
		"team-icons.ts":      filepath.Join("src", "web"),
		"person-avatars.ts":  filepath.Join("src", "web"),
		"concept-icons.ts":   filepath.Join("ui", "src"),
	} {
		t.Run(name, func(t *testing.T) {
			source, err := os.ReadFile(filepath.Join(here(), "..", "..", "packages", "shared", "src", name))
			if err != nil {
				t.Fatal(err)
			}
			target := filepath.Join(plugin, dir, name)
			copied, err := os.ReadFile(target)
			if err != nil {
				t.Fatalf("the DSH plugin at %s has no %s (set DSH_TEAMWORK_PLUGIN): %v", plugin, filepath.Join(dir, name), err)
			}
			if !bytes.Equal(source, copied) {
				t.Fatalf("%s differs from packages/shared/src/%s: copy it over", target, name)
			}
		})
	}
}
