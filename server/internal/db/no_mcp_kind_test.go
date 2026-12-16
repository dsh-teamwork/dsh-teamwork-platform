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

// Removing team MCP servers (docs/adr/0108-team-mcp-templates-are-removed.md)
// deletes every `mcp` configuration with its revisions, installs and
// submissions, and leaves every other kind's rows as they were.
func TestNoMcpKindDeletesOnlyMcpRows(t *testing.T) {
	for _, name := range []string{"sqlite", "postgres", "mysql"} {
		t.Run(name, func(t *testing.T) {
			conn, target := testdb.Empty(t, name)
			if conn == nil {
				t.Skipf("%s: TEST_%s_URL is not set", name, strings.ToUpper(name))
			}
			ctx := context.Background()
			if err := db.MigrateUntil(ctx, conn, target.Dialect, "20261214155311"); err != nil {
				t.Fatal(err)
			}
			exec := func(q string, args ...any) {
				t.Helper()
				if target.Dialect == "postgres" {
					for i := 1; strings.Contains(q, "?"); i++ {
						q = strings.Replace(q, "?", fmt.Sprintf("$%d", i), 1)
					}
				}
				if _, err := conn.ExecContext(ctx, q, args...); err != nil {
					t.Fatalf("%s: %v", q, err)
				}
			}
			now := time.Now().UTC().Truncate(time.Second)
			exec("INSERT INTO teams (id, created_at, name) VALUES (?, ?, ?)", "team", now, "Team")
			for _, kind := range []string{"mcp", "skill"} {
				exec("INSERT INTO team_configs (id, created_at, updated_at, kind, name, data, team_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
					kind, now, now, kind, kind, "{}", "team")
				exec("INSERT INTO config_revisions (id, created_at, team_id, config_id, version, kind, name, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
					"r-"+kind, now, "team", kind, 1, kind, kind, "{}", "direct")
				exec("INSERT INTO asset_installs (id, created_at, updated_at, team_id, user_id, config_id, host_id, mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
					"i-"+kind, now, now, "team", "alice", kind, "laptop", "latest")
				exec("INSERT INTO resource_submissions (id, created_at, updated_at, team_id, author_id, config_id, proposal) VALUES (?, ?, ?, ?, ?, ?, ?)",
					"s-"+kind, now, now, "team", "alice", kind, "{}")
			}

			if err := db.Migrate(ctx, conn, target.Dialect); err != nil {
				t.Fatal(err)
			}
			for _, table := range []string{"team_configs", "config_revisions", "asset_installs", "resource_submissions"} {
				var ids []string
				rows, err := conn.QueryContext(ctx, "SELECT id FROM "+table+" ORDER BY id")
				if err != nil {
					t.Fatal(err)
				}
				for rows.Next() {
					var id string
					if err := rows.Scan(&id); err != nil {
						t.Fatal(err)
					}
					ids = append(ids, id)
				}
				if err := rows.Err(); err != nil {
					t.Fatal(err)
				}
				rows.Close()
				if len(ids) != 1 || !strings.HasSuffix(ids[0], "skill") {
					t.Fatalf("%s: %v, want only the skill's row", table, ids)
				}
			}
		})
	}
}
