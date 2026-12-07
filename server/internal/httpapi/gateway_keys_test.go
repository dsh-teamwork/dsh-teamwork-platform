package httpapi_test

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/gatewaykey"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// keyCall is a harness calling a team's gateway with a gateway key.
func keyCall(e *env, teamID, model, key string) response {
	return do(e.t, http.DefaultClient, "POST", e.url+"/api/llm/teams/"+teamID+"/chat/completions",
		map[string]any{"model": model, "messages": []any{map[string]string{"role": "user", "content": "hi"}}},
		map[string]string{"Authorization": "Bearer " + key})
}

// A gateway key opens its team's gateway and nothing else, is billed to its
// member and counted as itself, and stops when revoked, expired or when its
// member leaves (docs/adr/0094-gateway-keys.md).
func TestGatewayKeys(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"usage":`+usageFixture+`}`) })
		admin := e.admin("admin@keys.test")
		teamID, modelID := stubTeam(t, admin, u, "sk-team")
		_, model := route(e.pluginFor(admin), modelID)
		member, memberID := joined(t, e, admin, teamID, "member@keys.test")
		other, _ := joined(t, e, admin, teamID, "other@keys.test")
		otherTeam := newTeam(t, admin, "Other team")
		path := "/api/teams/" + teamID + "/gateway-keys"

		created := must(t, member.post(path, map[string]any{"name": "Laptop, OpenCode", "expiresInDays": 30}), 201)
		secret, keyID := created["secret"].(string), created["id"].(string)
		if !strings.HasPrefix(secret, "dshtw_") || created["userId"] != memberID || created["usedAt"] != nil {
			t.Fatalf("created %+v", created)
		}
		stored := d.Client.GatewayKey.GetX(t.Context(), keyID)
		if strings.Contains(stored.SecretHash, secret) || len(stored.SecretHash) != 64 {
			t.Fatalf("the secret is kept as itself: %q", stored.SecretHash)
		}

		// It calls the team's model with the team's provider key.
		must(t, keyCall(e, teamID, model, secret), 200)
		u.mu.Lock()
		got := u.auths[len(u.auths)-1]
		u.mu.Unlock()
		if got != "Bearer sk-team" {
			t.Fatalf("upstream saw %q", got)
		}
		row := d.Client.UsageRequest.Query().Where(usagerequest.TeamID(teamID), usagerequest.UserID(memberID)).OnlyX(t.Context())
		if row.ComputerID != "key:"+keyID || row.ComputerName != "Laptop, OpenCode" || row.State != usagerequest.StateSettled {
			t.Fatalf("usage row %+v", row)
		}
		stats := must(t, member.get("/api/teams/"+teamID+"/usage/stats"), 200)
		computers := stats["computers"].([]any)
		if len(computers) != 1 || computers[0].(map[string]any)["id"] != "key:"+keyID || computers[0].(map[string]any)["calls"] != float64(1) {
			t.Fatalf("usage by key %+v", computers)
		}

		// Nothing but its own team's gateway opens to it.
		refused(t, "another team's gateway", keyCall(e, otherTeam, model, secret), 401, "unauthorized")
		bearer := map[string]string{"Authorization": "Bearer " + secret}
		for _, p := range []string{"/api/configs", "/api/teams", "/api/teams/" + teamID, path} {
			refused(t, p, do(t, http.DefaultClient, "GET", e.url+p, nil, bearer), 401, "unauthorized")
		}
		refused(t, "a key that is not one", keyCall(e, teamID, model, "dshtw_"+strings.Repeat("0", 43)), 401, "unauthorized")

		// Only the person in the console manages keys; an agent cannot mint one.
		refused(t, "a plugin minting a key", e.pluginFor(member).post(path, map[string]any{"name": "Agent", "expiresInDays": 1}), 403, "gateway_key_browser_only")
		refused(t, "too long a life", member.post(path, map[string]any{"name": "Long", "expiresInDays": 366}), 400, "invalid_request")

		// A member lists their own; an admin lists all; a member cannot ask for all.
		mine := do(t, member.client, "GET", e.url+path, nil, nil)
		if strings.Contains(string(mine.body), secret) || !strings.Contains(string(mine.body), keyID) {
			t.Fatalf("own list %s", mine.body)
		}
		must(t, other.post(path, map[string]any{"name": "Other", "expiresInDays": 7}), 201)
		if got := do(t, other.client, "GET", e.url+path, nil, nil); strings.Contains(string(got.body), keyID) {
			t.Fatalf("another member sees the key: %s", got.body)
		}
		refused(t, "a member asking for all", member.get(path+"?all=1"), 403, "admin_required")
		if got := do(t, admin.client, "GET", e.url+path+"?all=1", nil, nil); !strings.Contains(string(got.body), keyID) || strings.Count(string(got.body), `"id"`) != 2 {
			t.Fatalf("admin list %s", got.body)
		}
		refused(t, "another member revoking it", other.send("DELETE", path+"/"+keyID, nil), 404, "gateway_key_not_found")
		for i := 1; i < 20; i++ {
			must(t, other.post(path, map[string]any{"name": "Spare", "expiresInDays": 1}), 201)
		}
		refused(t, "a key past the limit", other.post(path, map[string]any{"name": "One too many", "expiresInDays": 1}), 409, "gateway_key_limit")

		// Expired, it stops.
		d.Client.GatewayKey.UpdateOneID(keyID).SetExpiresAt(time.Now().Add(-time.Second)).ExecX(t.Context())
		refused(t, "an expired key", keyCall(e, teamID, model, secret), 401, "unauthorized")
		d.Client.GatewayKey.UpdateOneID(keyID).SetExpiresAt(time.Now().Add(time.Hour)).ExecX(t.Context())
		must(t, keyCall(e, teamID, model, secret), 200)

		// An admin revokes it; its usage stays the key's.
		must(t, admin.send("DELETE", path+"/"+keyID, nil), 204)
		refused(t, "a revoked key", keyCall(e, teamID, model, secret), 401, "unauthorized")
		if n := d.Client.UsageRequest.Query().Where(usagerequest.ComputerID("key:" + keyID)).CountX(t.Context()); n != 2 {
			t.Fatalf("usage kept %d", n)
		}

		// A member who leaves takes their keys with them.
		again := must(t, member.post(path, map[string]any{"name": "Desktop", "expiresInDays": 1}), 201)
		must(t, member.send("DELETE", "/api/teams/"+teamID+"/membership", nil), 204)
		refused(t, "a key of a member who left", keyCall(e, teamID, model, again["secret"].(string)), 401, "unauthorized")
		if n := d.Client.GatewayKey.Query().Where(gatewaykey.UserID(memberID)).CountX(t.Context()); n != 0 {
			t.Fatalf("%d keys outlived their member", n)
		}
	})
}
