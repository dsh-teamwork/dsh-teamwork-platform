package httpapi_test

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/plugingrant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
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

// Each device says what it is: the app the model it named when it signed in,
// a plugin the computer the relay last saw connect with its sign-in.
func TestDevicesAreNamed(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		ann, annID := e.person("ann@x.io")
		exchange := func(device string) response {
			verifier := strings.Repeat("d", 43)
			code := must(t, ann.post("/api/auth/plugin/code", map[string]string{"challenge": auth.ChallengeOf(verifier), "redirectUri": wire.AppReturn}), 200)["code"].(string)
			return do(t, http.DefaultClient, "POST", e.url+"/api/auth/plugin/token", map[string]string{"code": code, "verifier": verifier, "device": device}, nil)
		}
		refused(t, "a device name past 64 characters", exchange(strings.Repeat("x", 65)), 400, "invalid_request")
		must(t, exchange(" iPhone 15 Pro\n"), 200)

		e.pluginFor(ann)
		desk := d.Client.PluginGrant.Query().Where(plugingrant.UserID(annID), plugingrant.Client("")).OnlyX(t.Context())
		host := func(client, name string, seen time.Time) {
			d.Client.RelayHost.Create().SetUserID(annID).SetClientID(client).SetName(name).SetDshVersion("1").SetLastSeenAt(seen).SetGrantID(desk.ID).ExecX(t.Context())
		}
		host("old", "Old laptop", time.Now().Add(-time.Hour))
		host("desk", "Ann's desk", time.Now())

		named := map[string][2]any{}
		for _, g := range grantsOf(t, ann.get("/api/grants")) {
			named[g["client"].(string)] = [2]any{g["device"], g["computer"]}
		}
		if got := named["app"]; got != [2]any{"iPhone 15 Pro", nil} {
			t.Fatalf("the app's device and computer: %v", got)
		}
		if got := named["plugin"]; got != [2]any{nil, "Ann's desk"} {
			t.Fatalf("the plugin's device and computer: %v", got)
		}
	})
}
