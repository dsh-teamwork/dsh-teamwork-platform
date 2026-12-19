package httpapi_test

import (
	"strconv"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// attentionOf is what GET /api/attention says waits on a caller in teamID.
func attentionOf(t *testing.T, r response, teamID string) map[string]any {
	t.Helper()
	for _, a := range must(t, r, 200)["teams"].([]any) {
		if v := a.(map[string]any); v["teamId"] == teamID {
			return v
		}
	}
	t.Fatalf("no attention for %s", teamID)
	return nil
}

func count(a map[string]any, key string) int {
	return int(a["actions"].(map[string]any)[key].(float64))
}

func fresh(a map[string]any, area string) (int, any) {
	f := a["fresh"].(map[string]any)[area].(map[string]any)
	return int(f["count"].(float64)), f["through"]
}

func TestOpeningOneMentionLeavesOtherDocumentsUnread(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		teamID, owner, a, b, aID, bID := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID
		create := func(title string) (string, string) {
			space := must(t, owner.post(base+"/knowledge/spaces", map[string]string{"name": title}), 201)["id"].(string)
			doc := must(t, owner.post(base+"/knowledge/documents", map[string]string{"spaceId": space, "title": title, "text": "@[A](" + aID + ") @[B](" + bID + ")"}), 201)
			return space, doc["id"].(string)
		}
		s1, first := create("Plans")
		s2, second := create("Reports")
		mentions := func(who *browser) map[string]any {
			return attentionOf(t, who.get("/api/attention"), teamID)["fresh"].(map[string]any)["knowledgeMentions"].(map[string]any)
		}
		m := mentions(b)
		if m["count"] != float64(2) || m["documents"] == nil {
			t.Fatal(m)
		}
		input := map[string]any{"area": "knowledgeMentions", "documentId": second, "through": m["through"]}
		pb := e.pluginFor(b)
		for range 2 {
			must(t, pb.post(base+"/seen", input), 204)
		}
		m = mentions(b)
		if m["count"] != float64(1) || m["seen"] != nil || mentions(a)["count"] != float64(2) {
			t.Fatal(m)
		}
		rows := m["documents"].([]any)
		if len(rows) != 1 || rows[0].(map[string]any)["spaceId"] != s1 || rows[0].(map[string]any)["documentId"] != first {
			t.Fatal(rows)
		}
		list := must(t, b.get(base+"/knowledge/mentions"), 200)["documents"].([]any)
		if len(list) != 2 {
			t.Fatal(list)
		}
		for _, row := range list {
			r := row.(map[string]any)
			if (r["mentionSeen"] == true) != (r["spaceId"] == s2) {
				t.Fatal(r)
			}
		}
		input["documentId"] = ""
		must(t, b.post(base+"/seen", input), 400)
		input["documentId"] = first
		input["area"] = "knowledgeEdits"
		must(t, b.post(base+"/seen", input), 400)
		input["area"] = "knowledgeMentions"
		input["through"] = "2020-01-01T00:00:00Z"
		must(t, b.post(base+"/seen", input), 204)
		if mentions(b)["count"] != float64(1) {
			t.Fatal("stale read cleared a newer mention")
		}
		input["through"] = m["through"]
		must(t, b.post(base+"/seen", input), 204)
		if m := mentions(b); m["count"] != float64(0) || m["through"] != nil || m["documents"] != nil {
			t.Fatal(m)
		}
	})
}

func TestNewAgentEditsReachBeyondTheRecentFeed(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		teamID, owner, editor, reader, editorID, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, owner.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		must(t, owner.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "team", "readers": []string{}, "editors": []string{editorID}}), 200)
		doc := must(t, owner.post(base+"/documents", map[string]any{"spaceId": space, "title": "Deploys", "text": "Start"}), 201)["id"].(string)
		agent := e.pluginFor(editor)
		for v := 1; v <= 31; v++ {
			must(t, agent.post(base+"/documents/"+doc+"/proposals", map[string]any{"baseVersion": v, "text": strconv.Itoa(v)}), 201)
		}
		changes := func(who *browser, query string) []any {
			return must(t, who.get(base+"/changes"+query), 200)["changes"].([]any)
		}
		const unseen = "?newEdits=true"
		if len(changes(owner, "")) != 30 || len(changes(reader, unseen)) != 0 {
			t.Fatal("the general feed must remain bounded and a reader must not see the owner's updates")
		}
		attention := attentionOf(t, owner.get("/api/attention"), teamID)
		n, through := fresh(attention, "knowledgeEdits")
		docs := attention["fresh"].(map[string]any)["knowledgeEdits"].(map[string]any)["documents"].([]any)
		if len(docs) != 1 || docs[0].(map[string]any)["through"] != through {
			t.Fatal(docs)
		}
		rows := changes(owner, unseen)
		if n != 31 || len(rows) != n || rows[30].(map[string]any)["number"] != float64(2) {
			t.Fatalf("attention counted %d edits, found %d in the owner's list", n, len(rows))
		}
		must(t, owner.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "knowledgeEdits", "through": through}), 204)
		if len(changes(owner, unseen)) != 0 {
			t.Fatal("seen edits still listed as new")
		}
	})
}

// What waits on a person lasts until it is dealt with; what is new to them
// lasts until they look, on whichever client, and every client then agrees.
func TestAttentionWaitsUntilDealtWithAndIsFreshUntilSeen(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		teamID, admin, a, b, aID, bID := knowledgeTeam(t, e)
		pb := e.pluginFor(b)
		of := func(who *browser) map[string]any { return attentionOf(t, who.get("/api/attention"), teamID) }

		// An application waits on the admin alone, until it is decided.
		applicant, _ := e.person("c@x.io")
		_, token := invite(t, admin, teamID)
		applied := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		if got := count(of(admin), "joinRequests"); got != 1 {
			t.Fatalf("the admin's applications %d", got)
		}
		if got := count(of(a), "joinRequests"); got != 0 {
			t.Fatalf("a member's applications %d", got)
		}
		must(t, admin.post("/api/teams/"+teamID+"/join-requests/"+applied["requestId"].(string)+"/reject", nil), 204)
		if got := count(of(admin), "joinRequests"); got != 0 {
			t.Fatalf("a decided application still waits: %d", got)
		}

		// A loop waits on its responder until they put it off.
		loopID := must(t, a.post("/api/teams/"+teamID+"/loops", map[string]any{"kind": "ask", "title": "Refunds", "body": "?", "to": []string{bID}}), 201)["id"].(string)
		drafts := "/api/teams/" + teamID + "/loop-drafts"
		must(t, pb.post(drafts, map[string]any{"loopId": loopID, "body": "A possible reply"}), 201)
		must(t, pb.post(drafts, map[string]any{"kind": "ask", "title": "Draft", "body": "?", "to": []string{aID}}), 201)
		if got := count(of(b), "loops"); got != 1 {
			t.Fatalf("b's loops %d", got)
		}
		must(t, b.post("/api/teams/"+teamID+"/loops/"+loopID+"/snooze", map[string]any{"until": time.Now().Add(time.Hour).UTC().Format(time.RFC3339)}), 200)
		if got := count(of(b), "loops"); got != 0 {
			t.Fatalf("a snoozed loop still waits: %d", got)
		}

		// A mention is new to b until b looks, and looking on the plugin clears the browser too.
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "team", "readers": []string{}, "editors": []string{aID}}), 200)
		docID := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Deploys", "text": "Ask @[b](" + bID + ")."}), 201)["id"].(string)
		n, through := fresh(of(b), "knowledgeMentions")
		if n != 1 || through == nil {
			t.Fatalf("b's new knowledge %d through %v", n, through)
		}
		must(t, pb.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "knowledgeMentions", "through": through}), 204)
		if got := of(b)["fresh"].(map[string]any)["knowledgeMentions"].(map[string]any); got["count"].(float64) != 0 || got["seen"] != through {
			t.Fatalf("a mention seen on the plugin is still new on the browser: %v", got)
		}
		// A mark never moves back.
		must(t, b.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "knowledgeMentions", "through": "2020-01-01T00:00:00.000Z"}), 204)
		if n, _ := fresh(of(b), "knowledgeMentions"); n != 0 {
			t.Fatalf("an older mark brought the mention back: %d", n)
		}

		// An editor's agent writing straight into the admin's space is new to its owner.
		must(t, e.pluginFor(a).post(base+"/documents/"+docID+"/proposals", map[string]any{"baseVersion": 1, "text": "Ask @[b](" + bID + ") first."}), 201)
		if n, _ := fresh(of(admin), "knowledgeEdits"); n != 1 {
			t.Fatalf("the owner's told changes %d", n)
		}
		// Keeping a mention across edits does not notify its reader again.
		if n, _ := fresh(of(b), "knowledgeMentions"); n != 0 {
			t.Fatalf("b after the mentioning document changed %d", n)
		}

		// b's agent proposes; the space's editors may decide it, until one does, and its author waits on nothing.
		proposal := must(t, pb.post(base+"/documents/"+docID+"/proposals", map[string]any{"baseVersion": 2, "text": "b's"}), 201)["id"].(string)
		_, edits := fresh(of(admin), "knowledgeEdits")
		must(t, admin.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "knowledgeMentions", "through": edits}), 204)
		if n, _ := fresh(of(admin), "knowledgeEdits"); n != 1 {
			t.Fatal("looking at mentions cleared a direct edit")
		}
		must(t, admin.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "knowledgeEdits", "through": edits}), 204)
		if got := []int{count(of(admin), "proposals"), count(of(a), "proposals"), count(of(b), "proposals")}; got[0] != 1 || got[1] != 1 || got[2] != 0 {
			t.Fatalf("proposals to decide (admin, a, b) %v", got)
		}
		must(t, a.post(base+"/proposals/"+proposal+"/accept", nil), 200)
		if got := count(of(admin), "proposals"); got != 0 {
			t.Fatalf("a decided proposal still waits: %d", got)
		}

		// An artifact shared with b is new until b looks, not again on publication.
		artifacts := "/api/teams/" + teamID + "/artifacts"
		pa := e.pluginFor(a)
		id := must(t, publish(t, pa, artifacts, map[string]any{"title": "Plan", "kind": "html"}, map[string]string{"index.html": "<h1>v1</h1>"}), 201)["id"].(string)
		if n, _ := fresh(of(b), "artifactShares"); n != 0 {
			t.Fatalf("a private artifact is new to b: %d", n)
		}
		must(t, a.send("PUT", artifacts+"/"+id+"/sharing", map[string]any{"mode": "members", "members": []string{bID}}), 204)
		n, through = fresh(of(b), "artifactShares")
		if n != 1 {
			t.Fatalf("b's shared artifacts %d", n)
		}
		must(t, b.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "artifactShares", "through": through}), 204)
		if n, _ := fresh(of(b), "artifactShares"); n != 0 {
			t.Fatalf("a seen artifact is still new: %d", n)
		}
		time.Sleep(2 * time.Millisecond)
		must(t, publish(t, pa, artifacts+"/"+id+"/versions", map[string]any{"kind": "html", "baseVersion": 1}, map[string]string{"index.html": "<h1>v2</h1>"}), 201)
		if n, _ := fresh(of(b), "artifactShares"); n != 0 {
			t.Fatalf("a new version repeated the share: %d", n)
		}

		// Marks are a member's of their own teams, in the areas there are.
		refused(t, "an unknown area", b.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "loops", "through": through}), 400, "invalid_request")
		refused(t, "a team not theirs", applicant.post("/api/teams/"+teamID+"/seen", map[string]any{"area": "artifactShares", "through": through}), 404, "team_not_found")
	})
}
