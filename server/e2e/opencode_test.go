//go:build e2e

package e2e

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// OpenCodeVersion is the OpenCode release this suite holds the gateway to
// (docs/tech/harness-access.md); CI installs it, and a local run uses the
// `opencode` on PATH or $OPENCODE.
const OpenCodeVersion = "1.19.6"

// The Teamwork CLI connects OpenCode, which calls a team model with a gateway
// key, and does what its skill tells an agent to (opencode.mjs).
func TestOpenCodeThroughTheCLI(t *testing.T) {
	bin := os.Getenv("OPENCODE")
	if bin == "" {
		var err error
		if bin, err = exec.LookPath("opencode"); err != nil {
			t.Fatalf("OpenCode %s is not on PATH (npm i -g opencode-ai@%s, or set OPENCODE)", OpenCodeVersion, OpenCodeVersion)
		}
	}
	if out, err := exec.Command(bin, "--version").Output(); err != nil || strings.TrimSpace(string(out)) != OpenCodeVersion {
		t.Fatalf("OpenCode at %s is %q, want %s: %v", bin, strings.TrimSpace(string(out)), OpenCodeVersion, err)
	}
	plugin := os.Getenv("DSH_TEAMWORK_PLUGIN")
	if plugin == "" {
		plugin = filepath.Join(here(), "..", "..", "..", "dsh-teamwork")
	}
	cli := filepath.Join(plugin, "cli", "dist", "teamwork.js")
	if _, err := os.Stat(cli); err != nil {
		t.Fatalf("the Teamwork CLI is not built at %s (node cli/build.mjs in the plugin's checkout): %v", cli, err)
	}
	server := build(t)
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		base := serve(t, server, d.URL)
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
		defer cancel()
		cmd := exec.CommandContext(ctx, "node", filepath.Join(here(), "opencode.mjs"))
		cmd.Env = append(os.Environ(), "BASE="+base, "OPENCODE="+bin, "DSH_TEAMWORK_CLI="+cli)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("opencode e2e: %v\n%s", err, out)
		}
		t.Log(strings.TrimSpace(string(out)))
	})
}
