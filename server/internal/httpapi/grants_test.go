package httpapi_test

import (
	"encoding/json"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func grantsOf(t *testing.T, r response) []map[string]any {
	t.Helper()
	if r.status != 200 {
		t.Fatalf("grants: %d %s", r.status, r.body)
	}
	var out []map[string]any
	if err := json.Unmarshal(r.body, &out); err != nil {
		t.Fatal(err)
	}
	return out
}

// A person sees every plugin and phone app signed in to their account and
// ends any of them; a plugin's token, an agent's, can do neither (ADR 0084).
func TestRevokingDevices(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		ann, _ := e.person("ann@x.io")
		bo, _ := e.person("bo@x.io")
		desk := e.pluginFor(ann)
		phone := e.appFor(ann)
		laptop := e.pluginFor(ann)
		theirs := e.pluginFor(bo)

		grants := grantsOf(t, ann.get("/api/grants"))
		clients := map[string]int{}
		for _, g := range grants {
			clients[g["client"].(string)]++
			if g["current"] != false {
				t.Fatalf("a browser's list marks a grant current: %v", g)
			}
		}
		if len(grants) != 3 || clients["plugin"] != 2 || clients["app"] != 1 {
			t.Fatalf("ann's grants: %v", grants)
		}

		// The app sees its own sign-in marked.
		var current string
		for _, g := range grantsOf(t, phone.send("GET", "/api/grants", nil)) {
			if g["current"] == true {
				current = g["id"].(string)
				if g["client"] != "app" {
					t.Fatalf("the app's own grant: %v", g)
				}
			}
		}
		if current == "" {
			t.Fatal("the app's own grant is not marked")
		}

		refused(t, "a plugin listing its person's devices", desk.send("GET", "/api/grants", nil), 403, "agent_not_allowed")
		refused(t, "a plugin revoking them", desk.send("DELETE", "/api/grants", nil), 403, "agent_not_allowed")
		theirID := grantsOf(t, bo.get("/api/grants"))[0]["id"].(string)
		refused(t, "someone else's grant", ann.send("DELETE", "/api/grants/"+theirID, nil), 404, "grant_not_found")

		// Revoking the app's grant shuts the app out at once, and nothing else.
		must(t, ann.send("DELETE", "/api/grants/"+current, nil), 204)
		refused(t, "the revoked app", phone.send("GET", "/api/profile", nil), 401, "unauthorized")
		must(t, desk.send("GET", "/api/configs", nil), 200)

		// Revoking all shuts out every plugin of the account, not another's.
		must(t, ann.send("DELETE", "/api/grants", nil), 204)
		refused(t, "a plugin after revoking all", laptop.send("GET", "/api/configs", nil), 401, "unauthorized")
		if left := grantsOf(t, ann.get("/api/grants")); len(left) != 0 {
			t.Fatalf("left after revoking all: %v", left)
		}
		must(t, theirs.send("GET", "/api/configs", nil), 200)
	})
}
