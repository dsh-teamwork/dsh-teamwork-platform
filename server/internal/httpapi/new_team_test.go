package httpapi_test

import (
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// A new team starts empty: no assistant, no preset, nothing a member's DSH
// receives until an admin adds a model (docs/adr/0112-a-sessions-team-is-its-workspace.md).
func TestNewTeamHasNoConfiguration(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		admin := e.admin("admin@x.io")
		id := newTeam(t, admin, "Team")
		if rows := jsonArray(t, admin.get("/api/teams/"+id+"/configs")); len(rows) != 0 {
			t.Fatalf("configs: %v", rows)
		}
		snapshot := must(t, e.pluginFor(admin).get("/api/configs"), 200)
		for _, team := range snapshot["teams"].([]any) {
			if configs := team.(map[string]any)["configs"].([]any); len(configs) != 0 {
				t.Fatalf("snapshot configs: %v", configs)
			}
		}
	})
}
