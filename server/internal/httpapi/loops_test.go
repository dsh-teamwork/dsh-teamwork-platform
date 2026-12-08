package httpapi_test

import (
	"net/http"
	"sync"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// loopTeam is a team of an admin and three members who joined it.
func loopTeam(t *testing.T, e *env) (teamID string, admin, a, b, c *browser, aID, bID, cID string) {
	t.Helper()
	admin = e.admin("admin@x.io")
	teamID = newTeam(t, admin, "Loops")
	a, aID = e.person("a@x.io")
	b, bID = e.person("b@x.io")
	c, cID = e.person("c@x.io")
	for _, person := range []*browser{a, b, c} {
		_, token := invite(t, admin, teamID)
		must(t, person.post("/api/invites/redeem", map[string]string{"token": token}), 200)
	}
	return
}

func loopIDs(t *testing.T, r response) []string {
	t.Helper()
	out := []string{}
	for _, l := range must(t, r, 200)["loops"].([]any) {
		out = append(out, l.(map[string]any)["id"].(string))
	}
	return out
}

func events(l map[string]any) []string {
	out := []string{}
	for _, e := range l["events"].([]any) {
		out = append(out, e.(map[string]any)["type"].(string))
	}
	return out
}

func TestALoopIsAnsweredByItsResponderAndClosedByItsOwner(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, c, _, bID, cID := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"

		refused(t, "no responder", a.post(base, map[string]any{"kind": "ask", "title": "Refunds", "body": "?"}), 400, "invalid_request")
		refused(t, "a stranger", a.post(base, map[string]any{"kind": "ask", "title": "Refunds", "body": "?", "to": []string{"nobody"}}), 400, "invalid_request")
		opened := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Refund window for annual plans", "body": "Is it 30 days?", "to": []string{bID}}), 201)
		id := opened["id"].(string)
		if opened["state"] != "pending" || opened["role"] != "owner" || opened["progress"].(map[string]any)["total"].(float64) != 1 {
			t.Fatalf("opened %v", opened)
		}

		// Its participants and the admin see it; c, who is in neither, does not.
		must(t, b.get(base+"/"+id), 200)
		must(t, admin.get(base+"/"+id), 200)
		refused(t, "c reads", c.get(base+"/"+id), 404, "loop_not_found")
		if got := loopIDs(t, b.get(base+"?box=waiting")); len(got) != 1 || got[0] != id {
			t.Fatalf("b waits on %v", got)
		}
		if got := loopIDs(t, a.get(base+"?box=waiting")); len(got) != 0 {
			t.Fatalf("a waits on %v before a reply", got)
		}
		if got := loopIDs(t, a.get(base+"?box=mine")); len(got) != 1 {
			t.Fatalf("a's own %v", got)
		}
		refused(t, "a member lists all", a.get(base+"?box=all"), 403, "admin_required")
		if got := loopIDs(t, admin.get(base+"?box=all")); len(got) != 1 {
			t.Fatalf("the admin's all %v", got)
		}

		// Only the responder claims and replies; only the owner completes.
		refused(t, "the owner replies", a.post(base+"/"+id+"/reply", map[string]any{"body": "x"}), 403, "loop_not_participant")
		refused(t, "the admin claims", admin.post(base+"/"+id+"/claim", nil), 403, "loop_not_participant")
		refused(t, "the responder completes", b.post(base+"/"+id+"/complete", nil), 403, "loop_not_participant")
		refused(t, "an empty reply", b.post(base+"/"+id+"/reply", map[string]any{"body": " "}), 400, "invalid_request")
		if got := must(t, b.post(base+"/"+id+"/claim", nil), 200); got["state"] != "in_progress" || got["myState"] != "in_progress" {
			t.Fatalf("claimed %v", got)
		}
		replied := must(t, b.post(base+"/"+id+"/reply", map[string]any{"body": "Thirty days, prorated after."}), 200)
		if replied["state"] != "awaiting" || replied["progress"].(map[string]any)["replied"].(float64) != 1 {
			t.Fatalf("replied %v", replied)
		}
		if got := loopIDs(t, a.get(base+"?box=waiting")); len(got) != 1 {
			t.Fatalf("a waits on %v after the reply", got)
		}

		// A follow-up sends it back; the next reply, then completion, closes it.
		refused(t, "a follow-up with nothing", a.post(base+"/"+id+"/follow-up", map[string]any{}), 400, "invalid_request")
		if got := must(t, a.post(base+"/"+id+"/follow-up", map[string]any{"body": "And for monthly?"}), 200); got["state"] != "pending" {
			t.Fatalf("followed up %v", got)
		}
		refused(t, "a second follow-up before a reply", a.post(base+"/"+id+"/follow-up", map[string]any{"body": "again"}), 409, "loop_state_changed")
		must(t, b.post(base+"/"+id+"/reply", map[string]any{"body": "Seven days."}), 200)
		done := must(t, a.post(base+"/"+id+"/complete", nil), 200)
		if done["state"] != "done" || done["closedAt"] == nil {
			t.Fatalf("completed %v", done)
		}
		want := []string{"opened", "claimed", "replied", "followed_up", "replied", "completed"}
		if got := events(done); len(got) != len(want) {
			t.Fatalf("events %v", got)
		} else {
			for i := range want {
				if got[i] != want[i] {
					t.Fatalf("events %v", got)
				}
			}
		}
		refused(t, "a reply once done", b.post(base+"/"+id+"/reply", map[string]any{"body": "x"}), 409, "loop_state_changed")
		for who, p := range map[string]*browser{"a": a, "b": b} {
			if got := loopIDs(t, p.get(base+"?box=done")); len(got) != 1 {
				t.Fatalf("%s's done %v", who, got)
			}
			if got := loopIDs(t, p.get(base+"?box=waiting")); len(got) != 0 {
				t.Fatalf("%s still waits on %v", who, got)
			}
		}

		// A member who leaves reads nothing of it.
		must(t, b.send("DELETE", "/api/teams/"+teamID+"/membership", nil), 204)
		refused(t, "b left and reads", b.get(base+"/"+id), 404, "team_not_found")
		_ = cID
	})
}

func TestAForwardOrADeclineLeavesTheRightPeopleAsked(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, a, b, c, aID, bID, cID := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"

		// b hands it to c and watches; c is asked now.
		id := must(t, a.post(base, map[string]any{"kind": "do", "title": "Rotate the key", "body": "Please.", "to": []string{bID}}), 201)["id"].(string)
		refused(t, "forward to its owner", b.post(base+"/"+id+"/forward", map[string]any{"to": aID}), 400, "invalid_request")
		fwd := must(t, b.post(base+"/"+id+"/forward", map[string]any{"to": cID, "body": "c owns keys"}), 200)
		roles := map[string]string{}
		for _, p := range fwd["participants"].([]any) {
			p := p.(map[string]any)
			roles[p["person"].(map[string]any)["id"].(string)] = p["role"].(string)
		}
		if roles[bID] != "watcher" || roles[cID] != "responder" || fwd["state"] != "pending" || fwd["myState"] != "pending" {
			t.Fatalf("forwarded %v", fwd)
		}
		refused(t, "forward to one it asks", c.post(base+"/"+id+"/forward", map[string]any{"to": cID}), 400, "invalid_request")
		refused(t, "the watcher replies", b.post(base+"/"+id+"/reply", map[string]any{"body": "x"}), 403, "loop_not_participant")
		if got := loopIDs(t, c.get(base+"?box=waiting")); len(got) != 1 {
			t.Fatalf("c waits on %v", got)
		}

		// One of two responders declines: the other is still asked. The second
		// declines: the loop is declined and closed.
		two := must(t, a.post(base, map[string]any{"kind": "review", "title": "Check the release notes", "body": "Today.", "to": []string{bID, cID}}), 201)["id"].(string)
		refused(t, "a decline with no reason", b.post(base+"/"+two+"/decline", map[string]any{}), 400, "invalid_request")
		if got := must(t, b.post(base+"/"+two+"/decline", map[string]any{"body": "On leave"}), 200); got["state"] != "pending" {
			t.Fatalf("after one decline %v", got)
		}
		if got := must(t, c.post(base+"/"+two+"/decline", map[string]any{"body": "Not mine"}), 200); got["state"] != "declined" || got["closedAt"] == nil {
			t.Fatalf("after both %v", got)
		}
	})
}

func TestALoopToEveryoneAsksEachMemberUntilTheyAnswer(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, c, _, _, cID := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"

		refused(t, "everyone and names", a.post(base, map[string]any{"kind": "ask", "title": "Q", "body": "?", "everyone": true, "to": []string{cID}}), 400, "invalid_request")
		l := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Who knows the billing cron?", "body": "?", "everyone": true}), 201)
		id := l["id"].(string)
		if l["audience"] != "everyone" || l["progress"].(map[string]any)["total"].(float64) != 3 {
			t.Fatalf("opened %v", l)
		}
		for who, p := range map[string]*browser{"admin": admin, "b": b, "c": c} {
			if got := loopIDs(t, p.get(base+"?box=waiting")); len(got) != 1 {
				t.Fatalf("%s waits on %v", who, got)
			}
		}
		refused(t, "forwarding a loop to everyone", b.post(base+"/"+id+"/forward", map[string]any{"to": cID}), 400, "invalid_request")

		// b replies, c declines: each leaves their own list; the loop waits for
		// its owner, who decides when it is done.
		must(t, b.post(base+"/"+id+"/reply", map[string]any{"body": "Me."}), 200)
		got := must(t, c.post(base+"/"+id+"/decline", map[string]any{"body": "No idea"}), 200)
		if got["state"] != "awaiting" || got["progress"].(map[string]any)["replied"].(float64) != 1 {
			t.Fatalf("after b and c %v", got)
		}
		for who, p := range map[string]*browser{"b": b, "c": c} {
			if got := loopIDs(t, p.get(base+"?box=waiting")); len(got) != 0 {
				t.Fatalf("%s still waits on %v", who, got)
			}
		}
		if got := loopIDs(t, admin.get(base+"?box=waiting")); len(got) != 1 {
			t.Fatalf("the admin, yet to answer, waits on %v", got)
		}
		if got := loopIDs(t, a.get(base+"?box=waiting")); len(got) != 1 {
			t.Fatalf("its owner waits on %v", got)
		}

		// A follow-up asks again whoever replied, not whoever declined.
		must(t, a.post(base+"/"+id+"/follow-up", map[string]any{"body": "Since when?"}), 200)
		if got := loopIDs(t, b.get(base+"?box=waiting")); len(got) != 1 {
			t.Fatalf("b after the follow-up %v", got)
		}
		if got := loopIDs(t, c.get(base+"?box=waiting")); len(got) != 0 {
			t.Fatalf("c after the follow-up %v", got)
		}
		must(t, a.post(base+"/"+id+"/complete", map[string]any{"body": "Thanks"}), 200)
	})
}

func TestAnAgentOnlyOpensAndReplies(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, a, b, _, _, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		agentA := e.pluginFor(a).as(map[string]string{"Teamwork-Session": "s-1", "Teamwork-Computer": "MacBook"})
		agentB := e.pluginFor(b).as(map[string]string{"Teamwork-Session": "s-2"})
		personB := e.pluginFor(b).as(map[string]string{"Teamwork-Actor": "person"})

		l := must(t, agentA.post(base, map[string]any{"kind": "ask", "title": "Q", "body": "Drafted by a's agent", "to": []string{bID}}), 201)
		id := l["id"].(string)
		opened := l["events"].([]any)[0].(map[string]any)
		if opened["actor"] != "agent" || opened["client"] != "plugin" || opened["computer"] != "MacBook" || opened["sessionId"] != "s-1" {
			t.Fatalf("the opening %v", opened)
		}
		for _, action := range []string{"claim", "forward", "decline"} {
			refused(t, "an agent "+action+"s", agentB.post(base+"/"+id+"/"+action, map[string]any{"body": "x", "to": bID}), 403, "loop_needs_person")
		}
		must(t, personB.post(base+"/"+id+"/claim", nil), 200)
		replied := must(t, agentB.post(base+"/"+id+"/reply", map[string]any{"body": "Drafted by b's agent"}), 200)
		if last := replied["events"].([]any)[2].(map[string]any); last["actor"] != "agent" || last["type"] != "replied" {
			t.Fatalf("the reply %v", last)
		}
		for _, action := range []string{"follow-up", "complete"} {
			refused(t, "an agent "+action+"s", agentA.post(base+"/"+id+"/"+action, map[string]any{"body": "x"}), 403, "loop_needs_person")
		}
		must(t, a.post(base+"/"+id+"/complete", nil), 200)
	})
}

func TestTwoStepsAtOnceOnlyOneWins(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, a, b, _, _, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		id := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Q", "body": "?", "to": []string{bID}}), 201)["id"].(string)
		must(t, b.post(base+"/"+id+"/reply", map[string]any{"body": "A"}), 200)

		// Two follow-ups sent at once, from two tabs: both need a reply to
		// follow, and only one finds it.
		var wg sync.WaitGroup
		results := make([]response, 2)
		wg.Add(2)
		for i := range results {
			go func() {
				defer wg.Done()
				results[i] = a.post(base+"/"+id+"/follow-up", map[string]any{"body": "More?"})
			}()
		}
		wg.Wait()
		ok := 0
		for _, r := range results {
			switch {
			case r.status == http.StatusOK:
				ok++
			case r.status == http.StatusConflict && r.code() == "loop_state_changed":
			default:
				t.Fatalf("unexpected %d %s", r.status, r.body)
			}
		}
		if ok != 1 {
			t.Fatalf("%d steps won", ok)
		}
	})
}

func TestALoopWarnsOfLinksItsPeopleCannotRead(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, _, aID, bID, _ := loopTeam(t, e)
		kb := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(kb+"/spaces", map[string]string{"name": "Finance"}), 201)["id"].(string)
		doc := must(t, admin.post(kb+"/documents", map[string]any{"spaceId": space, "title": "Prices", "text": "x"}), 201)["id"].(string)
		must(t, admin.send("PUT", kb+"/spaces/"+space+"/access", map[string]any{"reading": "members", "readers": []string{aID}, "editors": []string{}}), 200)

		base := "/api/teams/" + teamID + "/loops"
		refused(t, "a bad link", a.post(base, map[string]any{"kind": "review", "title": "Q", "body": "?", "to": []string{bID}, "refs": []string{"page:1"}}), 400, "invalid_request")
		refused(t, "a subject a cannot read", b.post(base, map[string]any{"kind": "review", "title": "Q", "body": "?", "to": []string{aID}, "subject": map[string]string{"type": "document", "id": doc}}), 400, "invalid_request")
		l := must(t, a.post(base, map[string]any{"kind": "review", "title": "Check prices", "body": "See it", "to": []string{bID}, "subject": map[string]string{"type": "document", "id": doc}}), 201)
		un := l["unreadable"].([]any)
		if len(un) != 1 || un[0].(map[string]any)["ref"] != "document:"+doc {
			t.Fatalf("unreadable %v", un)
		}
		if people := un[0].(map[string]any)["people"].([]any); len(people) != 1 || people[0].(map[string]any)["id"] != bID {
			t.Fatalf("who cannot read %v", people)
		}
		// b still cannot read the document: a loop grants nothing.
		refused(t, "b reads through the loop", b.get(kb+"/documents/"+doc), 404, "knowledge_not_found")
	})
}
