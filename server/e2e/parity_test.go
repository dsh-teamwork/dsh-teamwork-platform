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
		ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "node", filepath.Join(here(), "parity.mjs"))
		cmd.Env = append(os.Environ(), "BASE="+base, "PLUGIN="+plugin, "DSH_TEAMWORK_HOME="+t.TempDir())
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("agent parity: %v\n%s", err, out)
		}
	})
}
