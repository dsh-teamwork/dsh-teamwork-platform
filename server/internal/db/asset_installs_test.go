package db_test

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// The migration to per-computer installs (docs/adr/0098-installs-are-per-computer.md)
// keeps on each known computer what it received the moment before, and no
// more: the team's own items unless removed or kept off that computer, a
// member's choices, and a recommendation at its version for a member who made
// none; the assistant needs no install.
func TestAssetInstallsKeepWhatEachComputerReceived(t *testing.T) {
	for _, name := range []string{"sqlite", "postgres", "mysql"} {
		t.Run(name, func(t *testing.T) {
			conn, target := testdb.Empty(t, name)
			if conn == nil {
				t.Skipf("%s: TEST_%s_URL is not set", name, strings.ToUpper(name))
			}
			ctx := context.Background()
			if err := db.MigrateUntil(ctx, conn, target.Dialect, "20261208075699"); err != nil {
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
			for _, u := range []string{"alice", "bob"} {
				exec("INSERT INTO users (id, created_at, updated_at) VALUES (?, ?, ?)", u, now, now)
				exec("INSERT INTO memberships (id, created_at, role, team_id, user_id) VALUES (?, ?, ?, ?, ?)", "m-"+u, now, "member", "team", u)
			}
			config := func(id, kind, owner string, version int, builtin any) {
				exec("INSERT INTO team_configs (id, created_at, updated_at, kind, name, builtin, data, version, asset_owner_id, team_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
					id, now, now, kind, id, builtin, "{}", version, owner, "team")
			}
			config("model", "model", "", 1, nil)
			config("assistant", "preset", "", 1, "team-assistant")
			config("team-preset", "preset", "", 3, nil)
			config("team-plugin", "plugin", "", 1, nil)
			config("latest", "preset", "bob", 4, nil)
			config("pinned", "preset", "bob", 4, nil)
			config("recommended", "plugin", "bob", 4, nil)
			config("unchosen", "preset", "bob", 4, nil)
			choice := func(id, user, config, mode string, version int) {
				exec("INSERT INTO asset_selections (id, created_at, updated_at, team_id, config_id, user_id, version, mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
					id, now, now, "team", config, user, version, mode)
			}
			choice("c1", "alice", "latest", "latest", 0)
			choice("c2", "alice", "pinned", "pinned", 2)
			choice("c3", "", "recommended", "pinned", 3)
			choice("c4", "alice", "team-plugin", "removed", 0)
			choice("c5", "bob", "recommended", "removed", 0)
			host := func(id, user string) {
				exec("INSERT INTO relay_hosts (id, created_at, user_id, client_id, name, dsh_version, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
					id, now, user, id, id, "1", now)
			}
			host("aliceLaptop1234567890", "alice")
			host("aliceDesktop123456789", "alice")
			host("bobLaptop12345678901", "bob")
			exec("INSERT INTO asset_exclusions (id, created_at, team_id, user_id, config_id, host_id) VALUES (?, ?, ?, ?, ?, ?)",
				"x1", now, "team", "alice", "pinned", "aliceDesktop123456789")

			// Up to the migration under test: a later one removes the presets.
			if err := db.MigrateUntil(ctx, conn, target.Dialect, "20261208075700"); err != nil {
				t.Fatal(err)
			}
			rows, err := conn.QueryContext(ctx, "SELECT id, user_id, config_id, host_id, mode, version FROM asset_installs")
			if err != nil {
				t.Fatal(err)
			}
			var got []string
			for rows.Next() {
				var id, user, config, host, mode string
				var version int
				if err := rows.Scan(&id, &user, &config, &host, &mode, &version); err != nil {
					t.Fatal(err)
				}
				if id == "" || len(id) > 32 {
					t.Fatalf("id %q", id)
				}
				got = append(got, fmt.Sprintf("%s %s %s %s %d", user, host[:8], config, mode, version))
			}
			if err := rows.Err(); err != nil {
				t.Fatal(err)
			}
			sort.Strings(got)
			want := []string{
				"alice aliceDes latest latest 0",
				"alice aliceDes recommended pinned 3",
				"alice aliceDes team-preset latest 0",
				"alice aliceLap latest latest 0",
				"alice aliceLap pinned pinned 2",
				"alice aliceLap recommended pinned 3",
				"alice aliceLap team-preset latest 0",
				"bob bobLapto team-plugin latest 0",
				"bob bobLapto team-preset latest 0",
			}
			if strings.Join(got, "\n") != strings.Join(want, "\n") {
				t.Fatalf("installs:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
			}
			var recommended int
			if err := conn.QueryRowContext(ctx, "SELECT recommended_version FROM team_configs WHERE id = 'recommended'").Scan(&recommended); err != nil || recommended != 3 {
				t.Fatalf("recommended version %d: %v", recommended, err)
			}
			for _, table := range []string{"asset_selections", "asset_exclusions"} {
				if _, err := conn.ExecContext(ctx, "SELECT 1 FROM "+table); err == nil {
					t.Fatalf("%s is still there", table)
				}
			}
		})
	}
}
