package relay

import (
	"encoding/json"
	"github.com/getkin/kin-openapi/openapi3"
	"path/filepath"
	"runtime"
	"testing"
)

func TestReportedHostTeams(t *testing.T) {
	_, here, _, _ := runtime.Caller(0)
	spec, err := openapi3.NewLoader().LoadFromFile(filepath.Join(filepath.Dir(here), "..", "..", "api", "openapi.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	schema := spec.Components.Schemas["RelayHost"].Value
	each(t, func(t *testing.T, w *world) {
		team := w.in.Team(w.adaID)
		otherTeam := w.in.Team(w.in.Account("member-of-another-team@example.test"))
		phone := w.phone(w.adaPhone)
		other := w.phone(w.bobPhone)
		hello := obj{"t": "hello", "token": w.ada, "clientId": "teams-client", "name": "team laptop", "dshVersion": "1", "teams": []string{otherTeam, team, team}}
		host := w.open("/relay/plugin", hello)
		id := host.hostID()
		updated := func() { equal(t, phone.next(is("presence")), obj{"t": "presence", "hostId": id}) }
		check := func(want any) {
			t.Helper()
			equal(t, w.r.db.RelayHost.GetX(t.Context(), id).Teams, want)
			status, listed := w.console(w.adaID, "GET", "/api/relay/hosts", "", false)
			if status != 200 {
				t.Fatalf("list %d", status)
			}
			legacyStatus, legacy := w.console(w.adaID, "GET", "/relay/hosts", "", false)
			equal(t, legacyStatus, status)
			equal(t, legacy, listed)
			rows := listed["hosts"].([]any)
			if len(rows) != 1 {
				t.Fatalf("hosts %v", rows)
			}
			h := rows[0].(obj)
			if _, ok := h["teams"]; !ok {
				t.Fatal("missing teams")
			}
			equal(t, h["teams"], want)
			if err := schema.VisitJSON(h); err != nil {
				t.Fatal(err)
			}
		}
		updated()
		check([]string{team})
		host.send(obj{"t": "teams", "teams": []string{otherTeam}})
		updated()
		check([]string{})
		for _, invalid := range []obj{{"t": "teams"}, {"t": "teams", "teams": nil}, {"t": "teams", "teams": "bad"}, {"t": "teams", "teams": []any{nil}}, {"t": "teams", "teams": []string{" "}}} {
			host.send(invalid)
		}
		host.send(obj{"t": "ping"})
		host.next(is("pong"))
		phone.none(is("presence"))
		check([]string{})
		host.send(obj{"t": "teams", "teams": []string{team}})
		updated()
		check([]string{team})
		delete(hello, "teams")
		old := w.open("/relay/plugin", hello)
		equal(t, old.hostID(), id)
		updated()
		check(nil)
		other.none(is("presence"))
		hello["teams"] = nil
		data, _ := json.Marshal(hello)
		if _, ok := parseHello(data); ok {
			t.Fatal("null is not a valid hello teams array")
		}
	})
}
