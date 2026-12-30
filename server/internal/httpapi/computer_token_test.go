package httpapi_test

import (
	"bytes"
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// A computer token (ADR 0038) reaches one team's configuration, models,
// members' handles and its member's budget, and nothing else, so an agent that reads it from a cloud computer can do no
// more than the computer's DSH needs.
func TestComputerTokenReachesOneTeamsConfigsModelsAndMembersOnly(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		ok := func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"choices":[]}`) }
		ua, ub := newUpstream(t, ok), newUpstream(t, ok)
		e.admin("owner@x.io")
		b, userID := e.person("member@x.io")
		teamA, modelA := stubTeam(t, b, ua, "sk-a")
		_, modelB := stubTeam(t, b, ub, "sk-b")
		seal := func(p auth.Purpose, c auth.Claims, ttl time.Duration) *plugin {
			token, _, err := auth.NewSealer(secret, nil).Seal(p, c, ttl)
			if err != nil {
				t.Fatal(err)
			}
			return &plugin{e: e, token: token}
		}
		computer := seal(auth.ComputerBearer, auth.Claims{Sub: userID, Via: "computer", Team: teamA, Host: "session-1"}, time.Hour)

		// The configuration it syncs is its team's alone.
		snap := must(t, computer.get("/api/configs"), 200)
		teams := snap["teams"].([]any)
		if len(teams) != 1 || teams[0].(map[string]any)["teamId"] != teamA {
			t.Fatalf("computer token synced %v", teams)
		}
		if n := len(must(t, e.pluginFor(b).get("/api/configs"), 200)["teams"].([]any)); n != 2 {
			t.Fatalf("the member's own plugin token sees %d teams", n)
		}

		// Its team's model answers; the member's other team's model is refused.
		must(t, call(computer, modelA, false), 200)
		if r := call(computer, modelB, false); r.status != http.StatusForbidden || ub.hits() != 0 {
			t.Fatalf("another team's model: %d %s, upstream hits %d", r.status, r.body, ub.hits())
		}

		// It reads its team's members for the handles a loop draft names, with
		// no email even for an admin, and its member's own budget; another
		// team is one it is not in.
		members := must(t, computer.get("/api/teams/"+teamA), 200)["members"].([]any)
		if len(members) == 0 || members[0].(map[string]any)["email"] != nil {
			t.Fatalf("the team as a computer reads it: %v", members)
		}
		must(t, computer.get("/api/teams/"+teamA+"/summary"), 200)
		teamB := ""
		for _, team := range must(t, e.pluginFor(b).get("/api/configs"), 200)["teams"].([]any) {
			if id := team.(map[string]any)["teamId"].(string); id != teamA {
				teamB = id
			}
		}
		for _, path := range []string{"/api/teams/" + teamB, "/api/teams/" + teamB + "/summary"} {
			if r := computer.get(path); r.status != http.StatusNotFound {
				t.Fatalf("GET %s with another team's computer token: %d %s", path, r.status, r.body)
			}
		}

		// Every other route treats it as nobody.
		for _, path := range []string{"/api/profile", "/api/teams", "/api/teams/" + teamA + "/usage", "/api/teams/" + teamA + "/summary?scope=team"} {
			if r := computer.get(path); r.status != http.StatusUnauthorized {
				t.Fatalf("GET %s with a computer token: %d %s", path, r.status, r.body)
			}
		}
		if r := computer.post("/api/teams/"+teamA+"/configs", model("Planted")); r.status != http.StatusUnauthorized {
			t.Fatalf("a computer token wrote a config: %d %s", r.status, r.body)
		}

		// A computer token without a team, or sealed as a plugin token's kind, opens as nothing here.
		if r := seal(auth.ComputerBearer, auth.Claims{Sub: userID}, time.Hour).get("/api/configs"); r.status != http.StatusUnauthorized {
			t.Fatalf("a computer token with no team: %d", r.status)
		}
		if r := seal(auth.Session, auth.Claims{Sub: userID, Team: teamA}, time.Hour).get("/api/configs"); r.status != http.StatusUnauthorized {
			t.Fatalf("a session sealed as a Bearer: %d", r.status)
		}

		// Membership is re-read: removed from the team, it syncs nothing and calls nothing.
		d.Client.Membership.Delete().Where(membership.UserID(userID), membership.TeamID(teamA)).ExecX(context.Background())
		if teams := must(t, computer.get("/api/configs"), 200)["teams"].([]any); len(teams) != 0 {
			t.Fatalf("a removed member's computer still syncs %v", teams)
		}
		if r := call(computer, modelA, false); r.status != http.StatusForbidden {
			t.Fatalf("a removed member's computer still calls: %d", r.status)
		}
	})
}

func TestCloudAssistantWorkNotes(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		team, _, a, b, aid, bid := knowledgeTeam(t, e)
		base := "/api/teams/" + team + "/knowledge/my-notes"
		ctx := t.Context()
		assistant := func(uid string) *plugin {
			token, _, err := e.server.MintComputerToken(ctx, uid, team, "cloud-1", time.Hour)
			if err != nil {
				t.Fatal(err)
			}
			return (&plugin{e: e, token: token}).as(map[string]string{"Teamwork-Session": "session-1"})
		}
		cloud, other := assistant(aid), assistant(bid)
		on := map[string]any{"action": "cloud_set", "enabled": true}
		create := map[string]string{"action": "create", "title": "Units", "text": "Metric"}
		refused(t, "default off", cloud.post(base, create), 404, "knowledge_not_found")
		refused(t, "member agent cannot grant", e.pluginFor(a).post(base, on), 404, "knowledge_not_found")
		for _, p := range []*browser{a, b} {
			must(t, p.post(base, on), 200)
		}
		if d.Client.KnowledgeSpace.Query().CountX(ctx) != 0 {
			t.Fatal("permission created a notebook")
		}
		config := must(t, cloud.get("/api/configs"), 200)["teams"].([]any)[0].(map[string]any)
		if config["cloudNotes"] != true || config["computerMembership"] == nil {
			t.Fatal(config)
		}
		tree := map[string]string{"action": "tree"}
		if len(spaceIDs(t, cloud.post(base, tree))) != 0 {
			t.Fatal("unexpected tree")
		}
		top := must(t, cloud.post(base, map[string]string{"action": "new_folder", "title": "Projects"}), 200)["id"].(string)
		sub := must(t, e.pluginFor(a).post(base, map[string]string{"action": "new_folder", "title": "Specs", "folderId": top}), 200)["id"].(string)
		if len(spaceIDs(t, cloud.post(base, tree))) != 1 || len(spaceIDs(t, other.post(base, tree))) != 0 {
			t.Fatal("wrong tree scope")
		}
		refused(t, "foreign parent", other.post(base, map[string]string{"action": "new_folder", "title": "Other", "folderId": top}), 404, "knowledge_not_found")
		refused(t, "delete folder", cloud.post(base, map[string]string{"action": "delete_folder", "folderId": sub}), 404, "knowledge_not_found")
		create["folderId"] = sub
		doc := must(t, cloud.post(base, create), 200)
		treeResult := must(t, a.post(base, tree), 200)["spaces"].([]any)[0].(map[string]any)
		row := treeResult["documents"].([]any)[0].(map[string]any)
		if row["updatedActor"] != "agent" || row["id"] != doc["id"] {
			t.Fatal("missing private version provenance", row)
		}
		delete(create, "folderId")
		path := doc["folderPath"].([]any)
		if len(path) != 2 || path[0] != "Projects" || path[1] != "Specs" {
			t.Fatal(path)
		}
		id := doc["id"]
		read := map[string]any{"action": "read", "documentId": id}
		office, home := e.pluginFor(a), e.pluginFor(a)
		if must(t, office.post(base, read), 200)["text"] != "Metric" {
			t.Fatal("wrong notebook")
		}
		update := map[string]any{"action": "update", "documentId": id, "baseVersion": 1, "text": "SI"}
		must(t, home.post(base, update), 200)
		if must(t, cloud.post(base, read), 200)["text"] != "SI" {
			t.Fatal("stale cloud view")
		}
		found := cloud.post(base, map[string]string{"action": "search", "query": "Units"})
		if found.status != 200 || !bytes.Contains(found.body, []byte(id.(string))) {
			t.Fatal("cloud search missed note")
		}
		update["baseVersion"], update["text"] = 2, "SI units"
		must(t, cloud.post(base, update), 200)
		if must(t, office.post(base, read), 200)["text"] != "SI units" {
			t.Fatal("desktop missed cloud update")
		}
		if !bytes.Contains(found.body, []byte(`"folderPath":["Projects","Specs"]`)) {
			t.Fatal("missing search path")
		}
		mover := office.as(map[string]string{"Teamwork-Session": "office"})
		move := map[string]any{"action": "move", "folderId": "", "documentId": id}
		refused(t, "agent move without revision", cloud.post(base, move), 404, "knowledge_not_found")
		move["revision"] = doc["revision"]
		refused(t, "stale move", mover.post(base, move), 409, "knowledge_stale")
		current := must(t, cloud.post(base, read), 200)
		if current["folderId"] != sub {
			t.Fatal("update moved note")
		}
		move["revision"] = current["revision"]
		root := must(t, cloud.post(base, move), 200)
		if len(root["folderPath"].([]any)) != 0 {
			t.Fatal("not at root")
		}
		move["folderId"], move["revision"] = top, root["revision"]
		must(t, mover.post(base, move), 200)
		refused(t, "other cloud", other.post(base, read), 404, "knowledge_not_found")
		refused(t, "other cloud write", other.post(base, update), 404, "knowledge_not_found")
		refused(t, "cloud settings", cloud.post(base, on), 404, "knowledge_not_found")
		refused(t, "cloud impersonation", cloud.as(map[string]string{"Teamwork-Actor": "person"}).post(base, read), 404, "knowledge_not_found")
		refused(t, "cloud archive", cloud.post(base, map[string]any{"action": "archive", "documentId": id}), 404, "knowledge_not_found")
		team2 := newTeam(t, a, "Second")
		refused(t, "another team", cloud.post("/api/teams/"+team2+"/knowledge/my-notes", read), 404, "team_not_found")
		must(t, a.post(base, map[string]any{"action": "cloud_set", "enabled": false}), 200)
		refused(t, "revoked before config refresh", cloud.post(base, read), 404, "knowledge_not_found")
		must(t, office.post(base, read), 200)
		d.Client.Membership.Delete().Where(membership.TeamID(team), membership.UserID(aid)).ExecX(ctx)
		d.Client.Membership.Create().SetTeamID(team).SetUserID(aid).SetRole(membership.RoleMember).SetCloudNotes(true).SaveX(ctx)
		refused(t, "old token after rejoin", cloud.post(base, create), 404, "knowledge_not_found")
		must(t, assistant(aid).post(base, create), 200)
	})
}
