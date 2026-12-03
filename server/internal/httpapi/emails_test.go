package httpapi_test

import (
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// A member's email is theirs: a teammate never reads it, from the team, a
// document, a comment or an artifact, and knows them by name and handle; the
// team's admin, who manages the members, reads it on the team alone
// (ADR 0088).
func TestAMembersEmailReachesNoTeammate(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, _, bID := knowledgeTeam(t, e)

		for _, m := range must(t, a.get("/api/teams/"+teamID), 200)["members"].([]any) {
			member := m.(map[string]any)
			if member["email"] != nil || member["handle"] == "" {
				t.Fatalf("a member reads %v", member)
			}
		}
		emails := map[string]any{}
		for _, m := range must(t, admin.get("/api/teams/"+teamID), 200)["members"].([]any) {
			emails[m.(map[string]any)["userId"].(string)] = m.(map[string]any)["email"]
		}
		if emails[bID] != "b@x.io" {
			t.Fatalf("the admin reads %v", emails)
		}

		person := func(what string, p any) {
			t.Helper()
			m := p.(map[string]any)
			if _, has := m["email"]; has || m["handle"] == "" {
				t.Fatalf("%s: %v", what, m)
			}
		}
		kb := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(kb+"/spaces", map[string]string{"name": "Notes"}), 201)["id"].(string)
		doc := kb + "/documents/" + must(t, admin.post(kb+"/documents", map[string]any{"spaceId": space, "title": "Notes", "text": "Hello"}), 201)["id"].(string)
		person("a document's author", must(t, a.get(doc), 200)["versions"].([]any)[0].(map[string]any)["author"])
		person("who last wrote it", must(t, a.get(doc), 200)["updatedBy"])
		must(t, b.post(doc+"/comments", map[string]any{"version": 1, "body": "Hi"}), 201)
		person("a comment's author", must(t, a.get(doc+"/comments"), 200)["comments"].([]any)[0].(map[string]any)["author"])

		base := "/api/teams/" + teamID + "/artifacts"
		id := must(t, publish(t, e.pluginFor(b), base, map[string]any{"title": "Plan", "kind": "svg"}, map[string]string{"index.svg": "<svg/>"}), 201)["id"].(string)
		must(t, b.send("PUT", base+"/"+id+"/sharing", map[string]any{"mode": "team"}), 204)
		person("an artifact's owner", must(t, a.get(base+"/"+id), 200)["owner"])
		person("a listed artifact's owner", must(t, a.get(base+"?list=shared"), 200)["artifacts"].([]any)[0].(map[string]any)["owner"])
	})
}
