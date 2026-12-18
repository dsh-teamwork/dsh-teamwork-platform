package db

import (
	"context"
	"database/sql"
	"regexp"
	"time"

	"entgo.io/ent/dialect"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/ids"
)

// backfillMentions runs once, under the migration lock, with the history
// record in the same transaction. SQLite has no built-in regular expressions.
// Freeze the mention grammar here: replaying an upgrade must not depend on
// a later change to the editor. Archived documents can still be restored.
func backfillMentions(ctx context.Context, tx *sql.Tx, d string) error {
	link := regexp.MustCompile(`@\[[^\]\n]*\]\(([a-zA-Z0-9_-]{1,32})\)`)
	idsQuery, err := tx.QueryContext(ctx, `SELECT d.id FROM knowledge_documents d
		JOIN knowledge_versions v ON v.document_id = d.id AND v.number = d.current_version
		WHERE v.text LIKE '%@[%';`)
	if err != nil {
		return err
	}
	var docs []string
	for idsQuery.Next() {
		var doc string
		if err := idsQuery.Scan(&doc); err != nil {
			idsQuery.Close()
			return err
		}
		docs = append(docs, doc)
	}
	if err := idsQuery.Err(); err != nil {
		return err
	}
	versions := `SELECT created_at, text FROM knowledge_versions WHERE document_id = ? ORDER BY number DESC`
	insert := `INSERT INTO knowledge_mentions (id, created_at, document_id, user_id)
		SELECT ?, ?, d.id, m.user_id FROM knowledge_documents d JOIN memberships m ON m.team_id = d.team_id
		WHERE d.id = ? AND m.user_id = ?`
	if d == dialect.MySQL {
		insert += ` ON DUPLICATE KEY UPDATE id = knowledge_mentions.id`
	} else if d == dialect.Postgres {
		versions = `SELECT created_at, text FROM knowledge_versions WHERE document_id = $1 ORDER BY number DESC`
		insert = `INSERT INTO knowledge_mentions (id, created_at, document_id, user_id)
			SELECT $1, $2, d.id, m.user_id FROM knowledge_documents d JOIN memberships m ON m.team_id = d.team_id
			WHERE d.id = $3 AND m.user_id = $4`
	}
	for _, doc := range docs {
		rows, err := tx.QueryContext(ctx, versions, doc)
		if err != nil {
			return err
		}
		// Walk back only while at least one current link is uninterrupted.
		first := map[string]time.Time{}
		var active map[string]bool
		for (active == nil || len(active) > 0) && rows.Next() {
			var at time.Time
			var text string
			if err := rows.Scan(&at, &text); err != nil {
				rows.Close()
				return err
			}
			next := map[string]bool{}
			for _, m := range link.FindAllStringSubmatch(text, -1) {
				if active == nil || active[m[1]] {
					next[m[1]] = true
					first[m[1]] = at
				}
			}
			active = next
		}
		if err := rows.Close(); err != nil {
			return err
		}
		if err := rows.Err(); err != nil {
			return err
		}
		for user, at := range first {
			if _, err := tx.ExecContext(ctx, insert, ids.New(), at, doc, user); err != nil {
				return err
			}
		}
	}
	return nil
}
