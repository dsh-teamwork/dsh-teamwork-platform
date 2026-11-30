package manage_test

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

func TestCommunityOperationsReadOnlyAggregates(t *testing.T) {
	each(t, admins, func(t *testing.T, w world) {
		ctx := t.Context()
		user := w.in.Account("operator-metrics@example.test")
		team := w.in.Team(user)
		now := time.Now().UTC()
		query := "INSERT INTO usage_requests (id, created_at, team_id, user_id, submitted_config_id, config_id, provider, model, stream, state, route_owner, meter, error_code, input_tokens, output_tokens) VALUES ('community-usage', ?, ?, ?, '', '', 'fixture', 'model', false, 'settled', '', '', '', 12, 4)"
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
		for _, path := range []string{"/api/admin/activity/overview", "/api/admin/ops/tokens", "/api/admin/ops/dsh"} {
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
