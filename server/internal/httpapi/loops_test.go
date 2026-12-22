package httpapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/loops"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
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
		admitByInvite(t, admin, person, token)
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

func TestLoopTitleSearchPaginatesOnlyPersonalResults(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, c, _, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		for _, title := range []string{"March report", "April Report", "September"} {
			must(t, a.post(base, map[string]any{"kind": "ask", "title": title, "body": "report", "to": []string{bID}}), 201)
		}
		search := base + "?box=involved&q=REPORT"
		ids := loopIDs(t, b.get(search))
		if len(ids) != 2 {
			t.Fatalf("expected two title matches, got %v", ids)
		}
		if got := loopIDs(t, b.get(search+"&offset=1")); len(got) != 1 || got[0] != ids[1] {
			t.Fatalf("second page %v", got)
		}
		if len(loopIDs(t, a.get(search))) != 2 || len(loopIDs(t, c.get(search))) != 0 || len(loopIDs(t, admin.get(search))) != 0 {
			t.Fatal("search must use personal participation, not admin visibility")
		}
		refused(t, "negative offset", b.get(search+"&offset=-1"), 400, "invalid_request")
	})
}

func TestLoopPageSelectionFollowsVersionAndBothPermissions(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		teamID, admin, a, b, c, aID, bID, _ := loopTeam(t, e)
		team := "/api/teams/" + teamID
		pages, base, drafts := team+"/artifacts", team+"/loops", team+"/loop-drafts"
		pa := e.pluginFor(a)
		id := must(t, publish(t, pa, pages, map[string]any{"title": "Quarter", "kind": "html"}, map[string]string{"index.html": "<p>Q1: A\U0001F680</p>"}), 201)["id"].(string)
		page := pages + "/" + id
		share := func(mode string) { must(t, a.send("PUT", page+"/sharing", map[string]any{"mode": mode}), 204) }
		query := base + "?subject=artifact:" + id
		const quote = "A\U0001F680"
		const anchor = `{"start":4,"end":7}`
		subject := func(version int, pos, text string) map[string]any {
			return map[string]any{"type": "artifact", "id": id, "version": version, "anchor": pos, "quote": text}
		}
		request := func(to string, ref map[string]any) map[string]any {
			return map[string]any{"kind": "review", "body": "Check the estimate.", "title": "Estimate", "to": []string{to}, "subject": ref}
		}
		check := func(row map[string]any, visible bool) {
			t.Helper()
			ref := row["subject"].(map[string]any)
			if ref["id"] != id || ref["type"] != "artifact" || (visible && (ref["quote"] != quote || ref["anchor"] != anchor || ref["version"] != 1.0)) || (!visible && len(ref) != 2) {
				t.Fatalf("selection visible=%t: %v", visible, ref)
			}
		}
		// The range is reconstructed; extra page text in the anchor never escapes.
		ref := subject(1, `{"start":4,"end":7,"suffix":"not selected"}`, quote)
		refused(t, "no page", b.get(query), 404, "loop_not_found")
		refused(t, "no page", b.post(base, request(aID, ref)), 400, "invalid_request")
		for _, bad := range []map[string]any{
			subject(2, anchor, quote), subject(0, anchor, quote), subject(1, "", quote), subject(1, anchor, ""),
			subject(1, anchor, " A "), subject(1, anchor, "AB"), subject(1, `{"start":-1,"end":2}`, quote),
			subject(1, `{"start":0,"end":501}`, strings.Repeat("x", 501)),
		} {
			refused(t, "invalid location", a.post(base, request(bID, bad)), 400, "invalid_request")
		}
		share("team")
		must(t, publish(t, pa, page+"/versions", map[string]any{"kind": "html", "baseVersion": 1}, map[string]string{"index.html": "<p>New</p>"}), 201)
		draft := must(t, b.post(drafts, request(aID, ref)), 201)
		check(draft, true)
		check(must(t, b.get(drafts), 200)["drafts"].([]any)[0].(map[string]any), true)
		draftPath := drafts + "/" + draft["id"].(string)
		pageOnly := map[string]any{"type": "artifact", "id": id}
		check(must(t, b.send("PUT", draftPath, request(aID, pageOnly)), 200), false)
		pageOnly["version"] = 2
		if got := must(t, b.send("PUT", draftPath, request(aID, pageOnly)), 200)["subject"].(map[string]any); len(got) != 3 || got["version"] != 2.0 {
			t.Fatalf("page only: %v", got)
		}
		check(must(t, b.send("PUT", draftPath, request(aID, ref)), 200), true)
		opened := must(t, b.post(draftPath+"/send", nil), 200)
		check(opened, true)
		event := opened["events"].([]any)[0].(map[string]any)
		if refs := event["refs"].([]any); event["body"] != "Check the estimate." || len(refs) != 1 || refs[0] != "artifact:"+id {
			t.Fatal(event)
		}
		path := base + "/" + opened["id"].(string)
		check(must(t, b.post(path+"/complete", nil), 200), true)
		check(must(t, a.get(path), 200), true)
		check(must(t, admin.get(path), 200), false)
		refused(t, "page access is not loop access", c.get(path), 404, "loop_not_found")
		if len(loopIDs(t, admin.get(query))) != 0 || len(loopIDs(t, c.get(query))) != 0 {
			t.Fatal("shared page exposed private loop")
		}
		check(must(t, a.get(query), 200)["loops"].([]any)[0].(map[string]any), true)
		must(t, a.post(base, map[string]any{"kind": "ask", "title": "All", "body": "Check.", "everyone": true, "subject": ref}), 201)
		must(t, a.post(base, map[string]any{"kind": "ask", "title": "Unrelated", "body": "Check.", "everyone": true}), 201)
		if len(loopIDs(t, c.get(query))) != 1 || len(loopIDs(t, b.get(query))) != 2 || len(loopIDs(t, b.get(query+"&offset=1"))) != 1 {
			t.Fatal("filter by participation and page before offset")
		}
		for _, bad := range []string{"", "space:" + id, "document:", "artifact:", "artifact:" + id + "&subject=artifact:" + id} {
			refused(t, "invalid subject filter", a.get(base+"?subject="+bad), 400, "invalid_request")
		}
		draft = must(t, b.post(drafts, request(aID, ref)), 201)
		share("private")
		refused(t, "revoked page", b.get(query), 404, "loop_not_found")
		check(must(t, b.get(path), 200), false)
		check(must(t, b.get(drafts), 200)["drafts"].([]any)[0].(map[string]any), false)
		refused(t, "sending rechecks access", b.post(drafts+"/"+draft["id"].(string)+"/send", nil), 400, "invalid_request")
		for _, row := range must(t, b.get(base+"?box=involved"), 200)["loops"].([]any) {
			if item := row.(map[string]any); item["subject"] != nil {
				check(item, false)
			}
		}
	})
}

func TestLoopDocumentSelectionFollowsVersionAndBothPermissions(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, c, aID, bID, _ := loopTeam(t, e)
		team := "/api/teams/" + teamID
		kb, base, drafts := team+"/knowledge", team+"/loops", team+"/loop-drafts"
		space := must(t, admin.post(kb+"/spaces", map[string]string{"name": "Finance"}), 201)["id"].(string)
		id := must(t, admin.post(kb+"/documents", map[string]any{"spaceId": space, "title": "Policy", "text": "A\U0001F680 A\U0001F680"}), 201)["id"].(string)
		must(t, admin.post(kb+"/documents/"+id+"/versions", map[string]any{"baseVersion": 1, "text": "changed"}), 201)
		query := base + "?subject=document:" + id
		const quote = "A\U0001F680"
		const anchor = `{"start":4,"end":7}`
		ref := map[string]any{"type": "document", "id": id, "version": 2, "anchor": anchor, "quote": quote}
		request := map[string]any{"kind": "review", "body": "Check the clause.", "title": "Check", "to": []string{aID}, "subject": ref}
		refused(t, "wrong passage", b.post(base, request), 400, "invalid_request")
		ref["version"] = 3
		refused(t, "missing version", b.post(base, request), 400, "invalid_request")
		request["subject"] = map[string]any{"type": "document", "id": id, "version": 2}
		whole := must(t, b.post(drafts, request), 201)
		if got := whole["subject"].(map[string]any); len(got) != 3 || got["version"] != 2.0 {
			t.Fatalf("document without a passage: %v", got)
		}
		request["subject"] = ref
		ref["version"] = 1
		check := func(row map[string]any, visible bool) {
			t.Helper()
			got := row["subject"].(map[string]any)
			if got["id"] != id || got["type"] != "document" || (visible && (got["quote"] != quote || got["anchor"] != anchor || got["version"] != 1.0)) || (!visible && len(got) != 2) {
				t.Fatalf("selection visible=%t: %v", visible, got)
			}
		}
		draft := must(t, b.post(drafts, request), 201)
		check(draft, true)
		opened := must(t, b.post(drafts+"/"+draft["id"].(string)+"/send", nil), 200)
		check(opened, true)
		path := base + "/" + opened["id"].(string)
		check(must(t, admin.get(path), 200), false)
		check(must(t, a.get(query), 200)["loops"].([]any)[0].(map[string]any), true)
		if len(loopIDs(t, c.get(query))) != 0 {
			t.Fatal("reading the document exposed a private loop")
		}
		request["to"] = []string{bID}
		draft = must(t, a.post(drafts, request), 201)
		must(t, admin.send("PUT", kb+"/spaces/"+space+"/access", map[string]any{"reading": "members", "readers": []string{bID}, "editors": []string{}}), 200)
		refused(t, "revoked document", a.get(query), 404, "loop_not_found")
		check(must(t, a.get(path), 200), false)
		check(must(t, a.get(drafts), 200)["drafts"].([]any)[0].(map[string]any), false)
		refused(t, "sending rechecks access", a.post(drafts+"/"+draft["id"].(string)+"/send", nil), 400, "invalid_request")
	})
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
		// An admin lists only what a member would (ADR 0106).
		refused(t, "an admin lists the whole team", admin.get(base+"?box=all"), 400, "invalid_request")
		if got := loopIDs(t, admin.get(base+"?box=waiting")); len(got) != 0 {
			t.Fatalf("the admin waits on %v", got)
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

func TestAnAgentDraftsAndItsPersonSends(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, a, b, _, _, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		drafts := "/api/teams/" + teamID + "/loop-drafts"
		agentA := e.pluginFor(a).as(map[string]string{"Teamwork-Session": "s-1", "Teamwork-Computer": "MacBook"})
		agentB := e.pluginFor(b).as(map[string]string{"Teamwork-Session": "s-2"})
		personA := e.pluginFor(a).as(map[string]string{"Teamwork-Actor": "person"})

		// An agent sends nothing itself: it drafts, held to what sending is.
		refused(t, "an agent opens", agentA.post(base, map[string]any{"kind": "ask", "title": "Q", "body": "?", "to": []string{bID}}), 403, "loop_needs_person")
		refused(t, "a draft to nobody", agentA.post(drafts, map[string]any{"kind": "ask", "title": "Q", "body": "?"}), 400, "invalid_request")
		draft := must(t, agentA.post(drafts, map[string]any{"kind": "ask", "title": "Refunds", "body": "Drafted by a's agent", "to": []string{bID}}), 201)
		if draft["actor"] != "agent" || draft["computer"] != "MacBook" || draft["loop"] != nil || len(draft["to"].([]any)) != 1 {
			t.Fatalf("the draft %v", draft)
		}
		draftID := draft["id"].(string)
		if got := must(t, b.get(drafts), 200)["drafts"].([]any); len(got) != 0 {
			t.Fatalf("b sees a's drafts %v", got)
		}
		refused(t, "b sends a's draft", b.post(drafts+"/"+draftID+"/send", nil), 404, "loop_draft_not_found")
		refused(t, "the agent sends its draft", agentA.post(drafts+"/"+draftID+"/send", nil), 403, "loop_needs_person")

		// Its person changes it and sends it: the loop keeps where it was drafted.
		edited := must(t, a.send("PUT", drafts+"/"+draftID, map[string]any{"kind": "ask", "title": "Refund window", "body": "Is it 30 days?", "to": []string{bID}}), 200)
		if edited["title"] != "Refund window" || edited["actor"] != "agent" {
			t.Fatalf("edited %v", edited)
		}
		l := must(t, personA.post(drafts+"/"+draftID+"/send", nil), 200)
		id := l["id"].(string)
		opened := l["events"].([]any)[0].(map[string]any)
		if l["title"] != "Refund window" || opened["actor"] != "agent" || opened["computer"] != "MacBook" || opened["sessionId"] != "s-1" || opened["body"] != "Is it 30 days?" {
			t.Fatalf("sent %v", l)
		}
		refused(t, "the same draft again", a.post(drafts+"/"+draftID+"/send", nil), 404, "loop_draft_not_found")

		// A reply is drafted only by a responder, and sent by them.
		refused(t, "the owner's agent drafts a reply", agentA.post(drafts, map[string]any{"loopId": id, "body": "x"}), 403, "loop_not_participant")
		for _, action := range []string{"claim", "reply", "decline"} {
			refused(t, "an agent "+action+"s", agentB.post(base+"/"+id+"/"+action, map[string]any{"body": "x"}), 403, "loop_needs_person")
		}
		reply := must(t, agentB.post(drafts, map[string]any{"loopId": id, "body": "Drafted by b's agent", "title": "ignored"}), 201)
		if reply["loop"].(map[string]any)["id"] != id || reply["title"] != "" {
			t.Fatalf("the reply draft %v", reply)
		}
		// Sent twice at once, from two tabs: one reply.
		var wg sync.WaitGroup
		results := make([]response, 2)
		wg.Add(2)
		for i := range results {
			go func() {
				defer wg.Done()
				results[i] = b.post(drafts+"/"+reply["id"].(string)+"/send", nil)
			}()
		}
		wg.Wait()
		ok := 0
		for _, r := range results {
			switch {
			case r.status == http.StatusOK:
				ok++
			case r.status == http.StatusNotFound && r.code() == "loop_draft_not_found":
			default:
				t.Fatalf("unexpected %d %s", r.status, r.body)
			}
		}
		if ok != 1 {
			t.Fatalf("%d sends won", ok)
		}
		got := must(t, a.get(base+"/"+id), 200)
		if want := []string{"opened", "replied"}; len(events(got)) != 2 || events(got)[1] != want[1] {
			t.Fatalf("events %v", events(got))
		}
		if last := got["events"].([]any)[1].(map[string]any); last["actor"] != "agent" || last["sessionId"] != "s-2" {
			t.Fatalf("the reply %v", last)
		}

		// A draft is thrown away by its member alone.
		gone := must(t, agentB.post(drafts, map[string]any{"loopId": id, "body": "Second thoughts"}), 201)["id"].(string)
		refused(t, "a deletes b's draft", a.send("DELETE", drafts+"/"+gone, nil), 404, "loop_draft_not_found")
		if r := b.send("DELETE", drafts+"/"+gone, nil); r.status != http.StatusNoContent {
			t.Fatalf("delete %d %s", r.status, r.body)
		}
		for _, action := range []string{"follow-up", "complete"} {
			refused(t, "an agent "+action+"s", agentA.post(base+"/"+id+"/"+action, map[string]any{"body": "x"}), 403, "loop_needs_person")
		}
		must(t, a.post(base+"/"+id+"/complete", nil), 200)
	})
}

func TestAReplyDraftGoesWithWhatItAnswered(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, a, b, c, _, bID, cID := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		drafts := "/api/teams/" + teamID + "/loop-drafts"
		agentA := e.pluginFor(a)
		agentB := e.pluginFor(b)
		agentC := e.pluginFor(c)
		kept := func(who *browser) int {
			t.Helper()
			return len(must(t, who.get(drafts), 200)["drafts"].([]any))
		}
		open := func(to ...string) string {
			t.Helper()
			return must(t, a.post(base, map[string]any{"kind": "ask", "title": "Q", "body": "?", "to": to}), 201)["id"].(string)
		}
		draft := func(agent *plugin, id string) {
			t.Helper()
			must(t, agent.post(drafts, map[string]any{"loopId": id, "body": "drafted"}), 201)
		}

		// Declining, forwarding or replying by hand takes the caller's own
		// reply drafts with it, and nobody else's.
		declined := open(bID, cID)
		draft(agentB, declined)
		draft(agentC, declined)
		must(t, b.post(base+"/"+declined+"/decline", map[string]any{"body": "Not mine"}), 200)
		if kept(b) != 0 || kept(c) != 1 {
			t.Fatalf("after b declined: b keeps %d, c keeps %d", kept(b), kept(c))
		}
		forwarded := open(bID)
		draft(agentB, forwarded)
		must(t, b.post(base+"/"+forwarded+"/forward", map[string]any{"to": cID}), 200)
		replied := open(bID)
		draft(agentB, replied)
		draft(agentB, replied)
		must(t, b.post(base+"/"+replied+"/reply", map[string]any{"body": "Typed by hand"}), 200)
		if kept(b) != 0 {
			t.Fatalf("b keeps %d drafts", kept(b))
		}

		// Closing a loop, by its owner or by its last responder declining,
		// takes every reply draft to it; a loop being drafted is not one.
		draft(agentC, forwarded)
		must(t, agentA.post(drafts, map[string]any{"kind": "ask", "title": "New", "body": "?", "to": []string{bID}}), 201)
		must(t, a.post(base+"/"+forwarded+"/complete", nil), 200)
		must(t, c.post(base+"/"+declined+"/decline", map[string]any{"body": "Nor mine"}), 200)
		if kept(c) != 0 || kept(a) != 1 {
			t.Fatalf("after closing: c keeps %d, a keeps %d", kept(c), kept(a))
		}
	})
}

func TestWhatIsDueComesFirstAndASnoozeWaits(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, a, b, _, _, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		at := func(d time.Duration) string { return time.Now().Add(d).UTC().Format(time.RFC3339) }

		refused(t, "due in the past", a.post(base, map[string]any{"kind": "ask", "title": "Q", "body": "?", "to": []string{bID}, "dueAt": at(-time.Hour)}), 400, "invalid_request")
		later := must(t, a.post(base, map[string]any{"kind": "do", "title": "Later", "body": "?", "to": []string{bID}, "dueAt": at(72 * time.Hour)}), 201)["id"].(string)
		soon := must(t, a.post(base, map[string]any{"kind": "do", "title": "Soon", "body": "?", "to": []string{bID}, "dueAt": at(2 * time.Hour)}), 201)["id"].(string)
		plain := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Plain", "body": "?", "to": []string{bID}}), 201)["id"].(string)
		order := func(want ...string) {
			t.Helper()
			got := loopIDs(t, b.get(base+"?box=waiting"))
			if len(got) != len(want) {
				t.Fatalf("waiting %v, want %v", got, want)
			}
			for i := range want {
				if got[i] != want[i] {
					t.Fatalf("waiting %v, want %v", got, want)
				}
			}
		}
		order(soon, later, plain)

		// b puts the soonest off: it goes last, for b alone, until something
		// happens in it.
		refused(t, "a snooze too far", b.post(base+"/"+soon+"/snooze", map[string]any{"until": at(60 * 24 * time.Hour)}), 400, "invalid_request")
		if got := must(t, b.post(base+"/"+soon+"/snooze", map[string]any{"until": at(24 * time.Hour)}), 200); got["snoozedUntil"] == nil || len(events(got)) != 1 {
			t.Fatalf("snoozed %v", got)
		}
		order(later, plain, soon)
		if got := must(t, a.get(base+"/"+soon), 200); got["snoozedUntil"] != nil {
			t.Fatalf("a sees b's snooze %v", got)
		}
		must(t, b.post(base+"/"+soon+"/claim", nil), 200)
		order(later, plain, soon)
		must(t, b.post(base+"/"+soon+"/reply", map[string]any{"body": "Done."}), 200)
		must(t, a.post(base+"/"+soon+"/follow-up", map[string]any{"body": "And the rest?"}), 200)
		order(soon, later, plain)

		// A snooze ends by hand, too.
		must(t, b.post(base+"/"+plain+"/snooze", map[string]any{"until": at(time.Hour)}), 200)
		order(soon, later, plain)
		if got := must(t, b.post(base+"/"+plain+"/snooze", map[string]any{"until": nil}), 200); got["snoozedUntil"] != nil {
			t.Fatalf("woken %v", got)
		}
	})
}

// fakeModel answers the platform model's questions by what they ask for.
type fakeModel struct {
	mu    sync.Mutex
	asked []string
	reply func(system, user string) string
}

func (f *fakeModel) Complete(_ context.Context, system, user string, _ bool) (string, error) {
	f.mu.Lock()
	f.asked = append(f.asked, user)
	f.mu.Unlock()
	return f.reply(system, user), nil
}

func TestThePlatformModelReadsWithoutAutomaticSummaries(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		shanghai, _ := time.LoadLocation("Asia/Shanghai")
		day := time.Now().In(shanghai).AddDate(0, 0, 30)
		due := time.Date(day.Year(), day.Month(), day.Day(), 18, 0, 0, 0, shanghai)
		model := &fakeModel{reply: func(system, user string) string {
			switch {
			case strings.Contains(system, "summarise"):
				return "Bo says thirty days."
			}
			return "```json\n" + `{"kind":"review","title":"Check the refund page","body":"Please check it.","to":["@Bo","nobody"],"everyone":true,"due":"` + due.Format("2006-01-02T15:04") + `"}` + "\n```"
		}}
		e := start(t, d, options{assist: model})
		teamID, _, a, b, _, _, bID, _ := loopTeam(t, e)
		e.db.Client.User.UpdateOneID(bID).SetHandle("bo").SetName("Bo").ExecX(context.Background())
		base := "/api/teams/" + teamID + "/loops"

		if got := must(t, a.get(base+"?box=mine"), 200); got["assist"] != true {
			t.Fatalf("assist %v", got)
		}
		// A sentence is read into fields to check; nothing is sent.
		read := must(t, a.post(base+"/read", map[string]any{"text": "Bo, check the refund page in a month", "timeZone": "Asia/Shanghai"}), 200)
		if read["kind"] != "review" || read["title"] != "Check the refund page" || read["everyone"] != false ||
			len(read["to"].([]any)) != 1 || read["to"].([]any)[0] != bID || read["dueAt"] != due.UTC().Format(time.RFC3339) {
			t.Fatalf("read %v", read)
		}
		if got := loopIDs(t, a.get(base+"?box=mine")); len(got) != 0 {
			t.Fatalf("reading opened %v", got)
		}

		// Opening a loop never asks the platform model for a brief.
		l := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Refunds", "body": "Is it 30 days?", "to": []string{bID}}), 201)
		id := l["id"].(string)
		got := must(t, b.get(base+"/"+id), 200)
		model.mu.Lock()
		asked := len(model.asked)
		model.mu.Unlock()
		if got["brief"] != nil || asked != 1 {
			t.Fatalf("opening produced a brief or made another model call: calls=%d, brief=%v", asked, got["brief"])
		}
		must(t, b.post(base+"/"+id+"/reply", map[string]any{"body": "Thirty days."}), 200)
		got = must(t, a.get(base+"/"+id), 200)
		model.mu.Lock()
		asked = len(model.asked)
		model.mu.Unlock()
		if got["digest"] != nil || asked != 1 || len(events(got)) != 2 {
			t.Fatalf("reply did not preserve its original event or made an automatic model call: calls=%d, loop=%v", asked, got)
		}

		// Without a model, a sentence is not read.
		off := start(t, d, options{})
		z, _ := off.person("z@x.io")
		refused(t, "reading with no model", z.post("/api/teams/"+teamID+"/loops/read", map[string]any{"text": "x"}), 503, "assist_off")
		if got := must(t, a.get(base+"?box=mine"), 200); got["assist"] != true {
			t.Fatalf("assist %v", got)
		}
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

// Advice reads only the visible record, validates quotes and never takes a step.
func TestLoopGuidanceIsPrivateGroundedAdviceNotAnAction(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		var during func()
		var bad string
		model := &fakeModel{reply: func(system, user string) string {
			if !strings.Contains(system, "evidence-backed guidance") {
				return "A summary."
			}
			if during != nil {
				during()
			}
			var record struct {
				Owner  bool `json:"owner"`
				Events []struct {
					ID   string `json:"id"`
					Body string `json:"body"`
				} `json:"events"`
			}
			if err := json.Unmarshal([]byte(user), &record); err != nil {
				t.Fatal(err)
			}
			if strings.Contains(user, "PRIVATE DRAFT") {
				t.Fatal("the model read an unsent draft")
			}
			quote, id := "Is it 30 days? And monthly?", record.Events[0].ID
			switch bad {
			case "quote":
				quote = "Invented quote"
			case "id":
				id = "another-loop"
			case "json":
				return "not JSON"
			}
			ev := []map[string]string{{"eventId": id, "quote": quote}}
			result := map[string]any{"action": map[string]any{"text": "Check the refund window.", "evidence": ev}, "gaps": []any{}, "followUp": "", "conclusion": nil}
			if record.Owner {
				result["gaps"] = []any{map[string]any{"text": "The monthly window still needs an answer.", "evidence": ev}}
				result["followUp"] = "And monthly?"
				result["conclusion"] = map[string]any{"text": "Annual: thirty days. Monthly remains unconfirmed.", "evidence": ev}
			}
			raw, _ := json.Marshal(result)
			return string(raw)
		}}
		e := start(t, d, options{assist: model})
		teamID, admin, a, b, c, aID, bID, cID := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		opened := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Refunds", "body": "Is it 30 days? And monthly?", "to": []string{bID}}), 201)
		id := opened["id"].(string)
		path := base + "/" + id
		must(t, b.post("/api/teams/"+teamID+"/loop-drafts", map[string]any{"loopId": id, "body": "PRIVATE DRAFT"}), 201)
		refused(t, "nonparticipant guidance", c.post(path+"/guidance", nil), 404, "loop_not_found")
		refused(t, "admin is not a responder", admin.post(path+"/guidance", nil), 403, "loop_not_participant")
		got := must(t, b.post(path+"/guidance", nil), 200)
		eventID := opened["events"].([]any)[0].(map[string]any)["id"]
		if got["basedOn"] != eventID || got["action"] == nil || len(got["gaps"].([]any)) != 0 || got["followUp"] != "" || got["conclusion"] != nil {
			t.Fatalf("responder advice %v", got)
		}
		current := must(t, a.get(path), 200)
		if current["updatedAt"] != opened["updatedAt"] || len(events(current)) != 1 {
			t.Fatalf("advice took a step %v", current)
		}
		for _, v := range []string{"quote", "id", "json"} {
			bad = v
			refused(t, "invalid model "+v, b.post(path+"/guidance", nil), 502, "assist_failed")
		}
		bad = ""
		must(t, b.post(path+"/reply", map[string]any{"body": "Annual is thirty days."}), 200)
		got = must(t, a.post(path+"/guidance", nil), 200)
		if len(got["gaps"].([]any)) != 1 || got["followUp"] != "And monthly?" || got["conclusion"] == nil {
			t.Fatalf("owner advice %v", got)
		}
		during = func() { must(t, a.post(path+"/follow-up", map[string]any{"body": "What about monthly?"}), 200) }
		refused(t, "stale advice", a.post(path+"/guidance", nil), 409, "loop_state_changed")
		during = nil
		during = func() { must(t, b.send("DELETE", "/api/teams/"+teamID+"/membership", nil), 204) }
		refused(t, "membership revoked during model call", b.post(path+"/guidance", nil), 404, "team_not_found")
		during = nil
		// No model still leaves the ordinary loop readable and actionable.
		e.loops.Assist = nil
		refused(t, "no model guidance", a.post(path+"/guidance", nil), 503, "assist_off")
		e.loops.Assist = model
		// Do not silently drop the tail of a long history for a closing check.
		long := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Long record", "body": strings.Repeat("x", 12500), "to": []string{cID}}), 201)
		model.mu.Lock()
		before := len(model.asked)
		model.mu.Unlock()
		refused(t, "complete history exceeds model budget", a.post(base+"/"+long["id"].(string)+"/guidance", nil), 502, "assist_failed")
		model.mu.Lock()
		after := len(model.asked)
		model.mu.Unlock()
		if before != after {
			t.Fatal("the model was shown a truncated record")
		}
		e.db.Client.RateWindow.Create().SetKey("assist:" + aID).SetCount(200).SetWindowStart(time.Now().UTC()).OnConflictColumns("key").UpdateNewValues().ExecX(context.Background())
		refused(t, "daily model allowance", a.post(path+"/guidance", nil), 429, "assist_rate_limited")
		must(t, a.post(path+"/complete", nil), 200)
		refused(t, "closed loop advice", a.post(path+"/guidance", nil), 409, "loop_state_changed")
	})
}

func TestLoopTabCountsFollowVisibilityAndIgnoreTheListLimit(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, c, aID, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		check := func(who *browser, box string, want map[string]int) {
			t.Helper()
			got := must(t, who.get(base+"?box="+box), 200)["counts"].(map[string]any)
			if len(got) != len(want) {
				t.Fatalf("counts %v, want %v", got, want)
			}
			for key, n := range want {
				if got[key] != float64(n) {
					t.Fatalf("counts %v, want %v", got, want)
				}
			}
		}
		check(b, "waiting", map[string]int{"waiting": 0, "mine": 0, "done": 0})
		opened := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Refunds", "body": "Is it thirty days?", "to": []string{bID}}), 201)
		id := opened["id"].(string)
		// A private loop outside b's participation never appears in b's totals.
		member := must(t, admin.get("/api/teams/"+teamID), 200)["members"].([]any)
		var adminID string
		for _, v := range member {
			m := v.(map[string]any)
			if m["role"] == "admin" {
				adminID = m["userId"].(string)
			}
		}
		must(t, c.post(base, map[string]any{"kind": "ask", "title": "Private", "body": "Only for admin", "to": []string{adminID}}), 201)
		until := time.Now().Add(time.Hour).UTC().Format(time.RFC3339)
		must(t, b.post(base+"/"+id+"/snooze", map[string]any{"until": until}), 200)
		check(b, "done", map[string]int{"waiting": 1, "mine": 0, "done": 0})
		must(t, b.post(base+"/"+id+"/reply", map[string]any{"body": "Thirty days."}), 200)
		must(t, a.post("/api/teams/"+teamID+"/loop-drafts", map[string]any{"kind": "ask", "title": "Another question", "body": "What about monthly?", "to": []string{bID}}), 201)
		check(a, "mine", map[string]int{"waiting": 2, "mine": 1, "done": 0})
		check(b, "mine", map[string]int{"waiting": 0, "mine": 0, "done": 0})
		must(t, a.post(base+"/"+id+"/complete", nil), 200)
		check(a, "done", map[string]int{"waiting": 1, "mine": 0, "done": 1})
		check(b, "done", map[string]int{"waiting": 0, "mine": 0, "done": 1})
		check(admin, "waiting", map[string]int{"waiting": 1, "mine": 0, "done": 0})
		// Seed more than a page without going through the opening rate limit.
		for range 101 {
			e.db.Client.Loop.Create().SetTeamID(teamID).SetOwnerID(aID).SetKind("ask").SetTitle("Counted beyond the page").SetAudience("everyone").ExecX(context.Background())
		}
		got := must(t, a.get(base+"?box=mine"), 200)
		if len(got["loops"].([]any)) != 100 || got["counts"].(map[string]any)["mine"] != float64(101) {
			t.Fatalf("page and count %v", got)
		}
	})
}

func TestArchivingAndDeletingLoops(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, _, _, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		open := func() string {
			return must(t, a.post(base, map[string]any{"kind": "ask", "title": "Review", "body": "Review?", "to": []string{bID}}), 201)["id"].(string)
		}
		id := open()
		path := base + "/" + id
		refused(t, "responder archives", b.post(path+"/archive", nil), 403, "loop_not_participant")
		must(t, a.post(path+"/archive", nil), 204)
		if len(loopIDs(t, b.get(base+"?box=waiting"))) != 0 || len(loopIDs(t, a.get(base+"?box=archived"))) != 1 ||
			len(loopIDs(t, admin.get(base+"?box=archived"))) != 0 {
			t.Fatal("incorrect archive visibility")
		}
		refused(t, "reply after archive", b.post(path+"/reply", map[string]any{"body": "reply"}), 409, "loop_state_changed")
		must(t, admin.post(path+"/restore", nil), 204)
		if got := must(t, b.get(path), 200); got["state"] != "pending" || got["archived"] != false {
			t.Fatalf("restored loop %v", got)
		}
		refused(t, "deleting for good without confirming", a.send("DELETE", path, nil), 400, "invalid_request")
		must(t, a.send("DELETE", path+confirmed(t, a, path), nil), 204)
		refused(t, "old link", a.get(path), 404, "loop_not_found")
		id = open()
		path = base + "/" + id
		must(t, a.post(path+"/archive", nil), 204)
		must(t, a.send("DELETE", path+confirmed(t, a, path), nil), 204)
		if d.Client.LoopEvent.Query().CountX(t.Context()) != 0 || d.Client.LoopParticipant.Query().CountX(t.Context()) != 0 {
			t.Fatal("loop dependencies survived")
		}
	})
}

// An edition opens loops as a member on its own behalf (edition.Host.OpenLoop):
// they are ordinary loops, private to their people, and spend none of the
// owner's hourly openings.
func TestAnEditionOpensPrivateLoopsWithoutTheOwnersLimit(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, a, b, c, aID, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		ctx := context.Background()

		var id string
		for range loops.OpensPerHour + 1 {
			var err error
			if id, err = e.loops.OpenFor(ctx, aID, teamID, loops.Input{Kind: "ask", Title: "How is the trial going?", Body: "Tell us here.", To: []string{bID}}); err != nil {
				t.Fatal(err)
			}
		}
		opened := must(t, a.post(base, map[string]any{"kind": "ask", "title": "Still mine to open", "body": "?", "to": []string{bID}}), 201)
		if opened["id"] == id {
			t.Fatal("the same loop was answered twice")
		}

		l := must(t, b.get(base+"/"+id), 200)
		opening := l["events"].([]any)[0].(map[string]any)
		if l["role"] != "responder" || l["owner"].(map[string]any)["id"] != aID || opening["actor"] != "person" || opening["client"] != "console" {
			t.Fatalf("opened for a: %v", l)
		}
		refused(t, "c reads", c.get(base+"/"+id), 404, "loop_not_found")
		must(t, b.post(base+"/"+id+"/reply", map[string]any{"body": "Going well."}), 200)
		if got := loopIDs(t, a.get(base+"?box=waiting")); !slices.Contains(got, id) {
			t.Fatalf("a waits on %v", got)
		}

		if _, err := e.loops.OpenFor(ctx, aID, teamID, loops.Input{Kind: "ask", Title: "Stranger", Body: "?", To: []string{"nobody"}}); err == nil {
			t.Fatal("a loop opened to someone outside the team")
		}
	})
}
