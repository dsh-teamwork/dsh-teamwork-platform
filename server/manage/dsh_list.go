package manage

import (
	"net/url"
	"time"

	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/sql"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhostday"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relaypairing"
)

// DSHListMetrics counts personal hosts, not accounts or paired phones.
type DSHListMetrics struct {
	Registered   int     `json:"registered"`
	Paired       int     `json:"paired"`
	ActiveToday  int     `json:"activeToday" sql:"active_today"`
	Online       int     `json:"online"`
	LastActiveAt *string `json:"lastActiveAt" sql:"last_active_at"`
}

// Collapse both one-to-many relationships before joining so each host contributes
// once, even with several phones and many days of history. Sort before paging.
func listMetrics(q url.Values, teams bool) (func(*sql.Selector), error) {
	sort, direction := q.Get("sort"), q.Get("direction")
	column := map[string]string{"registered": "registered", "paired": "paired", "activeToday": "active_today", "online": "online", "lastActiveAt": "last_active_at"}[sort]
	if sort != "" && column == "" {
		return nil, invalid("sort", "a DSH metric")
	}
	if direction != "" && direction != "asc" && direction != "desc" {
		return nil, invalid("direction", "asc or desc")
	}
	now := time.Now().UTC()
	return func(s *sql.Selector) {
		b := sql.Dialect(s.Dialect())
		owner := s.C("id")
		if teams {
			m := b.Table(membership.Table)
			s.LeftJoin(m).On(owner, m.C(membership.FieldTeamID))
			owner = m.C(membership.FieldUserID)
			s.AppendSelectAs(sql.Count(sql.Distinct(owner)), "members")
		}
		h := b.Table(relayhost.Table)
		s.LeftJoin(h).On(owner, h.C(relayhost.FieldUserID))
		p := b.Table(relaypairing.Table)
		paired := b.Select(p.C(relaypairing.FieldHostID)).Distinct().From(p).
			Where(sql.LTE(p.C(relaypairing.FieldConfirmedAt), now)).
			Where(sql.Or(sql.IsNull(p.C(relaypairing.FieldRevokedAt)), sql.GT(p.C(relaypairing.FieldRevokedAt), now))).As("phones")
		s.LeftJoin(paired).On(h.C(relayhost.FieldID), paired.C(relaypairing.FieldHostID))
		d := b.Table(relayhostday.Table)
		history := b.Select(d.C(relayhostday.FieldHostID)).From(d).
			AppendSelectAs(sql.Max(d.C(relayhostday.FieldLastSeenAt)), "latest").
			AppendSelectAs(sql.Max(d.C(relayhostday.FieldDay)), "day").GroupBy(d.C(relayhostday.FieldHostID)).As("activity")
		s.LeftJoin(history).On(h.C(relayhost.FieldID), history.C(relayhostday.FieldHostID))
		s.GroupBy(s.C("id"))
		s.AppendSelectAs(sql.Count(h.C(relayhost.FieldID)), "registered").
			AppendSelectAs(sql.Count(paired.C(relaypairing.FieldHostID)), "paired")
		countIf := func(p *sql.Predicate) sql.Querier {
			return sql.ExprFunc(func(b *sql.Builder) { b.WriteString("COUNT(CASE WHEN ").Join(p).WriteString(" THEN 1 END)") })
		}
		s.AppendSelectExprAs(countIf(sql.GT(h.C(relayhost.FieldPresenceExpiresAt), now)), "online")
		s.AppendSelectExprAs(countIf(sql.EQ(history.C("day"), now.Truncate(24*time.Hour))), "active_today")
		latest := sql.Max(history.C("latest"))
		// SQLite returns untyped text for MAX(datetime); the other drivers
		// return time.Time, scanned into a string as RFC 3339 by database/sql.
		if s.Dialect() == dialect.SQLite {
			latest = "strftime('%Y-%m-%dT%H:%M:%fZ', replace(" + latest + ", ' +0000 UTC', ''))"
		}
		s.AppendSelectAs(latest, "last_active_at")
		if column != "" {
			if sort == "lastActiveAt" {
				s.OrderExpr(sql.Expr("CASE WHEN " + latest + " IS NULL THEN 1 ELSE 0 END"))
			}
			if direction == "asc" {
				s.OrderBy(sql.Asc(column))
			} else {
				s.OrderBy(sql.Desc(column))
			}
		}
		s.OrderBy(sql.Desc(s.C("created_at")), sql.Desc(s.C("id")))
	}, nil
}
