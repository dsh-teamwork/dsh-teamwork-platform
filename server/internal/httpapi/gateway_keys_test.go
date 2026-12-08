package httpapi_test

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// keyCall is a harness calling a team's gateway with a gateway key.
func keyCall(e *env, teamID, model, key string) response {
	return do(e.t, http.DefaultClient, "POST", e.url+"/api/llm/teams/"+teamID+"/chat/completions",
		map[string]any{"model": model, "messages": []any{map[string]string{"role": "user", "content": "hi"}}},
		map[string]string{"Authorization": "Bearer " + key})
}

// A gateway key is the team's (docs/adr/0101-gateway-keys-belong-to-the-team.md):
// only its admins make, list and revoke one; it opens the team's gateway and
// nothing else; its calls belong to no member, are metered under the key and
// count against the team's budgets and the key's own, never a member's; and it
// stops when revoked or expired.
func TestGatewayKeys(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"usage":`+usageFixture+`}`) })
		admin := e.admin("admin@keys.test")
		teamID, modelID := stubTeam(t, admin, u, "sk-team")
		_, model := route(e.pluginFor(admin), modelID)
		member, memberID := joined(t, e, admin, teamID, "member@keys.test")
		otherTeam := newTeam(t, admin, "Other team")
		path := "/api/teams/" + teamID + "/gateway-keys"

		// A member neither makes, lists nor revokes one; an agent never mints one.
		refused(t, "a member making a key", member.post(path, map[string]any{"name": "Laptop", "expiresInDays": 30}), 403, "admin_required")
		refused(t, "a member listing keys", member.get(path), 403, "admin_required")
		refused(t, "a plugin minting a key", e.pluginFor(admin).post(path, map[string]any{"name": "Agent", "expiresInDays": 1}), 403, "gateway_key_browser_only")
		refused(t, "too long a life", admin.post(path, map[string]any{"name": "Long", "expiresInDays": 366}), 400, "invalid_request")

		created := must(t, admin.post(path, map[string]any{"name": "CI, OpenCode", "expiresInDays": 30}), 201)
		secret, keyID := created["secret"].(string), created["id"].(string)
		if !strings.HasPrefix(secret, "dshtw_") || created["createdBy"] == nil || created["usedAt"] != nil {
			t.Fatalf("created %+v", created)
		}
		stored := d.Client.GatewayKey.GetX(t.Context(), keyID)
		if strings.Contains(stored.SecretHash, secret) || len(stored.SecretHash) != 64 {
			t.Fatalf("the secret is kept as itself: %q", stored.SecretHash)
		}
		refused(t, "a member revoking it", member.send("DELETE", path+"/"+keyID, nil), 403, "admin_required")

		// It calls the team's model with the team's provider key, as no member.
		must(t, keyCall(e, teamID, model, secret), 200)
		u.mu.Lock()
		got := u.auths[len(u.auths)-1]
		u.mu.Unlock()
		if got != "Bearer sk-team" {
			t.Fatalf("upstream saw %q", got)
		}
		// It lists the team's model ids, OpenAI's way, and no other team's.
		models := "/api/llm/teams/" + teamID + "/models"
		bearer := map[string]string{"Authorization": "Bearer " + secret}
		listed := must(t, do(t, http.DefaultClient, "GET", e.url+models, nil, bearer), 200)
		if data := listed["data"].([]any); listed["object"] != "list" || len(data) != 1 || data[0].(map[string]any)["id"] != model {
			t.Fatalf("models by key %v, want %q", listed, model)
		}
		refused(t, "another team's models by key", do(t, http.DefaultClient, "GET", e.url+"/api/llm/teams/"+otherTeam+"/models", nil, bearer), 401, "unauthorized")
		if mine := must(t, e.pluginFor(member).get(models), 200); len(mine["data"].([]any)) != 1 {
			t.Fatalf("models for a member's plugin %v", mine)
		}
		refused(t, "a team the plugin's person is not in", e.pluginFor(member).get("/api/llm/teams/"+otherTeam+"/models"), 403, "model_forbidden")
		row := d.Client.UsageRequest.Query().Where(usagerequest.TeamID(teamID), usagerequest.GatewayKeyID(keyID)).OnlyX(t.Context())
		if row.UserID != "" || row.ComputerID != "" || row.State != usagerequest.StateSettled {
			t.Fatalf("usage row %+v", row)
		}
		stats := must(t, admin.get("/api/teams/"+teamID+"/usage/stats"), 200)
		keys := stats["keys"].([]any)
		if len(keys) != 1 || keys[0].(map[string]any)["id"] != keyID || keys[0].(map[string]any)["name"] != "CI, OpenCode" ||
			keys[0].(map[string]any)["calls"] != float64(1) || len(stats["members"].([]any)) != 0 || len(stats["computers"].([]any)) != 0 {
			t.Fatalf("the team's usage by key %+v", stats)
		}
		if mine := must(t, member.get("/api/teams/"+teamID+"/usage/stats"), 200); len(mine["keys"].([]any)) != 0 || mine["totals"].(map[string]any)["calls"] != float64(0) {
			t.Fatalf("a member's usage holds the key's %+v", mine)
		}

		// A member's budget never holds a key's call; the key's own does, which
		// members do not see. (The stub upstream gives no bound a budget could
		// hold, so a budget that applies refuses the call outright.)
		must(t, admin.send("PUT", "/api/teams/"+teamID+"/budgets", budgetBody("default_member", "", "0", 0)), 200)
		if r := chat(e.pluginFor(member), modelID, map[string]any{"messages": []any{map[string]string{"role": "user", "content": "hi"}}}); r.status != 403 {
			t.Fatalf("a member past their budget: %d %s", r.status, r.body)
		}
		must(t, keyCall(e, teamID, model, secret), 200)
		refused(t, "a budget for no key", admin.send("PUT", "/api/teams/"+teamID+"/budgets", budgetBody("key", "nokey", "0", 0)), 404, "gateway_key_not_found")
		must(t, admin.send("PUT", "/api/teams/"+teamID+"/budgets", budgetBody("key", keyID, "0", 0)), 200)
		refused(t, "a key under its own budget", keyCall(e, teamID, model, secret), 403, "budget_bound_unavailable")
		if page := must(t, member.get("/api/teams/"+teamID+"/budgets"), 200); strings.Contains(string(member.get("/api/teams/"+teamID+"/budgets").body), keyID) {
			t.Fatalf("a member sees the key's budget %+v", page)
		}
		off := budgetBody("key", keyID, "0", 1)
		off["enabled"], off["points"] = false, nil
		must(t, admin.send("PUT", "/api/teams/"+teamID+"/budgets", off), 200)
		must(t, keyCall(e, teamID, model, secret), 200)

		// Nothing but its own team's gateway opens to it, and a member leaving
		// changes nothing: it was never theirs.
		refused(t, "another team's gateway", keyCall(e, otherTeam, model, secret), 401, "unauthorized")
		bearer = map[string]string{"Authorization": "Bearer " + secret}
		for _, p := range []string{"/api/configs", "/api/teams", "/api/teams/" + teamID, path} {
			refused(t, p, do(t, http.DefaultClient, "GET", e.url+p, nil, bearer), 401, "unauthorized")
		}
		refused(t, "a key that is not one", keyCall(e, teamID, model, "dshtw_"+strings.Repeat("0", 43)), 401, "unauthorized")
		must(t, admin.send("DELETE", "/api/teams/"+teamID+"/members/"+memberID, nil), 204)
		must(t, keyCall(e, teamID, model, secret), 200)

		// The team holds at most fifty live keys.
		if got := do(t, admin.client, "GET", e.url+path, nil, nil); strings.Contains(string(got.body), secret) || !strings.Contains(string(got.body), keyID) {
			t.Fatalf("admin list %s", got.body)
		}
		for i := 1; i < 50; i++ {
			must(t, admin.post(path, map[string]any{"name": "Spare", "expiresInDays": 1}), 201)
		}
		refused(t, "a key past the limit", admin.post(path, map[string]any{"name": "One too many", "expiresInDays": 1}), 409, "gateway_key_limit")

		// Expired, it stops.
		d.Client.GatewayKey.UpdateOneID(keyID).SetExpiresAt(time.Now().Add(-time.Second)).ExecX(t.Context())
		refused(t, "an expired key", keyCall(e, teamID, model, secret), 401, "unauthorized")
		d.Client.GatewayKey.UpdateOneID(keyID).SetExpiresAt(time.Now().Add(time.Hour)).ExecX(t.Context())
		must(t, keyCall(e, teamID, model, secret), 200)

		// An admin revokes it; its usage stays the key's.
		must(t, admin.send("DELETE", path+"/"+keyID, nil), 204)
		refused(t, "a revoked key", keyCall(e, teamID, model, secret), 401, "unauthorized")
		if n := d.Client.UsageRequest.Query().Where(usagerequest.GatewayKeyID(keyID)).CountX(t.Context()); n != 5 {
			t.Fatalf("usage kept %d", n)
		}
	})
}
