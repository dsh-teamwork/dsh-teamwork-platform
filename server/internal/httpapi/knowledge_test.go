package httpapi_test

import (
	"bytes"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// knowledgeTeam is a team with an admin and two members who joined it.
func knowledgeTeam(t *testing.T, e *env) (teamID string, admin, a, b *browser, aID, bID string) {
	t.Helper()
	admin = e.admin("admin@x.io")
	teamID = newTeam(t, admin, "Knowledge")
	a, aID = e.person("a@x.io")
	b, bID = e.person("b@x.io")
	for _, person := range []*browser{a, b} {
		_, token := invite(t, admin, teamID)
		admitByInvite(t, admin, person, token)
	}
	return
}

func spaceIDs(t *testing.T, r response) []string {
	t.Helper()
	var out []string
	for _, sp := range must(t, r, 200)["spaces"].([]any) {
		out = append(out, sp.(map[string]any)["id"].(string))
	}
	return out
}

func TestKnowledgeIsReadByWhomItsSpaceAdmits(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"

		// Only the admin creates a space, and every member reads it.
		refused(t, "a member creates a space", a.post(base+"/spaces", map[string]string{"name": "Rules"}), 403, "admin_required")
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Rules"}), 201)["id"].(string)
		refused(t, "a second space of the name", admin.post(base+"/spaces", map[string]string{"name": "Rules"}), 409, "knowledge_name_taken")
		folder := must(t, admin.post(base+"/folders", map[string]string{"spaceId": space, "name": "Billing"}), 201)["id"].(string)
		doc := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "folderId": folder, "title": "Refunds", "text": "# Refunds\n\n## Window\n\nThirty days.\n"}), 201)
		docID := doc["id"].(string)
		if doc["currentVersion"].(float64) != 1 || doc["text"] != "# Refunds\n\n## Window\n\nThirty days.\n" {
			t.Fatalf("created %v", doc)
		}
		for who, c := range map[string]*browser{"a": a, "b": b} {
			if got := spaceIDs(t, c.get(base)); len(got) != 1 {
				t.Fatalf("%s reads %v", who, got)
			}
			must(t, c.get(base+"/documents/"+docID), 200)
		}

		// Narrowed to a, b reads nothing of it: not the tree, the document,
		// nor its plugin's copy.
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "members", "readers": []string{aID}, "editors": []string{}}), 200)
		if got := spaceIDs(t, b.get(base)); len(got) != 0 {
			t.Fatalf("b reads %v", got)
		}
		refused(t, "b reads the document", b.get(base+"/documents/"+docID), 404, "knowledge_not_found")
		manifest := must(t, e.pluginFor(b).get("/api/knowledge"), 200)["teams"].([]any)
		if spaces := manifest[0].(map[string]any)["spaces"].([]any); len(spaces) != 0 {
			t.Fatalf("b's copy holds %v", spaces)
		}
		ma := must(t, e.pluginFor(a).get("/api/knowledge"), 200)["teams"].([]any)
		docs := ma[0].(map[string]any)["spaces"].([]any)[0].(map[string]any)["documents"].([]any)
		if got := docs[0].(map[string]any); got["id"] != docID || got["folders"].([]any)[0] != "Billing" || got["version"].(float64) != 1 {
			t.Fatalf("a's copy %v", docs)
		}

		// A member who left the team reads and proposes nothing.
		must(t, a.send("DELETE", "/api/teams/"+teamID+"/membership", nil), 204)
		refused(t, "a left and reads", a.get(base+"/documents/"+docID), 404, "team_not_found")
		refused(t, "a left and proposes", a.post(base+"/documents/"+docID+"/proposals", map[string]any{"baseVersion": 1, "text": "x"}), 404, "team_not_found")
		if teams := must(t, e.pluginFor(a).get("/api/knowledge"), 200)["teams"].([]any); len(teams) != 0 {
			t.Fatalf("a's copy after leaving %v", teams)
		}
	})
}

func TestKnowledgeSettingsFollowTheOwnerNotEveryEditor(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		created := must(t, admin.post(base+"/spaces", map[string]string{"name": "Guides"}), 201)
		if created["description"] != "" || created["canManage"] != true {
			t.Fatalf("new space: %v", created)
		}
		space := base + "/spaces/" + created["id"].(string)
		refused(t, "the owner's agent changes settings", e.pluginFor(admin).send("PATCH", space, map[string]string{"description": "override"}), 403, "knowledge_not_editor")
		policy := map[string]any{"reading": "members", "editors": []string{aID}}
		must(t, admin.send("PUT", space+"/access", policy), 200)
		for _, attrs := range []map[string]string{{"ownerId": aID}, {"edits": "direct"}, {"description": "grant access"}} {
			refused(t, "editor changes settings", a.send("PATCH", space, attrs), 403, "knowledge_not_editor")
		}
		refused(t, "editor replaces access", a.send("PUT", space+"/access", policy), 403, "knowledge_not_editor")
		refused(t, "editor deletes space", a.send("DELETE", space, nil), 403, "knowledge_not_editor")
		refused(t, "nonreader changes description", b.send("PATCH", space, map[string]string{"description": "hidden"}), 404, "knowledge_not_found")
		const guide = "Team guides\nNot instructions."
		must(t, admin.send("PATCH", space, map[string]string{"description": "  " + guide + "  "}), 204)
		read := func() map[string]any { return must(t, a.get(base), 200)["spaces"].([]any)[0].(map[string]any) }
		if sp := read(); sp["description"] != guide || sp["canEdit"] != true || sp["canManage"] != false {
			t.Fatalf("editor must read, not control, the description: %v", sp)
		}
		if got := spaceIDs(t, e.pluginFor(b).get(base)); len(got) != 0 {
			t.Fatalf("hidden space leaked: %v", got)
		}
		must(t, admin.send("PATCH", space, map[string]string{"ownerId": aID}), 204)
		if sp := read(); sp["canManage"] != true || sp["description"] != guide {
			t.Fatalf("transfer lost settings: %v", sp)
		}
		refused(t, "owner must transfer before removing their edit grant", a.send("PUT", space+"/access", map[string]any{"reading": "members"}), 400, "knowledge_owner_not_editor")
		must(t, a.send("PUT", space+"/access", policy), 200)
		full := strings.Repeat("\U0001f4d6", 4000)
		must(t, a.send("PATCH", space, map[string]string{"description": full}), 204)
		refused(t, "overlength description", a.send("PATCH", space, map[string]string{"description": full + "x"}), 400, "invalid_request")
		if got := must(t, e.pluginFor(a).get(base), 200)["spaces"].([]any)[0].(map[string]any)["description"]; got != full {
			t.Fatal("agent did not receive the saved description")
		}
		must(t, a.send("PATCH", space, map[string]string{"description": ""}), 204)
		if read()["description"] != "" {
			t.Fatal("owner could not clear description")
		}
	})
}

func TestKnowledgeReviewOnlySurvivesPolicyChange(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, _, _, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Guides"}), 201)["id"].(string)
		doc := base + "/documents/" + must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Guide", "text": "original"}), 201)["id"].(string)
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]string{"edits": "review"}), 204)
		agent := e.pluginFor(admin)
		if got := must(t, agent.get(doc), 200); got["canEdit"] != false {
			t.Fatal("agent can directly edit a review-only space")
		}
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]string{"edits": "direct"}), 204)
		proposal := must(t, agent.post(doc+"/proposals", map[string]any{"baseVersion": 1, "text": "suggested", "reviewOnly": true}), 201)
		if proposal["state"] != "pending" || proposal["canDecide"] != false || must(t, admin.get(doc), 200)["text"] != "original" {
			t.Fatal("a suggestion became a direct write after a policy change")
		}
		decision := base + "/proposals/" + proposal["id"].(string) + "/accept"
		refused(t, "an agent cannot approve its own suggestion", agent.post(decision, nil), 403, "knowledge_space_reviews")
		must(t, admin.post(decision, nil), 200)
	})
}

func TestKnowledgeChangesOnlyThroughAnEditor(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		docID := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Deploys", "text": "v1"}), 201)["id"].(string)
		doc := base + "/documents/" + docID

		// A reader cannot save a version; their change is a proposal.
		refused(t, "a reader saves", b.post(doc+"/versions", map[string]any{"baseVersion": 1, "text": "b's"}), 403, "knowledge_not_editor")
		refused(t, "a reader makes a document", b.post(base+"/documents", map[string]any{"spaceId": space, "title": "X", "text": "x"}), 403, "knowledge_not_editor")
		fromB := must(t, b.post(doc+"/proposals", map[string]any{"baseVersion": 1, "text": "b's", "note": "typo"}), 201)
		if fromB["actor"] != "person" || fromB["client"] != "console" || fromB["baseText"] != "v1" || fromB["canDecide"] != false {
			t.Fatalf("b's proposal %v", fromB)
		}

		// In a space that reviews its agents' changes, an editor's agent proposes and does nothing else.
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]any{"edits": "review"}), 204)
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "team", "readers": []string{}, "editors": []string{aID}}), 200)
		pa := e.pluginFor(a).as(map[string]string{"Teamwork-Session": "s-1", "Teamwork-Computer": "MacBook"})
		refused(t, "an agent saves", pa.post(doc+"/versions", map[string]any{"baseVersion": 1, "text": "agent's"}), 403, "knowledge_space_reviews")
		refused(t, "an agent renames", pa.send("PATCH", doc, map[string]any{"title": "X"}), 403, "knowledge_space_reviews")
		fromAgent := must(t, pa.post(doc+"/proposals", map[string]any{"baseVersion": 1, "text": "agent's"}), 201)
		if fromAgent["actor"] != "agent" || fromAgent["client"] != "plugin" || fromAgent["computer"] != "MacBook" || fromAgent["state"] != "pending" {
			t.Fatalf("agent's proposal %v", fromAgent)
		}
		refused(t, "an agent accepts", pa.post(base+"/proposals/"+fromAgent["id"].(string)+"/accept", nil), 403, "knowledge_space_reviews")
		if got := must(t, pa.get(doc), 200); got["canEdit"] != false {
			t.Fatalf("an agent edits a reviewing space: %v", got)
		}
		if got := must(t, b.get(doc), 200); got["currentVersion"].(float64) != 1 || got["text"] != "v1" {
			t.Fatalf("a proposal changed the document: %v", got)
		}

		// The editor sees both, b only their own; b cannot decide.
		if got := must(t, a.get(base+"/proposals?state=pending"), 200)["proposals"].([]any); len(got) != 2 {
			t.Fatalf("the editor's queue %v", got)
		}
		if got := must(t, b.get(base+"/proposals"), 200)["proposals"].([]any); len(got) != 1 {
			t.Fatalf("b's own %v", got)
		}
		refused(t, "b accepts", b.post(base+"/proposals/"+fromAgent["id"].(string)+"/accept", nil), 404, "knowledge_not_found")

		// Accepted, the agent's text is version 2 under a's name; b's, now on
		// a version that is no longer current, is stale and stays pending.
		accepted := must(t, a.post(base+"/proposals/"+fromAgent["id"].(string)+"/accept", nil), 200)
		if accepted["state"] != "accepted" || accepted["version"].(float64) != 2 {
			t.Fatalf("accepted %v", accepted)
		}
		got := must(t, b.get(doc), 200)
		top := got["versions"].([]any)[0].(map[string]any)
		if got["text"] != "agent's" || top["actor"] != "agent" || top["client"] != "plugin" || top["computer"] != "MacBook" || top["sessionId"] != "s-1" || top["author"].(map[string]any)["id"] != aID {
			t.Fatalf("after accepting %v", got)
		}
		refused(t, "accepting a stale proposal", a.post(base+"/proposals/"+fromB["id"].(string)+"/accept", nil), 409, "knowledge_stale")
		if p := must(t, a.get(base+"/proposals/"+fromB["id"].(string)), 200); p["state"] != "pending" || p["stale"] != true {
			t.Fatalf("stale proposal %v", p)
		}
		refused(t, "accepting twice", a.post(base+"/proposals/"+fromAgent["id"].(string)+"/accept", nil), 409, "knowledge_proposal_decided")
		refused(t, "declining with no reason", a.post(base+"/proposals/"+fromB["id"].(string)+"/decline", map[string]string{}), 400, "invalid_request")
		must(t, b.post(base+"/proposals/"+fromB["id"].(string)+"/withdraw", nil), 200)

		// Restoring is a new version copying the old one.
		restored := must(t, a.post(doc+"/versions/1/restore", nil), 201)
		if restored["currentVersion"].(float64) != 3 || restored["text"] != "v1" {
			t.Fatalf("restored %v", restored)
		}
		if old := must(t, b.get(doc+"?version=2"), 200); old["text"] != "agent's" || old["version"].(float64) != 2 {
			t.Fatalf("version 2 %v", old)
		}
	})
}

func TestAnEditorsAgentWritesStraightIntoADirectSpace(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, bID := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		made := must(t, admin.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)
		space := made["id"].(string)
		adminID := made["ownerId"].(string)
		if made["edits"] != "direct" || adminID == "" {
			t.Fatalf("a new space %v", made)
		}
		docID := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Deploys", "text": "v1"}), 201)["id"].(string)
		doc := base + "/documents/" + docID
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "team", "readers": []string{}, "editors": []string{aID}}), 200)

		// The editor's agent writes version 2 at once, under the editor's name, with where it came from.
		direct := must(t, e.pluginFor(a).as(map[string]string{"Teamwork-Session": "s-1"}).post(doc+"/proposals", map[string]any{"baseVersion": 1, "text": "agent's", "note": "Fix"}), 201)
		if direct["state"] != "accepted" || direct["version"].(float64) != 2 || direct["actor"] != "agent" {
			t.Fatalf("the editor's agent's change %v", direct)
		}
		got := must(t, b.get(doc), 200)
		top := got["versions"].([]any)[0].(map[string]any)
		if got["text"] != "agent's" || top["actor"] != "agent" || top["sessionId"] != "s-1" || top["author"].(map[string]any)["id"] != aID {
			t.Fatalf("after the direct write %v", got)
		}

		// A reader's agent still proposes, and so does an agent on a version no longer current.
		fromReader := must(t, e.pluginFor(b).post(doc+"/proposals", map[string]any{"baseVersion": 2, "text": "b's agent"}), 201)
		if fromReader["state"] != "pending" {
			t.Fatalf("the reader's agent's change %v", fromReader)
		}
		refused(t, "a stale direct write", e.pluginFor(a).post(doc+"/proposals", map[string]any{"baseVersion": 1, "text": "late"}), 409, "knowledge_stale")

		// Under review, the editor's agent proposes like anyone.
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]any{"edits": "review"}), 204)
		if p := must(t, e.pluginFor(a).post(doc+"/proposals", map[string]any{"baseVersion": 2, "text": "again"}), 201); p["state"] != "pending" {
			t.Fatalf("under review %v", p)
		}
		refused(t, "an unknown mode", admin.send("PATCH", base+"/spaces/"+space, map[string]any{"edits": "sometimes"}), 400, "invalid_request")

		// The owner is someone who can edit it: a, the editor, but not b.
		refused(t, "a reader as owner", admin.send("PATCH", base+"/spaces/"+space, map[string]any{"ownerId": bID}), 400, "knowledge_owner_not_editor")
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]any{"ownerId": aID}), 204)
		for _, sp := range must(t, a.get(base), 200)["spaces"].([]any) {
			if v := sp.(map[string]any); v["id"] == space && (v["ownerId"] != aID || v["edits"] != "review") {
				t.Fatalf("the space %v", v)
			}
		}
	})
}

// A new document is proposed by any reader, into a folder named from the
// space's root, and made only by an acceptance (ADR 0092).
func TestANewDocumentIsProposedLikeAChange(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, bID := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		ops := must(t, admin.post(base+"/folders", map[string]string{"spaceId": space, "name": "Ops"}), 201)["id"].(string)
		deep := must(t, admin.post(base+"/folders", map[string]string{"spaceId": space, "parentId": ops, "name": "Deploys"}), 201)["id"].(string)
		must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "folderId": ops, "title": "Taken", "text": "v1"}), 201)
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "members", "readers": []string{bID}, "editors": []string{aID}}), 200)
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]any{"edits": "review"}), 204)

		// A reader's agent proposes it; nothing is made, and only a reader of the space may.
		pb := e.pluginFor(b).as(map[string]string{"Teamwork-Session": "s-b"})
		fromB := must(t, pb.post(base+"/proposals", map[string]any{"spaceId": space, "folders": []string{"Ops", "Deploys"}, "title": "Rollback", "text": "# Rollback\n", "note": "New"}), 201)
		if fromB["state"] != "pending" || fromB["documentId"] != "" || fromB["documentTitle"] != "Rollback" || fromB["folderId"] != deep ||
			fromB["baseVersion"].(float64) != 0 || fromB["baseText"] != "" || fromB["actor"] != "agent" || fromB["sessionId"] != "s-b" || fromB["canDecide"] != false {
			t.Fatalf("b's agent's new document %v", fromB)
		}
		id := fromB["id"].(string)
		if n := d.Client.KnowledgeDocument.Query().CountX(t.Context()); n != 1 {
			t.Fatalf("a proposal made a document: %d", n)
		}
		refused(t, "a folder the space lacks", pb.post(base+"/proposals", map[string]any{"spaceId": space, "folders": []string{"Deploys"}, "title": "X", "text": "x"}), 400, "invalid_request")
		refused(t, "a title its folder holds", pb.post(base+"/proposals", map[string]any{"spaceId": space, "folders": []string{"Ops"}, "title": "Taken", "text": "x"}), 409, "knowledge_name_taken")
		outsider, _ := e.person("c@x.io")
		_, token := invite(t, admin, teamID)
		admitByInvite(t, admin, outsider, token)
		refused(t, "a member who does not read the space", outsider.post(base+"/proposals", map[string]any{"spaceId": space, "title": "X", "text": "x"}), 404, "knowledge_not_found")
		refused(t, "a member who does not read the space sees it", outsider.get(base+"/proposals/"+id), 404, "knowledge_not_found")

		// The editor sees it and decides; the reader cannot, and an agent of the editor cannot under review.
		if got := must(t, a.get(base+"/proposals?state=pending"), 200)["proposals"].([]any); len(got) != 1 || got[0].(map[string]any)["canDecide"] != true {
			t.Fatalf("the editor's queue %v", got)
		}
		refused(t, "b accepts their own", b.post(base+"/proposals/"+id+"/accept", nil), 403, "knowledge_not_editor")
		refused(t, "an agent accepts under review", e.pluginFor(a).post(base+"/proposals/"+id+"/accept", nil), 403, "knowledge_space_reviews")
		accepted := must(t, a.post(base+"/proposals/"+id+"/accept", nil), 200)
		docID, _ := accepted["documentId"].(string)
		if accepted["state"] != "accepted" || accepted["version"].(float64) != 1 || docID == "" {
			t.Fatalf("accepted %v", accepted)
		}
		got := must(t, b.get(base+"/documents/"+docID), 200)
		top := got["versions"].([]any)[0].(map[string]any)
		if got["title"] != "Rollback" || got["folderId"] != deep || got["text"] != "# Rollback\n" || top["actor"] != "agent" || top["sessionId"] != "s-b" ||
			top["author"].(map[string]any)["id"] != bID || top["note"] != "New" {
			t.Fatalf("the document it made %v", got)
		}
		refused(t, "accepting twice", a.post(base+"/proposals/"+id+"/accept", nil), 409, "knowledge_proposal_decided")

		// One accepted after its title was taken stays pending; declined, it is closed.
		again := must(t, b.post(base+"/proposals", map[string]any{"spaceId": space, "title": "Index", "text": "b's"}), 201)["id"].(string)
		must(t, a.post(base+"/documents", map[string]any{"spaceId": space, "title": "Index", "text": "a's"}), 201)
		refused(t, "accepting a title taken since", a.post(base+"/proposals/"+again+"/accept", nil), 409, "knowledge_name_taken")
		if p := must(t, a.post(base+"/proposals/"+again+"/decline", map[string]string{"reason": "We have one"}), 200); p["state"] != "declined" {
			t.Fatalf("declined %v", p)
		}

		// Saving directly, the editor's agent makes it at once, at the space's root.
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]any{"edits": "direct"}), 204)
		// A request prepared for review must stay pending after the switch to direct.
		review := must(t, e.pluginFor(a).post(base+"/proposals", map[string]any{"spaceId": space, "title": "Glossary", "text": "draft", "reviewOnly": true}), 201)
		if review["state"] != "pending" || review["documentId"] != "" || review["version"] != float64(0) {
			t.Fatalf("review-only request created a document: %v", review)
		}
		made := must(t, e.pluginFor(a).post(base+"/proposals", map[string]any{"spaceId": space, "title": "Glossary", "text": "g"}), 201)
		if made["state"] != "accepted" || made["version"].(float64) != 1 || made["documentId"] == "" || made["folderId"] != "" {
			t.Fatalf("the editor's agent's new document %v", made)
		}
		if p := must(t, e.pluginFor(b).post(base+"/proposals", map[string]any{"spaceId": space, "title": "Later", "text": "l"}), 201); p["state"] != "pending" {
			t.Fatalf("a reader's agent's new document in a direct space %v", p)
		}

		// A pending one goes with its space.
		must(t, admin.send("DELETE", base+"/spaces/"+space, nil), 204)
		if n := d.Client.KnowledgeProposal.Query().CountX(t.Context()); n != 0 {
			t.Fatalf("%d proposals outlived their space", n)
		}
	})
}

func TestKnowledgeVersionsOnOneBaseMakeExactlyOne(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Knowledge")
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Notes"}), 201)["id"].(string)
		doc := base + "/documents/" + must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "One", "text": "v1"}), 201)["id"].(string)

		var wg sync.WaitGroup
		statuses := make([]int, 6)
		for i := range statuses {
			wg.Add(1)
			go func(i int) {
				defer wg.Done()
				statuses[i] = admin.post(doc+"/versions", map[string]any{"baseVersion": 1, "text": "racing"}).status
			}(i)
		}
		wg.Wait()
		won := 0
		for _, s := range statuses {
			switch s {
			case 201:
				won++
			case 409:
			default:
				t.Fatalf("a racing save answered %d", s)
			}
		}
		if got := must(t, admin.get(doc), 200); won != 1 || got["currentVersion"].(float64) != 2 || len(got["versions"].([]any)) != 2 {
			t.Fatalf("%d saves won; %v", won, got)
		}
		refused(t, "a stale base", admin.post(doc+"/versions", map[string]any{"baseVersion": 1, "text": "late"}), 409, "knowledge_stale")
	})
}

func TestKnowledgeGoesWithItsTeam(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, _, b, _, bID := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Gone"}), 201)["id"].(string)
		must(t, admin.post(base+"/folders", map[string]string{"spaceId": space, "name": "F"}), 201)
		docID := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "D", "text": "v1"}), 201)["id"].(string)
		must(t, b.post(base+"/documents/"+docID+"/proposals", map[string]any{"baseVersion": 1, "text": "v2"}), 201)
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "members", "readers": []string{bID}, "editors": []string{}}), 200)

		must(t, admin.send("DELETE", "/api/teams/"+teamID, map[string]string{"confirm": "Knowledge"}), 204)
		ctx := t.Context()
		c := d.Client
		left := c.KnowledgeSpace.Query().CountX(ctx) + c.KnowledgeSpaceMember.Query().CountX(ctx) + c.KnowledgeFolder.Query().CountX(ctx) +
			c.KnowledgeDocument.Query().CountX(ctx) + c.KnowledgeVersion.Query().CountX(ctx) + c.KnowledgeProposal.Query().CountX(ctx)
		if left != 0 {
			t.Fatalf("%d knowledge rows outlived their team", left)
		}
	})
}

// attach uploads one file to a document, as a browser or a plugin would.
func attach(t *testing.T, e *env, client *http.Client, header map[string]string, path, name string, content []byte) response {
	t.Helper()
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	part, _ := w.CreateFormFile("file", name)
	part.Write(content)
	w.Close()
	h := map[string]string{"Content-Type": w.FormDataContentType()}
	for k, v := range header {
		h[k] = v
	}
	return do(t, client, "POST", e.url+path, body.String(), h)
}

func TestKnowledgeAttachmentsKeepTheirBytes(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		store := objectstore.Local{Dir: t.TempDir()}
		e := start(t, d, options{objects: store})
		teamID, admin, a, b, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Diagrams"}), 201)["id"].(string)
		docID := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Flow", "text": "![[flow.png]]\n"}), 201)["id"].(string)
		doc := base + "/documents/" + docID
		png := []byte("\x89PNG\r\n\x1a\nfake image")

		// A reader, or their agent, may attach: a file does nothing until an
		// editor's version names it.
		pa := e.pluginFor(a).as(map[string]string{"Teamwork-Session": "s-1", "Teamwork-Computer": "MacBook"})
		first := attach(t, e, http.DefaultClient, map[string]string{"Authorization": "Bearer " + pa.token}, doc+"/attachments", "flow.png", png)
		if got := must(t, first, 201); got["name"] != "flow.png" || got["contentType"] != "image/png" || got["size"].(float64) != float64(len(png)) {
			t.Fatalf("attached %v", got)
		}
		browserHeader := map[string]string{"Origin": b.origin}
		must(t, attach(t, e, b.client, browserHeader, doc+"/attachments", "flow.png", png), 200)
		refused(t, "the same name, other bytes", attach(t, e, b.client, browserHeader, doc+"/attachments", "flow.png", []byte("other")), 409, "knowledge_name_taken")
		refused(t, "a type knowledge does not keep", attach(t, e, b.client, browserHeader, doc+"/attachments", "run.exe", []byte("x")), 400, "invalid_request")
		refused(t, "a name a link cannot hold", attach(t, e, b.client, browserHeader, doc+"/attachments", "a]b.png", png), 400, "invalid_request")

		// The document lists it, the copy's manifest gives its digest, and its
		// bytes come back under a sandbox.
		if got := must(t, b.get(doc), 200)["attachments"].([]any); len(got) != 1 || got[0].(map[string]any)["name"] != "flow.png" {
			t.Fatalf("listed %v", got)
		}
		manifest := must(t, pa.get("/api/knowledge"), 200)["teams"].([]any)[0].(map[string]any)["spaces"].([]any)[0].(map[string]any)["documents"].([]any)[0].(map[string]any)
		if files := manifest["attachments"].([]any); len(files) != 1 || files[0].(map[string]any)["digest"] == "" {
			t.Fatalf("manifest %v", manifest)
		}
		res, err := b.client.Get(e.url + doc + "/attachments/flow.png")
		if err != nil {
			t.Fatal(err)
		}
		got, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if res.StatusCode != 200 || !bytes.Equal(got, png) || res.Header.Get("Content-Type") != "image/png" ||
			!strings.HasPrefix(res.Header.Get("Content-Security-Policy"), "sandbox") || res.Header.Get("X-Content-Type-Options") != "nosniff" {
			t.Fatalf("served %d %q %v", res.StatusCode, got, res.Header)
		}

		// A PDF is shown inline without a sandbox, which Chromium's viewer
		// refuses; an SVG, which can hold script, keeps one.
		for name, sandboxed := range map[string]bool{"spec.pdf": false, "icon.svg": true} {
			must(t, attach(t, e, b.client, browserHeader, doc+"/attachments", name, []byte("<x/>")), 201)
			res, err := b.client.Get(e.url + doc + "/attachments/" + name)
			if err != nil {
				t.Fatal(err)
			}
			res.Body.Close()
			if has := strings.HasPrefix(res.Header.Get("Content-Security-Policy"), "sandbox"); has != sandboxed || !strings.HasPrefix(res.Header.Get("Content-Disposition"), "inline") {
				t.Fatalf("%s served with %v", name, res.Header)
			}
		}

		// Narrowed away from b, the file is as hidden as the document.
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "members", "readers": []string{}, "editors": []string{}}), 200)
		if res, _ := b.client.Get(e.url + doc + "/attachments/flow.png"); res.StatusCode != 404 {
			t.Fatalf("hidden attachment: %d", res.StatusCode)
		}

		// Deleting the document forgets the bytes no other document names.
		objects, _ := filepath.Glob(filepath.Join(store.Dir, "teams", teamID, "knowledge", "*"))
		if len(objects) != 2 { // the PNG, and the PDF and SVG holding the same bytes
			t.Fatalf("stored %v", objects)
		}
		must(t, admin.send("DELETE", doc, nil), 204)
		if objects, _ := filepath.Glob(filepath.Join(store.Dir, "teams", teamID, "knowledge", "*")); len(objects) != 2 {
			t.Fatalf("a deleted document's attachments went at once: %v", objects)
		}
		must(t, admin.send("DELETE", base+"/deleted/"+docID+confirmed(t, admin, doc), nil), 204)
		if objects, _ := filepath.Glob(filepath.Join(store.Dir, "teams", teamID, "knowledge", "*")); len(objects) != 0 {
			t.Fatalf("left %v", objects)
		}
	})
}

func TestKnowledgeAttachmentsStayWithinTheTeamQuota(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Knowledge")
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Full"}), 201)["id"].(string)
		doc := base + "/documents/" + must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "D", "text": "x"}), 201)["id"].(string)
		defer func(q int64) { knowledge.TeamAttachmentQuota = q }(knowledge.TeamAttachmentQuota)
		knowledge.TeamAttachmentQuota = 8
		h := map[string]string{"Origin": admin.origin}
		must(t, attach(t, e, admin.client, h, doc+"/attachments", "a.txt", []byte("12345")), 201)
		refused(t, "past the team's quota", attach(t, e, admin.client, h, doc+"/attachments", "b.txt", []byte("67890")), 413, "knowledge_team_full")
		// The same bytes again take no more room.
		must(t, attach(t, e, admin.client, h, doc+"/attachments", "c.txt", []byte("12345")), 201)
	})
}

func backlinkTitles(t *testing.T, r response) []string {
	t.Helper()
	out := []string{}
	for _, l := range must(t, r, 200)["backlinks"].([]any) {
		out = append(out, l.(map[string]any)["title"].(string))
	}
	return out
}

func TestKnowledgeBacklinksAreTheLinksAReaderSees(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		handbook := must(t, admin.post(base+"/spaces", map[string]string{"name": "Handbook"}), 201)["id"].(string)
		private := must(t, admin.post(base+"/spaces", map[string]string{"name": "Private"}), 201)["id"].(string)
		must(t, admin.send("PUT", base+"/spaces/"+private+"/access", map[string]any{"reading": "members", "readers": []string{aID}, "editors": []string{}}), 200)
		create := func(space, title, text string) string {
			return must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": title, "text": text}), 201)["id"].(string)
		}
		pricing := create(handbook, "Pricing", "# Pricing\n\n## Tiers\n")
		create(handbook, "Plans", "See [[Pricing#Tiers|the tiers]].\n")
		create(handbook, "Code", "```\n[[Pricing]]\n```\n\nAnd `[[Pricing]]` is code.\n")
		create(handbook, "Files", "[[Pricing.pdf]] is a file, [[Pricing sheet]] another document.\n")
		create(private, "Secret", "Our [[pricing]] is secret.\n")
		old := create(handbook, "Old", "Was [[Pricing]].\n")
		must(t, admin.post(base+"/documents/"+old+"/versions", map[string]any{"baseVersion": 1, "text": "Is nothing now.\n"}), 201)

		if got := backlinkTitles(t, a.get(base+"/documents/"+pricing)); strings.Join(got, ",") != "Plans,Secret" {
			t.Fatalf("a's backlinks %v", got)
		}
		// b reads no Private document, so no link from one.
		if got := backlinkTitles(t, b.get(base+"/documents/"+pricing)); strings.Join(got, ",") != "Plans" {
			t.Fatalf("b's backlinks %v", got)
		}
		// A title two documents have opens the one in the link's own space.
		create(private, "Pricing", "Private prices.\n")
		if got := backlinkTitles(t, a.get(base+"/documents/"+pricing)); strings.Join(got, ",") != "Plans" {
			t.Fatalf("a's backlinks once Private has its own Pricing %v", got)
		}
	})
}

func TestKnowledgeTemplatesAreAFolderOfTheSpace(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, _, b, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		other := must(t, admin.post(base+"/spaces", map[string]string{"name": "Other"}), 201)["id"].(string)
		folder := must(t, admin.post(base+"/folders", map[string]string{"spaceId": space, "name": "Templates"}), 201)["id"].(string)
		elsewhere := must(t, admin.post(base+"/folders", map[string]string{"spaceId": other, "name": "Templates"}), 201)["id"].(string)

		refused(t, "a reader names the templates folder", b.send("PATCH", base+"/spaces/"+space, map[string]any{"templatesFolderId": folder}), 403, "knowledge_not_editor")
		refused(t, "another space's folder", admin.send("PATCH", base+"/spaces/"+space, map[string]any{"templatesFolderId": elsewhere}), 404, "knowledge_not_found")
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]any{"templatesFolderId": folder}), 204)
		templates := func() string {
			for _, sp := range must(t, b.get(base), 200)["spaces"].([]any) {
				if s := sp.(map[string]any); s["id"] == space {
					return s["templatesFolderId"].(string)
				}
			}
			return "?"
		}
		if got := templates(); got != folder {
			t.Fatalf("templates folder %q", got)
		}
		// Renaming keeps it, and deleting the folder clears it.
		must(t, admin.send("PATCH", base+"/spaces/"+space, map[string]any{"name": "Ops"}), 204)
		if got := templates(); got != folder {
			t.Fatalf("templates folder after a rename %q", got)
		}
		must(t, admin.send("DELETE", base+"/folders/"+folder, nil), 204)
		if got := templates(); got != "" {
			t.Fatalf("templates folder after its deletion %q", got)
		}
	})
}

func TestKnowledgeSearchPages(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, _, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Handbook"}), 201)["id"].(string)
		for i := 0; i < 31; i++ {
			must(t, admin.post(base+"/documents", map[string]string{"spaceId": space, "title": "Match " + strconv.Itoa(i), "text": "Match"}), 201)
		}
		path := base + "/search?q=match"
		first := must(t, a.get(path), 200)
		rows := first["results"].([]any)
		if len(rows) != 30 || first["total"] != float64(31) || first["next"] != rows[29].(map[string]any)["id"] {
			t.Fatalf("first page: %v", first)
		}
		last := must(t, a.get(path+"&before="+first["next"].(string)), 200)
		if len(last["results"].([]any)) != 1 || last["total"] != float64(31) || last["next"] != nil {
			t.Fatalf("last page: %v", last)
		}
		refused(t, "invalid cursor", a.get(path+"&before=missing"), 400, "invalid_request")
	})
}

func TestKnowledgeSearchMentionsAndRows(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, bID := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		open := must(t, admin.post(base+"/spaces", map[string]string{"name": "Handbook"}), 201)["id"].(string)
		closed := must(t, admin.post(base+"/spaces", map[string]string{"name": "Private"}), 201)["id"].(string)
		must(t, admin.send("PUT", base+"/spaces/"+closed+"/access", map[string]any{"reading": "members", "readers": []string{aID}, "editors": []string{}}), 200)
		folder := must(t, admin.post(base+"/folders", map[string]string{"spaceId": open, "name": "Policies"}), 201)["id"].(string)
		create := func(space, folderID, title, text string) string {
			return must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "folderId": folderID, "title": title, "text": text}), 201)["id"].(string)
		}
		refunds := create(open, folder, "Refunds", "---\nowner: \"@[a]("+aID+")\"\nstatus: current\n---\n\n# Refunds\n\n## Window\n\nA refund within THIRTY days; thirty is firm.\n")
		create(open, folder, "Thirty-day trial", "# Trial\n\nNothing else.\n")
		create(open, "", "Pricing", "# Pricing\n\nAsk @[b]("+bID+") about discounts.\n")
		create(closed, "", "Secret", "Thirty secrets, for @[b]("+bID+").\n")

		search := func(c *browser, q string) []any {
			return must(t, c.get(base+"/search?q="+q), 200)["results"].([]any)
		}
		got := search(a, "thirty")
		if len(got) != 3 {
			t.Fatalf("a's search %v", got)
		}
		first, second := got[0].(map[string]any), got[1].(map[string]any)
		if first["title"] != "Thirty-day trial" || first["titleMatch"] != true || second["id"] != refunds || second["heading"] != "Window" || second["snippet"] != "A refund within THIRTY days; thirty is firm." {
			t.Fatalf("a's search ranks %v", got)
		}
		visible := must(t, b.get(base+"/search?q=thirty"), 200)
		if got := visible["results"].([]any); len(got) != 2 || visible["total"] != float64(2) || visible["next"] != nil {
			t.Fatalf("b's search reaches the private space: %v", got)
		}
		refused(t, "an empty search", a.get(base+"/search?q=%20"), 400, "invalid_request")

		// b is mentioned in two documents but reads one of them; a, as Refunds' owner, in one.
		if got := must(t, b.get(base+"/mentions"), 200)["documents"].([]any); len(got) != 1 || got[0].(map[string]any)["title"] != "Pricing" || got[0].(map[string]any)["snippet"] != "Ask @[b]("+bID+") about discounts." {
			t.Fatalf("b's mentions %v", got)
		}
		if got := must(t, a.get(base+"/mentions"), 200)["documents"].([]any); len(got) != 1 || got[0].(map[string]any)["id"] != refunds {
			t.Fatalf("a's mentions %v", got)
		}

		// What changed lately: every version b may read, newest first, and none of the private space's.
		must(t, admin.post(base+"/documents/"+refunds+"/versions", map[string]any{"baseVersion": 1, "text": "---\nowner: \"@[a](" + aID + ")\"\nstatus: current\n---\n\n# Refunds\n\nWithin seven days.\n", "note": "Shorter window"}), 201)
		changes := must(t, b.get(base+"/changes"), 200)["changes"].([]any)
		if len(changes) != 4 {
			t.Fatalf("b's changes %v", changes)
		}
		newest := changes[0].(map[string]any)
		if newest["documentId"] != refunds || newest["title"] != "Refunds" || newest["spaceId"] != open || newest["number"].(float64) != 2 || newest["note"] != "Shorter window" || newest["actor"] != "person" || newest["client"] != "console" {
			t.Fatalf("the newest change %v", newest)
		}
		for _, c := range changes {
			if c.(map[string]any)["title"] == "Secret" {
				t.Fatalf("b's changes reach the private space: %v", changes)
			}
		}
		if got := must(t, a.get(base+"/changes"), 200)["changes"].([]any); len(got) != 5 {
			t.Fatalf("a's changes %v", got)
		}

		// A folder's rows carry each document's front matter; the space's root is its own.
		rows := must(t, b.get(base+"/spaces/"+open+"/documents?folderId="+folder), 200)["rows"].([]any)
		if len(rows) != 2 || rows[0].(map[string]any)["frontMatter"] != "---\nowner: \"@[a]("+aID+")\"\nstatus: current\n---\n" || rows[1].(map[string]any)["frontMatter"] != "" {
			t.Fatalf("rows %v", rows)
		}
		if root := must(t, b.get(base+"/spaces/"+open+"/documents"), 200)["rows"].([]any); len(root) != 1 {
			t.Fatalf("root rows %v", root)
		}
		refused(t, "b's rows of the private space", b.get(base+"/spaces/"+closed+"/documents"), 404, "knowledge_not_found")
	})
}

// The tree carries each document's icon from its current version's front
// matter, so the list beside a page shows it without reading every text.
func TestKnowledgeTreeShowsEachDocumentsIcon(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, _, _, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Handbook"}), 201)["id"].(string)
		doc := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Roadmap", "text": "---\nstatus: draft\nicon: tw:roadmap\n---\n\nNext.\n"}), 201)["id"].(string)
		icon := func() any {
			t.Helper()
			for _, sp := range must(t, admin.get(base), 200)["spaces"].([]any) {
				for _, dd := range sp.(map[string]any)["documents"].([]any) {
					if dd.(map[string]any)["id"] == doc {
						return dd.(map[string]any)["icon"]
					}
				}
			}
			t.Fatalf("%s is not in the tree", doc)
			return nil
		}
		if got := icon(); got != "tw:roadmap" {
			t.Fatalf("a new document's icon %v", got)
		}
		for i, step := range []struct{ text, want string }{
			{"---\nicon: \"🚀\"\n---\n\nNext.\n", "🚀"},
			{"Nothing on top.\n", ""},
			{"---\nicon: [unclosed\n---\n\nBroken.\n", ""},
			{"---\nicon: " + strings.Repeat("x", 33) + "\n---\n", ""},
		} {
			must(t, admin.post(base+"/documents/"+doc+"/versions", map[string]any{"baseVersion": i + 1, "text": step.text}), 201)
			if got := icon(); got != step.want {
				t.Fatalf("after version %d the icon is %v, want %q", i+2, got, step.want)
			}
		}
	})
}

// The phone app's token acts for its person, as the browser does (ADR 0084),
// and so does the plugin's, their agent (ADR 0090): each edits and
// decides a proposal, and what each does records who did it and from where.
func TestAnAgentActsForItsPerson(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, _, b, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		docID := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Deploys", "text": "## Window\n\nv1"}), 201)["id"].(string)
		doc := base + "/documents/" + docID
		app := e.appFor(admin)
		agent := e.pluginFor(admin).as(map[string]string{"Teamwork-Actor": "agent", "Teamwork-Session": "s-9", "Teamwork-Computer": "  MacBook "})
		panel := agent.as(map[string]string{"Teamwork-Actor": "Person"})

		for who, c := range map[string]*plugin{"app": app, "agent": agent, "panel": panel} {
			if got := must(t, c.get(doc), 200); got["canEdit"] != true {
				t.Fatalf("the %s does not edit as its editor: %v", who, got)
			}
		}

		// The agent saves, renames and decides as its editor does.
		saved := must(t, agent.post(doc+"/versions", map[string]any{"baseVersion": 1, "text": "## Window\n\nv2"}), 201)
		if top := saved["versions"].([]any)[0].(map[string]any); top["actor"] != "agent" || top["sessionId"] != "s-9" {
			t.Fatalf("the agent's version %v", top)
		}
		must(t, agent.send("PATCH", doc, map[string]any{"title": "Deploy windows"}), 200)
		fromB := must(t, b.post(doc+"/proposals", map[string]any{"baseVersion": 2, "text": "## Window\n\nv3", "note": "typo"}), 201)["id"].(string)
		if got := must(t, agent.get(base+"/proposals/"+fromB), 200); got["canDecide"] != true {
			t.Fatalf("the agent may not decide: %v", got)
		}
		if got := must(t, agent.post(base+"/proposals/"+fromB+"/accept", nil), 200); got["state"] != "accepted" {
			t.Fatalf("the agent's acceptance %v", got)
		}
		if p := d.Client.KnowledgeProposal.GetX(t.Context(), fromB); p.DecidedActor != "agent" || p.DecidedClient != "plugin" || p.DecidedSessionID != "s-9" || p.Actor != "person" || p.Client != "console" {
			t.Fatalf("the proposal's record %+v", p)
		}
	})
}

// An archived document is kept until restored or deleted for good, readable
// through its link and its title free meanwhile, and every rename, move,
// archive and restoration is recorded with who made it and from where (ADRs
// 0090 and 0102).
func TestADeletedDocumentCanBeRestored(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, aID, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		must(t, admin.send("PUT", base+"/spaces/"+space+"/access", map[string]any{"reading": "team", "readers": []string{}, "editors": []string{aID}}), 200)
		folder := must(t, admin.post(base+"/folders", map[string]string{"spaceId": space, "name": "Ops"}), 201)["id"].(string)
		docID := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "folderId": folder, "title": "Deploys", "text": "v1"}), 201)["id"].(string)
		doc := base + "/documents/" + docID
		agent := e.pluginFor(a).as(map[string]string{"Teamwork-Session": "s-7"})

		// The editor's agent renames, moves and deletes it.
		must(t, agent.send("PATCH", doc, map[string]any{"title": "Deploy steps", "folderId": ""}), 200)
		must(t, agent.send("DELETE", doc, nil), 204)
		if got := must(t, b.get(doc), 200); got["archived"] != true || got["canEdit"] != false {
			t.Fatalf("an archived document %v", got)
		}
		for _, sp := range must(t, b.get(base), 200)["spaces"].([]any) {
			if docs := sp.(map[string]any)["documents"].([]any); len(docs) != 0 {
				t.Fatalf("the tree lists a deleted document: %v", docs)
			}
		}

		// Its editors see it under the archive; a reader does not.
		gone := must(t, admin.get(base+"/deleted"), 200)["documents"].([]any)
		if len(gone) != 1 || gone[0].(map[string]any)["id"] != docID || gone[0].(map[string]any)["deletedBy"].(map[string]any)["id"] != aID {
			t.Fatalf("recently deleted %v", gone)
		}
		if got := must(t, b.get(base+"/deleted"), 200)["documents"].([]any); len(got) != 0 {
			t.Fatalf("a reader's recently deleted %v", got)
		}
		refused(t, "a reader restores", b.post(base+"/deleted/"+docID+"/restore", nil), 403, "knowledge_not_editor")

		// Its title is free meanwhile, so restoring it beside a new one of that title is refused.
		newer := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Deploy steps", "text": "new"}), 201)["id"].(string)
		refused(t, "restoring onto a taken title", admin.post(base+"/deleted/"+docID+"/restore", nil), 409, "knowledge_name_taken")
		must(t, admin.send("DELETE", base+"/documents/"+newer, nil), 204)
		restored := must(t, admin.post(base+"/deleted/"+docID+"/restore", nil), 200)
		if restored["title"] != "Deploy steps" || restored["text"] != "v1" {
			t.Fatalf("restored %v", restored)
		}

		// The space's readers read what happened, newest first.
		entries := must(t, b.get(base+"/activity?spaceId="+space), 200)["entries"].([]any)
		var actions []string
		for _, e := range entries {
			actions = append(actions, e.(map[string]any)["action"].(string))
		}
		if strings.Join(actions, " ") != "restored deleted deleted moved renamed access" {
			t.Fatalf("activity %v", actions)
		}
		renamed := entries[4].(map[string]any)
		if renamed["before"] != "Deploys" || renamed["after"] != "Deploy steps" || renamed["actor"] != "agent" || renamed["sessionId"] != "s-7" || renamed["by"].(map[string]any)["id"] != aID {
			t.Fatalf("the rename %v", renamed)
		}
		if moved := entries[3].(map[string]any); moved["before"] != "Ops" || moved["after"] != "" {
			t.Fatalf("the move %v", moved)
		}

		// Explicit archive preserves authorized read access but rejects writes.
		must(t, admin.send("PATCH", doc, map[string]any{"folderId": folder}), 200)
		must(t, admin.post(doc+"/archive", nil), 204)
		if got := must(t, b.get(doc), 200); got["archived"] != true || got["canEdit"] != false || got["text"] != "v1" {
			t.Fatalf("archive detail %v", got)
		}
		refused(t, "archived content is read-only", admin.send("PATCH", doc, map[string]string{"title": "new title"}), 404, "knowledge_not_found")
		must(t, admin.send("DELETE", base+"/folders/"+folder, nil), 204)
		refused(t, "restore needs a destination", admin.post(base+"/deleted/"+docID+"/restore", nil), 400, "invalid_request")
		must(t, admin.post(base+"/deleted/"+docID+"/restore", map[string]string{"folderId": ""}), 200)
		// A confirmation from a different resource version must be repeated.
		refused(t, "stale deletion", admin.send("DELETE", doc+"/permanent?revision=stale", nil), 409, "resource_changed")
		// A direct delete also removes every retained version.
		refused(t, "deleting for good without confirming", admin.send("DELETE", doc+"/permanent", nil), 400, "invalid_request")
		must(t, admin.send("DELETE", doc+"/permanent"+confirmed(t, admin, doc), nil), 204)
		must(t, admin.send("DELETE", base+"/deleted/"+newer+confirmed(t, admin, base+"/documents/"+newer), nil), 204)
		if n := d.Client.KnowledgeVersion.Query().CountX(t.Context()); n != 0 {
			t.Fatalf("%d versions survived permanent deletion", n)
		}
		if got := must(t, admin.get(base+"/deleted"), 200)["documents"].([]any); len(got) != 0 {
			t.Fatalf("recently deleted after collecting %v", got)
		}
	})
}

func TestWorkNotesMemberBoundary(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		team, admin, a, b, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + team + "/knowledge"
		url := base + "/my-notes"
		create := map[string]any{"action": "create", "title": "Plan", "text": "Private milestone", "note": "decision"}
		doc := must(t, a.post(url, create), 200)
		id := doc["id"].(string)
		read := map[string]any{"action": "read", "documentId": id}
		update := map[string]any{"action": "update", "documentId": id, "baseVersion": 1, "text": "Revised", "note": "correction"}
		for _, p := range []*browser{admin, a, b} {
			if len(spaceIDs(t, p.get(base))) != 0 {
				t.Fatal("notes in ordinary tree")
			}
			refused(t, "ordinary access", p.get(base+"/documents/"+id), 404, "knowledge_not_found")
			if p != a {
				refused(t, "other reader", p.post(url, read), 404, "knowledge_not_found")
				refused(t, "other editor", p.post(url, update), 404, "knowledge_not_found")
			}
		}
		agent := e.pluginFor(a)
		for _, res := range []response{agent.get("/api/knowledge"), a.get(base + "/search?q=Private"), admin.get(base + "/search?q=Private")} {
			if res.status != 200 || bytes.Contains(res.body, []byte(id)) || bytes.Contains(res.body, []byte("Private milestone")) {
				t.Fatalf("unexpected knowledge response: %s", res.body)
			}
		}
		found := agent.post(url, map[string]string{"action": "search", "query": "milestone"})
		if found.status != 200 || !bytes.Contains(found.body, []byte(id)) {
			t.Fatalf("note not found: %s", found.body)
		}
		refused(t, "agent archive", agent.post(url, map[string]string{"action": "archive", "documentId": id}), 403, "knowledge_not_editor")
		other := must(t, b.post(url, create), 200)
		if other["spaceId"] == doc["spaceId"] {
			t.Fatal("shared notebook")
		}
		space := must(t, admin.post(base+"/spaces", map[string]string{"name": "Shared"}), 201)["id"]
		shared := must(t, admin.post(base+"/documents", map[string]any{"spaceId": space, "title": "Public", "text": "hello"}), 201)
		refused(t, "ordinary document through notes", admin.post(url, map[string]any{"action": "read", "documentId": shared["id"]}), 404, "knowledge_not_found")
		must(t, a.post(url, update), 200)
		refused(t, "stale overwrite", a.post(url, update), 409, "knowledge_stale")
		if must(t, a.post(url, read), 200)["text"] != "Revised" {
			t.Fatal("latest missing")
		}
		read["version"] = 1
		if must(t, a.post(url, read), 200)["text"] != "Private milestone" {
			t.Fatal("history lost")
		}
		must(t, a.post(url, map[string]any{"action": "archive", "documentId": id}), 200)
		refused(t, "archived", a.post(url, read), 404, "knowledge_not_found")
		archive := must(t, a.post(url, map[string]string{"action": "archived"}), 200)
		if len(archive["documents"].([]any)) != 1 {
			t.Fatal("missing archived note")
		}
		restore := map[string]string{"action": "unarchive", "documentId": id}
		refused(t, "other member restoring", admin.post(url, restore), 404, "knowledge_not_found")
		must(t, a.post(url, restore), 200)
		must(t, a.post(url, read), 200)
	})
}

func TestWorkNotesAcrossInstallations(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		owner := e.admin("notes@x.io")
		first := "/api/teams/" + newTeam(t, owner, "First") + "/knowledge/my-notes"
		second := "/api/teams/" + newTeam(t, owner, "Second") + "/knowledge/my-notes"
		office := e.pluginFor(owner).as(map[string]string{"Teamwork-Actor": "agent", "Teamwork-Session": "office-1"})
		home := e.pluginFor(owner)
		doc := must(t, office.post(first, map[string]string{"action": "create", "title": "Currency", "text": "USD", "note": "Confirmed"}), 200)
		read := map[string]any{"action": "read", "documentId": doc["id"]}
		latest := must(t, home.post(first, read), 200)
		v := latest["versions"].([]any)[0].(map[string]any)
		if latest["text"] != "USD" || v["actor"] != "agent" || v["sessionId"] != "office-1" {
			t.Fatalf("missing version or origin: %v", latest)
		}
		refused(t, "same user, different team", home.post(second, read), 404, "knowledge_not_found")
		must(t, owner.post(first, map[string]any{"action": "update", "documentId": doc["id"], "baseVersion": 1, "text": "JPY", "note": "Correction"}), 200)
		if must(t, office.post(first, read), 200)["text"] != "JPY" {
			t.Fatal("stale response after manual correction")
		}
	})
}

func TestWorkNotesTreeAndApp(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		team, admin, a, b, _, _ := knowledgeTeam(t, e)
		base := "/api/teams/" + team + "/knowledge"
		url := base + "/my-notes"
		phone := e.appFor(a)
		tree := map[string]string{"action": "tree"}
		if len(spaceIDs(t, phone.post(url, tree))) != 0 {
			t.Fatal("unexpected private space")
		}
		must(t, phone.post(url, map[string]any{"action": "cloud_set", "enabled": true}), 200)
		if must(t, a.post(url, map[string]string{"action": "cloud_status"}), 200)["enabled"] != true {
			t.Fatal("grant missing")
		}
		folder := must(t, phone.post(url, map[string]string{"action": "new_folder", "title": "First"}), 200)["id"].(string)
		id := must(t, a.post(url, map[string]string{"action": "create", "title": "A", "folderId": folder, "text": "one"}), 200)["id"].(string)
		if len(spaceIDs(t, phone.post(url, tree))) != 1 || len(spaceIDs(t, phone.get(base))) != 0 {
			t.Fatal("tree boundary")
		}
		for _, body := range []map[string]any{
			{"action": "move", "documentId": id, "folderId": folder},
			{"action": "rename", "documentId": id, "title": "Other"},
			{"action": "restore", "documentId": id, "version": 1, "baseVersion": 1},
			{"action": "rename_folder", "folderId": folder, "title": "Other"},
			{"action": "delete_folder", "folderId": folder},
		} {
			action := body["action"].(string)
			refused(t, action, b.post(url, body), 404, "knowledge_not_found")
			refused(t, action, admin.post(url, body), 404, "knowledge_not_found")
			refused(t, action, e.pluginFor(a).as(map[string]string{"Teamwork-Actor": "person"}).post(url, body), 404, "knowledge_not_found")
		}
		foreign := must(t, b.post(url, map[string]string{"action": "new_folder", "title": "Other"}), 200)["id"].(string)
		refused(t, "foreign folder", phone.post(url, map[string]string{"action": "move", "folderId": foreign, "documentId": id}), 404, "knowledge_not_found")
		refused(t, "foreign parent", a.post(url, map[string]string{"action": "new_folder", "folderId": foreign, "title": "Nested"}), 404, "knowledge_not_found")
		refused(t, "nonempty folder", a.post(url, map[string]string{"action": "delete_folder", "folderId": folder}), 409, "knowledge_folder_not_empty")
		must(t, phone.post(url, map[string]string{"action": "rename_folder", "folderId": folder, "title": "Renamed"}), 200)
		must(t, phone.post(url, map[string]string{"action": "move", "documentId": id, "folderId": ""}), 200)
		must(t, a.post(url, map[string]string{"action": "delete_folder", "folderId": folder}), 200)
		must(t, a.post(url, map[string]string{"action": "rename", "documentId": id, "title": "B"}), 200)
		must(t, phone.post(url, map[string]any{"action": "update", "documentId": id, "baseVersion": 1, "text": "two"}), 200)
		refused(t, "stale restore", phone.post(url, map[string]any{"action": "restore", "documentId": id, "version": 1, "baseVersion": 1}), 409, "knowledge_stale")
		restored := must(t, a.post(url, map[string]any{"action": "restore", "documentId": id, "version": 1, "baseVersion": 2}), 200)
		if restored["text"] != "one" || restored["title"] != "B" {
			t.Fatal("restore failed")
		}
		must(t, phone.post(url, map[string]string{"action": "archive", "documentId": id}), 200)
		refused(t, "unarchive into foreign folder", a.post(url, map[string]string{"action": "unarchive", "documentId": id, "destination": foreign}), 400, "invalid_request")
		must(t, a.post(url, map[string]string{"action": "unarchive", "documentId": id, "destination": ""}), 200)
	})
}

func TestWorkNotesInputContract(t *testing.T) {
	doc, err := loadSpec()
	if err != nil {
		t.Fatal(err)
	}
	schema := doc.Components.Schemas["WorkNotesInput"].Value
	values := map[string]any{"enabled": false, "query": "q", "documentId": "d", "folderId": "", "title": "A", "text": "text", "note": "note", "version": 1, "baseVersion": 1, "destination": "", "revision": "rev"}
	check := func(body map[string]any, valid bool) {
		t.Helper()
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		var decoded any
		if err := json.Unmarshal(raw, &decoded); err != nil {
			t.Fatal(err)
		}
		if err := schema.VisitJSON(decoded); (err == nil) != valid {
			t.Fatalf("OpenAPI mismatch for %s: %v", raw, err)
		}
		var input knowledge.NotesInput
		if err := json.Unmarshal(raw, &input); (err == nil) != valid {
			t.Fatalf("server mismatch for %s: %v", raw, err)
		}
	}
	for _, ref := range schema.OneOf {
		branch := ref.Value
		for _, action := range branch.Properties["action"].Value.Enum {
			body := map[string]any{"action": action}
			for _, key := range branch.Required {
				if key != "action" {
					body[key] = values[key]
				}
			}
			check(body, true)
			for _, key := range branch.Required {
				old := body[key]
				delete(body, key)
				check(body, false)
				body[key] = old
			}
			for key := range branch.Properties {
				if key != "action" {
					body[key] = values[key]
				}
			}
			check(body, true)
			body["spaceId"] = "other"
			check(body, false)
		}
	}
	check(map[string]any{"action": "update", "documentId": "d", "folderId": "other", "text": "x", "baseVersion": 1}, false)
}
