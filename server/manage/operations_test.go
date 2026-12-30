package manage_test

import (
	"fmt"
	"strings"
	"testing"
	"time"

	entsql "entgo.io/ent/dialect/sql"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
)

func TestListDSHMetrics(t *testing.T) {
	each(t, admins, func(t *testing.T, w world) {
		ctx := t.Context()
		owner, other := w.in.Account("owner@example.test"), w.in.Account("other@example.test")
		team := w.in.Team(owner)
		w.in.Member(team, other)
		w.in.Team(other)
		dialect := w.in.Dialect
		if dialect == "sqlite" {
			dialect = "sqlite3"
		}
		db := ent.NewClient(ent.Driver(entsql.OpenDB(dialect, w.in.SQL)))
		now := time.Now().UTC()
		today := now.Truncate(24 * time.Hour)
		for i, id := range []string{"private-a", "private-b"} {
			db.RelayHost.Create().SetID(id).SetUserID(owner).SetClientID(id).SetName(id).SetDshVersion("1").SetLastSeenAt(now).SetPresenceExpiresAt(now.Add(time.Duration(1-2*i) * time.Hour)).ExecX(ctx)
			for range 2 {
				pair := db.RelayPairing.Create().SetUserID(owner).SetHostID(id).SetDeviceName(id).SetConfirmedAt(today)
				if i == 1 {
					pair.SetRevokedAt(now)
				}
				pair.ExecX(ctx)
			}
			for j := i; j <= 1; j++ {
				day := today.AddDate(0, 0, -j)
				db.RelayHostDay.Create().SetHostID(id).SetDay(day).SetFirstSeenAt(day).SetLastSeenAt(day).SetDshVersion("1").ExecX(ctx)
			}
		}
		for kind, id := range map[string]string{"users": owner, "teams": team} {
			get := func(q string, want int) map[string]any {
				t.Helper()
				status, data := w.do(request{method: "GET", path: "/api/admin/" + kind + "?size=1&" + q, header: map[string]string{"x-api-key": key}})
				if status != want || strings.Contains(fmt.Sprint(data), "private-") {
					t.Fatalf("%s %s: %d %v", kind, q, status, data)
				}
				if want != 200 {
					return nil
				}
				return data[kind].([]any)[0].(map[string]any)
			}
			for _, metric := range []string{"registered", "paired", "activeToday", "online", "lastActiveAt"} {
				row := get("sort="+metric, 200)
				m := row["dsh"].(map[string]any)
				last, err := time.Parse(time.RFC3339, fmt.Sprint(m["lastActiveAt"]))
				if row["id"] != id || (kind == "teams" && row["members"] != float64(2)) || m["registered"] != float64(2) || m["paired"] != float64(1) || m["online"] != float64(1) || m["activeToday"] != float64(1) || err != nil || !last.Equal(today) {
					t.Fatalf("%s %s: %v", kind, metric, row)
				}
			}
			empty := get("sort=registered&direction=asc", 200)["dsh"].(map[string]any)
			if empty["registered"] != float64(0) || empty["lastActiveAt"] != nil {
				t.Fatal(empty)
			}
			if get("q=owner%40&sort=paired", 200)["id"] != id {
				t.Fatal("filtered result")
			}
			get("sort=unknown", 400)
			get("direction=unknown", 400)
		}
	})
}

func TestCustomerUsageScopeAndRedaction(t *testing.T) {
	each(t, admins, func(t *testing.T, w world) {
		ctx := t.Context()
		member := w.in.Account("customer@example.test")
		other := w.in.Account("other-customer@example.test")
		team, otherTeam := w.in.Team(member), w.in.Team(other)
		dialect := w.in.Dialect
		if dialect == "sqlite" {
			dialect = "sqlite3"
		}
		db := ent.NewClient(ent.Driver(entsql.OpenDB(dialect, w.in.SQL)))
		now := time.Now().UTC()
		secret := "private-content-never-returned"
		for _, item := range []struct{ user, team string }{{member, team}, {other, otherTeam}} {
			db.RelayHost.Create().SetUserID(item.user).SetName(secret).SetClientID(secret).SetDshVersion("1.2.3").
				SetLastSeenAt(now).SetPresenceExpiresAt(now.Add(time.Hour)).ExecX(ctx)
			db.PluginGrant.Create().SetUserID(item.user).SetClient("app").SetDevice(secret).SetVia("email").SetUsedAt(now).ExecX(ctx)
			page := db.Artifact.Create().SetOwnerID(item.user).SetTeamID(item.team).SetKind(artifact.KindHTML).SetSharing(artifact.SharingTeam).
				SetCurrentVersion(1).SetTitle(secret).SaveX(ctx)
			db.ArtifactVersion.Create().SetArtifactID(page.ID).SetAuthorID(item.user).SetSize(10).SetNumber(1).SetCreatedAt(now).ExecX(ctx)
			db.UsageRequest.Create().SetUserID(item.user).SetTeamID(item.team).SetConfigID("").SetProvider(secret).SetModel(secret).
				SetState(usagerequest.StateSettled).SetStream(false).SetCreatedAt(now).SetInputTokens(10).SetOutputTokens(2).ExecX(ctx)
		}
		userPath, teamPath := "/api/admin/users/"+member, "/api/admin/teams/"+team+"/usage"
		header := map[string]string{"x-api-key": key}
		for _, path := range []string{userPath, teamPath} {
			if status, _ := w.do(request{method: "GET", path: path}); status != 401 {
				t.Fatalf("usage exposed without credentials: %d", status)
			}
			status, data := w.do(request{method: "GET", path: path, header: header})
			if status != 200 || strings.Contains(fmt.Sprint(data), secret) {
				t.Fatalf("expected only operational metadata: %d %v", status, data)
			}
			if data["dsh"].(map[string]any)["registered"] != float64(1) || data["dsh"].(map[string]any)["online"] != float64(1) ||
				data["usage"].(map[string]any)["totals"].(map[string]any)["totalTokens"] != float64(12) {
				t.Fatalf("expected usage scoped to the customer: %v", data)
			}
			if path == teamPath {
				usage := data["workspaceUsage"].(map[string]any)
				if usage["pagesPublished"] != float64(1) || usage["pagesShared"] != float64(1) {
					t.Fatalf("expected only this team's pages: %v", usage)
				}
			} else if data["mobile"].(map[string]any)["signIns"] != float64(1) || len(data["teams"].([]any)) != 1 || len(data["devices"].([]any)) != 1 {
				t.Fatalf("expected only this user's sign-ins, memberships and DSH computers: %v", data)
			}
		}
	})
}

func TestCommunityOperationsReadOnlyAggregates(t *testing.T) {
	each(t, admins, func(t *testing.T, w world) {
		ctx := t.Context()
		user := w.in.Account("operator-metrics@example.test")
		team := w.in.Team(user)
		now := time.Now().UTC()
		query := "INSERT INTO usage_requests (id, created_at, team_id, user_id, config_id, provider, model, stream, state, route_owner, meter, error_code, input_tokens, output_tokens) VALUES ('community-usage', ?, ?, ?, '', 'fixture', 'model', false, 'settled', '', '', '', 12, 4)"
		if w.in.Dialect == "postgres" {
			query = strings.Replace(query, "?", "$1", 1)
			query = strings.Replace(query, "?", "$2", 1)
			query = strings.Replace(query, "?", "$3", 1)
		}
		if _, err := w.in.SQL.ExecContext(ctx, query, now, team, user); err != nil {
			t.Fatal(err)
		}
		header := map[string]string{"x-api-key": key}
		status, overview := w.do(request{method: "GET", path: "/api/admin/activity/overview", header: header})
		if status != 200 || overview["partial"] != true {
			t.Fatalf("overview: %d %v", status, overview)
		}
		activity := overview["activity"].(map[string]any)
		accounts := activity["accounts"].(map[string]any)
		collaboration := overview["collaboration"].(map[string]any)
		if accounts["users"] != float64(1) || accounts["teams"] != float64(1) || collaboration["activeUsers"] != float64(1) {
			t.Fatalf("overview activity: %v", overview)
		}
		for _, field := range []string{"commercial", "cloud", "search"} {
			if _, exists := overview[field]; exists {
				t.Fatalf("community overview unexpectedly has %s", field)
			}
		}
		for view, count := range map[string]int{"resources": 2, "collaboration": 3} {
			status, report := w.do(request{method: "GET", path: "/api/admin/ops/" + view, header: header})
			if status != 200 || len(report["sections"].([]any)) != count {
				t.Fatalf("%s: %d %v", view, status, report)
			}
			for _, row := range report["sections"].([]any) {
				if len(row.(map[string]any)["days"].([]any)) != 30 {
					t.Fatalf("missing UTC dates for %s", view)
				}
			}
		}
		status, tokens := w.do(request{method: "GET", path: "/api/admin/ops/tokens", header: header})
		if status != 200 || tokens["totals"].(map[string]any)["totalTokens"] != float64(16) || len(tokens["days"].([]any)) != 30 {
			t.Fatalf("tokens: %d %v", status, tokens)
		}
		status, dsh := w.do(request{method: "GET", path: "/api/admin/ops/dsh", header: header})
		if status != 200 || dsh["registered"] != float64(0) || len(dsh["days"].([]any)) != 30 {
			t.Fatalf("DSH: %d %v", status, dsh)
		}
		if _, exists := dsh["cloud"]; exists {
			t.Fatal("community DSH unexpectedly has Cloud state")
		}
		for _, path := range []string{"/api/admin/activity/overview?date=bad", "/api/admin/ops/tokens?route=bad", "/api/admin/ops/dsh?from=bad"} {
			if status, _ := w.do(request{method: "GET", path: path, header: header}); status != 400 {
				t.Fatalf("invalid operations query %s: %d", path, status)
			}
		}
		for _, path := range []string{"/api/admin/activity/overview", "/api/admin/ops/tokens", "/api/admin/ops/dsh", "/api/admin/ops/resources", "/api/admin/ops/collaboration"} {
			if status, _ := w.do(request{method: "GET", path: path}); status != 401 {
				t.Fatalf("unauthenticated operations route %s: %d", path, status)
			}
		}
		encoded := fmt.Sprint(overview, tokens, dsh)
		if strings.Contains(encoded, "operator-metrics@example.test") || strings.Contains(encoded, user) {
			t.Fatalf("operations response has an account identity: %s", encoded)
		}
	})
}
