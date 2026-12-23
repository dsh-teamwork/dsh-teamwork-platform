//go:build e2e && parity

package e2e

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func contractPlugin() string {
	plugin := os.Getenv("DSH_TEAMWORK_PLUGIN")
	if plugin == "" {
		plugin = filepath.Join(here(), "..", "..", "..", "dsh-teamwork")
	}
	return plugin
}

// Only the matching plugin build must implement the current agent contract.
func TestAgentEntrypoints(t *testing.T) {
	script := filepath.Join(contractPlugin(), "tests", "agent-contract.mjs")
	contract := filepath.Join(here(), "..", "..", "api", "agent-operations.json")
	if out, err := exec.CommandContext(t.Context(), "node", script, contract).CombinedOutput(); err != nil {
		t.Fatalf("check the matching built plugin and api/agent-operations.json: %v\n%s", err, out)
	}
}

func TestAgentParity(t *testing.T) {
	t.Setenv("SMTP_URL", "") // Provision the test recipient locally, never by email.
	plugin := contractPlugin()
	bin := build(t)
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		base := serve(t, bin, d.URL)
		home := t.TempDir()
		root := filepath.Join(here(), "..", "..")
		_, err := os.Stat(filepath.Join(root, "premium"))
		if err != nil && !os.IsNotExist(err) {
			t.Fatal(err)
		}
		mobile := err == nil
		ctx, cancel := context.WithTimeout(context.Background(), 150*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "node", filepath.Join(here(), "parity.mjs"))
		if mobile {
			cmd.Args = append(cmd.Args, "mobile")
		}
		cmd.Env = append(os.Environ(), "BASE="+base, "PLUGIN="+plugin, "DSH_TEAMWORK_HOME="+home)
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("agent and panel parity: %v\n%s", err, out)
		}
		check := func(surface, dir string, args ...string) {
			t.Run(surface, func(t *testing.T) {
				cmd := exec.CommandContext(ctx, "pnpm", append([]string{"exec"}, args...)...)
				cmd.Dir = filepath.Join(root, dir)
				cmd.Env = append(os.Environ(), "TEAMWORK_PARITY_FILE="+filepath.Join(home, surface+".json"))
				if out, err := cmd.CombinedOutput(); err != nil {
					t.Fatalf("%s parity: %v\n%s", surface, err, out)
				}
			})
		}
		check("web", "apps/web", "vitest", "run", "src/__tests__/agent-parity.test.tsx")
		if mobile {
			check("mobile", "premium/apps/mobile", "jest", "--runInBand", "--runTestsByPath", "__tests__/service-parity.test.ts")
		}
	})
}
