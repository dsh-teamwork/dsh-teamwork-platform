package manage

import (
	"context"
	"net/http"
	"time"

	"entgo.io/ent/dialect/sql"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/plugingrant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/predicate"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
)

// matchRelated scopes entities whose ownership is recorded in a different table.
func matchRelated(field, table, key, column, value string) func(*sql.Selector) {
	return func(s *sql.Selector) {
		t := sql.Table(table)
		q := sql.Dialect(s.Dialect()).Select(t.C(key)).From(t).Where(sql.EQ(t.C(column), value))
		s.Where(sql.In(s.C(field), q))
	}
}

func recentModelUsage(ctx context.Context, db *ent.Client, scope predicate.UsageRequest) (edition.TokenActivityReport, error) {
	now := time.Now().UTC()
	from := now.AddDate(0, 0, -29).Format(time.DateOnly)
	window, _ := edition.ParseActivityWindow(from, "", now)
	return tokenReport(ctx, db, window, edition.TokenReportFilter{}, scope)
}

func modelUsageSummary(report edition.TokenActivityReport) any {
	return map[string]any{"from": report.From, "to": report.To, "asOf": report.AsOf, "totals": report.Totals, "days": report.Days}
}

func getUser(a *api, w http.ResponseWriter, r *http.Request, _ actor) error {
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	id := r.PathValue("id")
	u, err := a.db.User.Query().Where(user.IDEQ(id)).Select(user.FieldID, user.FieldName, user.FieldEmail, user.FieldLocale, user.FieldCreatedAt).Only(ctx)
	if ent.IsNotFound(err) {
		return &apiError{status: http.StatusNotFound, code: "user_not_found"}
	}
	if err != nil {
		return err
	}
	memberships, err := a.db.Membership.Query().Where(membership.UserIDEQ(id)).WithTeam().Order(ent.Asc(membership.FieldCreatedAt)).All(ctx)
	if err != nil {
		return err
	}
	teams := make([]map[string]any, 0, len(memberships))
	for _, m := range memberships {
		teams = append(teams, map[string]any{"id": m.TeamID, "name": m.Edges.Team.Name, "role": m.Role})
	}
	report, err := recentModelUsage(ctx, a.db, usagerequest.UserIDEQ(id))
	if err != nil {
		return err
	}
	hosts := a.db.RelayHost.Query().Where(relayhost.UserIDEQ(id))
	counts, err := countHosts(ctx, hosts, report.AsOf)
	if err != nil {
		return err
	}
	rows, err := hosts.Select(relayhost.FieldOs, relayhost.FieldDshVersion, relayhost.FieldPluginVersion, relayhost.FieldLastSeenAt, relayhost.FieldPresenceExpiresAt).
		Order(ent.Desc(relayhost.FieldLastSeenAt), ent.Asc(relayhost.FieldID)).Limit(50).All(ctx)
	if err != nil {
		return err
	}
	devices := make([]map[string]any, 0, len(rows))
	for _, h := range rows {
		devices = append(devices, map[string]any{"os": h.Os, "dshVersion": h.DshVersion, "pluginVersion": h.PluginVersion,
			"lastSeenAt": h.LastSeenAt, "online": h.PresenceExpiresAt != nil && h.PresenceExpiresAt.After(report.AsOf)})
	}
	grants := a.db.PluginGrant.Query().Where(plugingrant.UserIDEQ(id), plugingrant.ClientEQ(auth.ClientApp),
		plugingrant.UsedAtGT(report.AsOf.Add(-auth.GrantIdle)), plugingrant.CreatedAtGT(report.AsOf.Add(-auth.GrantMaxTTL)))
	mobileCount, err := grants.Clone().Count(ctx)
	if err != nil {
		return err
	}
	var mobileLastUsed *time.Time
	if mobileCount != 0 {
		latest, err := grants.Select(plugingrant.FieldUsedAt).Order(ent.Desc(plugingrant.FieldUsedAt)).First(ctx)
		if !ent.IsNotFound(err) {
			if err != nil {
				return err
			}
			mobileLastUsed = &latest.UsedAt
		}
	}
	email := ""
	if u.Email != nil {
		email = *u.Email
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user":  userRow{ID: u.ID, Email: email, Name: u.Name, Locale: u.Locale, CreatedAt: u.CreatedAt.UTC().Format(time.RFC3339Nano)},
		"teams": teams, "dsh": counts, "devices": devices,
		"mobile": map[string]any{"signIns": mobileCount, "lastUsedAt": mobileLastUsed}, "usage": modelUsageSummary(report),
	})
	return nil
}

type hostCounts struct {
	Registered int `json:"registered"`
	Online     int `json:"online"`
}

func countHosts(ctx context.Context, hosts *ent.RelayHostQuery, now time.Time) (hostCounts, error) {
	registered, err := hosts.Clone().Count(ctx)
	if err != nil {
		return hostCounts{}, err
	}
	online, err := hosts.Clone().Where(relayhost.PresenceExpiresAtGT(now)).Count(ctx)
	return hostCounts{Registered: registered, Online: online}, err
}

func getTeamUsage(a *api, w http.ResponseWriter, r *http.Request, _ actor) error {
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	id := r.PathValue("id")
	if _, err := a.db.Team.Get(ctx, id); err != nil {
		if ent.IsNotFound(err) {
			return &apiError{status: http.StatusNotFound, code: "team_not_found"}
		}
		return err
	}
	report, err := recentModelUsage(ctx, a.db, usagerequest.TeamIDEQ(id))
	if err != nil {
		return err
	}
	start, _ := time.Parse(time.DateOnly, report.From)
	end := report.AsOf.UTC().Truncate(24*time.Hour).AddDate(0, 0, 1)
	workspace, err := workspaceActivity(ctx, a.db, start, end, id)
	if err != nil {
		return err
	}
	// These are personal computers of current members, not team-owned computers.
	hosts := a.db.RelayHost.Query().Where(matchRelated(relayhost.FieldUserID, membership.Table, membership.FieldUserID, membership.FieldTeamID, id))
	counts, err := countHosts(ctx, hosts, report.AsOf)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"dsh": counts, "usage": modelUsageSummary(report), "workspaceUsage": workspace})
	return nil
}
