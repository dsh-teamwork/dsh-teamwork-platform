package db_test

import (
	"testing"
	"time"

	entsql "entgo.io/ent/dialect/sql"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestAttentionUpgrade(t *testing.T) {
	for _, name := range []string{"sqlite", "postgres", "mysql"} {
		t.Run(name, func(t *testing.T) {
			conn, target := testdb.Empty(t, name)
			if conn == nil {
				t.Skip("database not configured")
			}
			ctx := t.Context()
			if err := db.MigrateUntil(ctx, conn, target.Dialect, "20261218031923"); err != nil {
				t.Fatal(err)
			}
			c := ent.NewClient(ent.Driver(entsql.OpenDB(target.Dialect, conn)))
			c.Team.Create().SetID("team").SetName("Team").ExecX(ctx)
			for _, id := range []string{"a", "b"} {
				c.User.Create().SetID(id).ExecX(ctx)
				// Seed the pre-upgrade schema without columns added by later migrations.
				args := "?, CURRENT_TIMESTAMP, 'member', 'team', ?"
				if name == "postgres" {
					args = "$1, CURRENT_TIMESTAMP, 'member', 'team', $2"
				}
				if _, err := conn.ExecContext(ctx, "INSERT INTO memberships (id, created_at, role, team_id, user_id) VALUES ("+args+")", id, id); err != nil {
					t.Fatal(err)
				}
			}
			start := time.Date(2026, 12, 9, 0, 0, 0, 0, time.UTC)
			values := `('k',?,'knowledge',?,'team','a'), ('a',?,'artifacts',?,'team','a')`
			if name == "postgres" {
				values = `('k',$1,'knowledge',$2,'team','a'), ('a',$3,'artifacts',$4,'team','a')`
			}
			_, err := conn.ExecContext(ctx, `INSERT INTO seen_marks (id, created_at, area, seen_at, team_id, user_id) VALUES `+values,
				start, start.AddDate(0, 0, 1), start, start.AddDate(0, 0, 2))
			if err != nil {
				t.Fatal(err)
			}
			d := c.KnowledgeDocument.Create().SetTeamID("team").SetSpaceID("space").SetTitle("Doc").SetCurrentVersion(3).SaveX(ctx)
			for i, body := range []string{"@[A](a) @[B](b)", "@[A](a)", "@[A2](a) @[B](b) @[Other](unknown)"} {
				c.KnowledgeVersion.Create().SetDocumentID(d.ID).SetAuthorID("a").SetText(body).SetNumber(i + 1).SetCreatedAt(start.AddDate(0, 0, i)).ExecX(ctx)
			}
			if err := db.Migrate(ctx, conn, target.Dialect); err != nil {
				t.Fatal(err)
			}
			if name == "mysql" {
				// Force the DDL and the backfill to run again over populated tables.
				if _, err := conn.ExecContext(ctx, `DELETE FROM schema_migrations WHERE version = '20261218032003'`); err != nil {
					t.Fatal(err)
				}
			}
			if err := db.Migrate(ctx, conn, target.Dialect); err != nil {
				t.Fatal(err)
			}
			marks := map[string]int{}
			for _, m := range c.SeenMark.Query().AllX(ctx) {
				marks[string(m.Area)] = m.SeenAt.UTC().Day()
			}
			if len(marks) != 3 || marks["knowledgeEdits"] != 10 || marks["knowledgeMentions"] != 10 || marks["artifactShares"] != 11 {
				t.Fatal(marks)
			}
			history := map[string]int{}
			for _, m := range c.KnowledgeMention.Query().AllX(ctx) {
				history[m.UserID] = m.CreatedAt.UTC().Day()
			}
			if len(history) != 2 || history["a"] != 9 || history["b"] != 11 {
				t.Fatal(history)
			}
		})
	}
}
