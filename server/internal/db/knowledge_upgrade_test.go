package db_test

import (
	"strings"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestRetiringKnowledgeCommentsPreservesContent(t *testing.T) {
	for _, name := range []string{"sqlite", "postgres", "mysql"} {
		t.Run(name, func(t *testing.T) {
			conn, target := testdb.Empty(t, name)
			if conn == nil {
				t.Skipf("TEST_%s_URL is not set", strings.ToUpper(name))
			}
			ctx := t.Context()
			if err := db.MigrateUntil(ctx, conn, target.Dialect, "20261222110000"); err != nil {
				t.Fatal(err)
			}
			for _, sql := range []string{
				`INSERT INTO knowledge_spaces (id, created_at, team_id, name, created_by, owner_id) VALUES ('s', CURRENT_TIMESTAMP, 't', 'Space', 'a', 'a')`,
				`INSERT INTO knowledge_versions (id, created_at, document_id, number, author_id, text) VALUES ('v', CURRENT_TIMESTAMP, 'd', 1, 'a', 'original')`,
				`INSERT INTO knowledge_proposals (id, created_at, team_id, document_id, base_version, author_id, text) VALUES ('p', CURRENT_TIMESTAMP, 't', 'd', 1, 'b', 'suggestion')`,
				`INSERT INTO knowledge_comments (id, created_at, team_id, document_id, author_id, version, body, parent_id) VALUES ('c', CURRENT_TIMESTAMP, 't', 'd', 'a', 1, 'question', ''), ('r', CURRENT_TIMESTAMP, 't', 'd', 'b', 1, 'reply', 'c')`,
			} {
				if _, err := conn.ExecContext(ctx, sql); err != nil {
					t.Fatal(err)
				}
			}
			if err := db.Migrate(ctx, conn, target.Dialect); err != nil {
				t.Fatal(err)
			}
			if err := conn.QueryRowContext(ctx, "SELECT COUNT(*) FROM knowledge_comments").Scan(new(int)); err == nil {
				t.Fatal("retired comments survived the migration")
			}
			for query, want := range map[string]string{
				`SELECT COALESCE(description, '') FROM knowledge_spaces WHERE id = 's' AND owner_id = 'a'`: "",
				`SELECT text FROM knowledge_versions WHERE id = 'v'`:                                       "original",
				`SELECT text FROM knowledge_proposals WHERE id = 'p' AND state = 'pending'`:                "suggestion",
			} {
				var got string
				if err := conn.QueryRowContext(ctx, query).Scan(&got); err != nil || got != want {
					t.Fatalf("%s: got %q (%v), want %q", query, got, err, want)
				}
			}
		})
	}
}
