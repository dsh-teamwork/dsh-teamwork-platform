package db_test

import (
	"context"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// Removing team presets (docs/adr/0108-a-sessions-team-is-its-workspace.md)
// takes every preset, the team assistant among them, with its installs,
// revisions and archived submissions, and leaves every other item as it was.
func TestRemovingPresetsKeepsEveryOtherItem(t *testing.T) {
	for _, name := range []string{"sqlite", "postgres", "mysql"} {
		t.Run(name, func(t *testing.T) {
			conn, target := testdb.Empty(t, name)
			if conn == nil {
				t.Skipf("%s: TEST_%s_URL is not set", name, strings.ToUpper(name))
			}
			ctx := context.Background()
			if err := db.MigrateUntil(ctx, conn, target.Dialect, "20261218130535"); err != nil {
				t.Fatal(err)
			}
			placeholders := func(q string) string {
				if target.Dialect == "postgres" {
					for i := 1; strings.Contains(q, "?"); i++ {
						q = strings.Replace(q, "?", fmt.Sprintf("$%d", i), 1)
					}
				}
				return q
			}
			exec := func(q string, args ...any) {
				t.Helper()
				if _, err := conn.ExecContext(ctx, placeholders(q), args...); err != nil {
					t.Fatalf("%s: %v", q, err)
				}
			}
			now := time.Now().UTC().Truncate(time.Second)
			exec("INSERT INTO teams (id, created_at, name) VALUES (?, ?, ?)", "team", now, "Team")
			config := func(id, kind string, builtin any) {
				exec("INSERT INTO team_configs (id, created_at, updated_at, kind, name, builtin, data, version, team_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
					id, now, now, kind, id, builtin, "{}", 1, "team")
				exec("INSERT INTO config_revisions (id, created_at, team_id, config_id, version, kind, name, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
					"r-"+id, now, "team", id, 1, kind, id, "{}", "direct")
				exec("INSERT INTO asset_installs (id, created_at, updated_at, team_id, user_id, config_id, host_id, mode, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
					"i-"+id, now, now, "team", "alice", id, "laptop", "latest", 0)
				exec("INSERT INTO resource_submissions (id, created_at, updated_at, team_id, author_id, config_id, proposal) VALUES (?, ?, ?, ?, ?, ?, ?)",
					"s-"+id, now, now, "team", "alice", id, `{"kind":"`+kind+`"}`)
			}
			config("assistant", "preset", "team-assistant")
			config("preset", "preset", nil)
			config("model", "model", nil)
			config("plugin", "plugin", nil)
			// A deleted preset's revision and a proposal for a preset never published.
			exec("INSERT INTO config_revisions (id, created_at, team_id, config_id, version, kind, name, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
				"r-gone", now, "team", "gone", 1, "preset", "gone", "{}", "direct")
			exec("INSERT INTO resource_submissions (id, created_at, updated_at, team_id, author_id, config_id, proposal) VALUES (?, ?, ?, ?, ?, ?, ?)",
				"s-new", now, now, "team", "alice", "", `{"kind":"preset"}`)

			if err := db.Migrate(ctx, conn, target.Dialect); err != nil {
				t.Fatal(err)
			}
			ids := func(table string) string {
				t.Helper()
				rows, err := conn.QueryContext(ctx, "SELECT id FROM "+table+" ORDER BY id")
				if err != nil {
					t.Fatal(err)
				}
				defer rows.Close()
				var out []string
				for rows.Next() {
					var id string
					if err := rows.Scan(&id); err != nil {
						t.Fatal(err)
					}
					out = append(out, id)
				}
				return strings.Join(out, " ")
			}
			for table, want := range map[string]string{
				"team_configs":         "model plugin",
				"config_revisions":     "r-model r-plugin",
				"asset_installs":       "i-model i-plugin",
				"resource_submissions": "s-model s-plugin",
			} {
				if got := ids(table); got != want {
					t.Errorf("%s: %q, want %q", table, got, want)
				}
			}
		})
	}
}
