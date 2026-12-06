package httpapi_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/plugingrant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestUsageComputersKeepMemberScopeAndHistoricalOrigins(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		upstream := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"usage":`+usageFixture+`}`) })
		admin := e.admin("computer-admin@stats.test")
		teamID, modelID := stubTeam(t, admin, upstream, "sk-test")
		member, memberID := e.person("computer-member@stats.test")
		path := "/api/teams/" + teamID
		must(t, admin.post(path+"/members", map[string]string{"email": "computer-member@stats.test"}), 201)
		plugin := e.pluginFor(member)
		grant := d.Client.PluginGrant.Query().Where(plugingrant.UserID(memberID)).OnlyX(t.Context())
		host := d.Client.RelayHost.Create().SetUserID(memberID).SetClientID("one-computer").SetName("Laptop").SetDshVersion("1").SetLastSeenAt(time.Now()).SetGrantID(grant.ID).SaveX(t.Context())
		// Headers/body cannot attribute a call to a different computer.
		must(t, call(plugin.as(map[string]string{"Teamwork-Computer": "Spoofed computer"}), modelID, false), 200)
		d.Client.RelayHost.UpdateOneID(host.ID).SetName("Renamed laptop").ExecX(t.Context())
		must(t, call(plugin, modelID, false), 200)
		d.Client.UsageRequest.Create().SetTeamID(teamID).SetUserID(memberID).SetConfigID(modelID).SetProvider("stub").SetModel("stub").SetStream(false).SetState(usagerequest.StateSettled).SetPointUnits(0).SetInputTokens(7).ExecX(t.Context())
		must(t, call(e.pluginFor(admin), modelID, false), 200)
		// Removing an operational DSH must not remove or reattribute recorded usage.
		d.Client.RelayHost.DeleteOneID(host.ID).ExecX(t.Context())
		stats := must(t, member.get(path+"/usage/stats?userId=someone-else"), 200)
		computers := stats["computers"].([]any)
		if len(computers) != 2 {
			t.Fatalf("own computer and historical bucket: %+v", computers)
		}
		computer := computers[0].(map[string]any)
		historical := computers[1].(map[string]any)
		if computer["id"] != "relay:"+host.ID || computer["calls"] != float64(2) || computer["points"] != "20.4" || computer["input"] != float64(4000) || computer["output"] != float64(2000) {
			t.Fatalf("attributed calls: %+v", computer)
		}
		if historical["id"] != "" || historical["name"] != "" || historical["calls"] != float64(1) || historical["input"] != float64(7) {
			t.Fatalf("historical bucket: %+v", historical)
		}
		if stats["totals"].(map[string]any)["calls"] != float64(3) {
			t.Fatalf("scope leaked: %+v", stats)
		}
	})
}
