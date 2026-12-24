package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// cliFor walks the PKCE hand-off for the Teamwork CLI (ADR 0097).
func (e *env) cliFor(b *browser) *plugin {
	verifier := strings.Repeat("c", 43)
	code := must(e.t, b.post("/api/auth/plugin/code", map[string]string{"challenge": auth.ChallengeOf(verifier), "client": "cli"}), 200)["code"].(string)
	tok := must(e.t, do(e.t, http.DefaultClient, "POST", e.url+"/api/auth/plugin/token", map[string]string{"code": code, "verifier": verifier, "device": "laptop"}, nil), 200)
	return &plugin{e: e, token: tok["token"].(string)}
}

// raw sends a request outside the contract check: a refusal on a route the
// CLI does not open need not be one the route documents.
func raw(t *testing.T, method, url string, header map[string]string) (int, string) {
	t.Helper()
	req, err := http.NewRequest(method, url, bytes.NewReader([]byte("{}")))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	for k, v := range header {
		req.Header.Set(k, v)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	var e struct {
		Error string `json:"error"`
	}
	_ = json.Unmarshal(body, &e)
	return res.StatusCode, e.Error
}

// The CLI's token opens its allow-list and nothing else: every route in
// api/openapi.yaml answers it as it answers nobody, or with cli_forbidden;
// the gateway refuses it, and an edition does not see it
// (docs/adr/0097-what-the-cli-opens.md).
func TestCLIToken(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		var seen []*edition.Identity
		e := start(t, d, options{allowPrivate: true, signOuts: []func(context.Context, *edition.Identity) error{
			func(_ context.Context, who *edition.Identity) error { seen = append(seen, who); return nil },
		}})
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"usage":`+usageFixture+`}`) })
		admin := e.admin("admin@cli.test")
		teamID, modelID := stubTeam(t, admin, u, "sk-team")
		_, model := route(e.pluginFor(admin), modelID)
		cli := e.cliFor(admin)

		// A client the server does not know is refused, not read as the
		// plugin, and so is a CLI's code sent back to the app.
		for _, in := range []map[string]string{{"client": "app"}, {"client": "cli", "redirectUri": wire.AppReturn}} {
			in["challenge"] = auth.ChallengeOf(strings.Repeat("x", 43))
			if r := admin.post("/api/auth/plugin/code", in); r.status != 400 {
				t.Fatalf("%v: %d %s", in, r.status, r.body)
			}
		}

		// What it opens.
		must(t, cli.get("/api/configs"), 200)
		must(t, cli.get("/api/teams/"+teamID+"/knowledge/search?q=x"), 200)
		must(t, cli.get("/api/teams/"+teamID+"/artifacts"), 200)

		// A new document is proposed (ADR 0092): made at once by an editor's
		// agent where the space takes its changes directly, and held for an
		// editor where it reviews them.
		kb := "/api/teams/" + teamID + "/knowledge"
		space := must(t, admin.post(kb+"/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)
		created := must(t, cli.post(kb+"/proposals", map[string]any{"spaceId": space, "title": "Deploys", "text": "v1", "note": "new"}), 201)
		if p := created; p["state"] != "accepted" || p["documentId"] == "" {
			t.Fatalf("direct: %v", p)
		}
		path := kb + "/documents/" + created["documentId"].(string)
		refused(t, "move with rename", cli.send("PATCH", path, map[string]string{"title": "Moved", "folderId": ""}), 403, "cli_forbidden")
		must(t, cli.send("PATCH", path, map[string]string{"title": "Release notes"}), 200)
		must(t, admin.send("PATCH", kb+"/spaces/"+space, map[string]any{"edits": "review"}), 204)
		refused(t, "rename in review space", cli.send("PATCH", path, map[string]string{"title": "Changed"}), 403, "knowledge_space_reviews")
		if p := must(t, cli.post(kb+"/proposals", map[string]any{"spaceId": space, "title": "Rollbacks", "text": "v1", "note": "new"}), 201); p["state"] != "pending" || p["actor"] != "agent" {
			t.Fatalf("review: %v", p)
		}

		// The gateway, and the devices page, which names it.
		if r := cli.post("/api/llm/teams/"+teamID+"/chat/completions", map[string]any{"model": model, "messages": []any{map[string]string{"role": "user", "content": "hi"}}}); r.status != 403 || r.code() != "cli_forbidden" {
			t.Fatalf("the gateway answered the CLI: %d %s", r.status, r.body)
		}
		if r := cli.get("/api/llm/teams/" + teamID + "/models"); r.status != 403 || r.code() != "cli_forbidden" {
			t.Fatalf("the gateway's model list answered the CLI: %d %s", r.status, r.body)
		}
		var clients []string
		for _, g := range grantsOf(t, admin.get("/api/grants")) {
			clients = append(clients, g["client"].(string))
		}
		if strings.Join(clients, ",") != "cli,plugin" && strings.Join(clients, ",") != "plugin,cli" {
			t.Fatalf("grants name %v", clients)
		}

		// Every other route.
		doc, err := loadSpec()
		if err != nil {
			t.Fatal(err)
		}
		param := regexp.MustCompile(`\{[^}]+\}`)
		opens := map[string]bool{
			"GET /configs": true, "GET /teams": true, "GET /teams/{teamId}/knowledge": true, "GET /teams/{teamId}/knowledge/search": true,
			"GET /teams/{teamId}/knowledge/documents/{id}": true, "GET /teams/{teamId}/knowledge/documents/{id}/attachments/{name}": true,
			"PATCH /teams/{teamId}/knowledge/documents/{id}":          true,
			"POST /teams/{teamId}/knowledge/documents/{id}/proposals": true, "POST /teams/{teamId}/knowledge/proposals": true,
			"GET /teams/{teamId}/artifacts": true, "GET /teams/{teamId}/artifacts/{id}": true,
			"POST /teams/{teamId}/artifacts": true, "POST /teams/{teamId}/artifacts/{id}/versions": true,
			"GET /teams/{teamId}/configs": true, "POST /teams/{teamId}/configs": true, "PATCH /teams/{teamId}/configs/{id}": true,
			"POST /teams/{teamId}/skill-archives": true, "GET /teams/{teamId}/skill-archives/{id}/download": true,
			"GET /teams/{teamId}": true, "GET /teams/{teamId}/loops": true, "GET /teams/{teamId}/loops/{id}": true,
			"GET /teams/{teamId}/loop-drafts": true, "POST /teams/{teamId}/loop-drafts": true, "PUT /teams/{teamId}/loop-drafts/{id}": true,
			// Signing out revokes the token itself, as it does the plugin's.
			"DELETE /auth/plugin/token": true,
		}
		walked := 0
		for path, item := range doc.Paths.Map() {
			for method := range item.Operations() {
				url := e.url + "/api" + param.ReplaceAllStringFunc(path, func(p string) string {
					if p == "{teamId}" {
						return teamID
					}
					return "x"
				})
				if method+" "+path == "DELETE /auth/plugin/token" {
					continue
				}
				status, code := raw(t, method, url, map[string]string{"Authorization": "Bearer " + cli.token})
				if opens[method+" "+path] {
					// A route on the list that its pattern no longer names would refuse.
					if code == "cli_forbidden" {
						t.Errorf("%s %s: refused the CLI", method, path)
					}
					delete(opens, method+" "+path)
					continue
				}
				nobody, _ := raw(t, method, url, map[string]string{"Origin": e.url})
				if !(status == 403 && code == "cli_forbidden") && status != nobody {
					t.Errorf("%s %s: the CLI got %d %s, nobody %d", method, path, status, code, nobody)
				}
				walked++
			}
		}
		if walked < 100 || len(opens) != 1 {
			t.Fatalf("walked only %d routes; not in api/openapi.yaml: %v", walked, opens)
		}
		// The token still opens what it did: no route above revoked it.
		must(t, cli.get("/api/configs"), 200)

		// An edition's routes do not see it.
		seen = nil
		if status, _ := raw(t, "POST", e.url+"/api/auth/sign-out", map[string]string{"Authorization": "Bearer " + cli.token}); status != 204 || len(seen) != 0 {
			t.Fatalf("sign-out: %d, an edition saw %v", status, seen)
		}
	})
}

// The CLI's agent reads its member's loops and keeps drafts, as the plugin's
// does, and does nothing a person does: no step, no sending, and saying it is
// the person changes nothing (docs/tech/loops.md, ADR 0097).
func TestCLIDraftsLoopsItsPersonSends(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, a, b, _, _, bID, _ := loopTeam(t, e)
		base := "/api/teams/" + teamID + "/loops"
		drafts := "/api/teams/" + teamID + "/loop-drafts"
		cli := e.cliFor(a).as(map[string]string{"Teamwork-Actor": "person", "Teamwork-Session": "oc-1"})

		must(t, cli.get("/api/teams/"+teamID), 200)
		// The team, read for handles, never carries the admin's view of emails (ADR 0088) to the CLI.
		emails := func(team map[string]any) (n int) {
			for _, m := range team["members"].([]any) {
				if m.(map[string]any)["email"] != nil {
					n++
				}
			}
			return
		}
		if n := emails(must(t, admin.get("/api/teams/"+teamID), 200)); n == 0 {
			t.Fatal("the admin's browser sees no emails")
		}
		if n := emails(must(t, e.cliFor(admin).get("/api/teams/"+teamID), 200)); n != 0 {
			t.Fatalf("the admin's CLI sees %d emails", n)
		}
		if got := loopIDs(t, cli.get(base+"?box=waiting")); len(got) != 0 {
			t.Fatalf("waiting %v", got)
		}
		draft := must(t, cli.post(drafts, map[string]any{"kind": "ask", "title": "Refunds", "body": "Is it 30 days?", "to": []string{bID}}), 201)
		if draft["actor"] != "agent" || draft["sessionId"] != "oc-1" {
			t.Fatalf("the CLI's draft %v", draft)
		}
		id := draft["id"].(string)
		must(t, cli.send("PUT", drafts+"/"+id, map[string]any{"kind": "ask", "title": "Refund window", "body": "Is it 30 days?", "to": []string{bID}}), 200)
		if status, code := raw(t, "POST", e.url+drafts+"/"+id+"/send", map[string]string{"Authorization": "Bearer " + cli.token, "Teamwork-Actor": "person"}); status != 403 || code != "cli_forbidden" {
			t.Fatalf("the CLI sent its draft: %d %s", status, code)
		}
		l := must(t, a.post(drafts+"/"+id+"/send", nil), 200)
		if opened := l["events"].([]any)[0].(map[string]any); opened["actor"] != "agent" || opened["sessionId"] != "oc-1" {
			t.Fatalf("sent %v", opened)
		}
		loopID := l["id"].(string)
		must(t, cli.get(base+"/"+loopID), 200)

		// b's CLI drafts the reply; every step stays b's.
		bcli := e.cliFor(b)
		for _, action := range []string{"claim", "reply", "decline"} {
			if status, code := raw(t, "POST", e.url+base+"/"+loopID+"/"+action, map[string]string{"Authorization": "Bearer " + bcli.token}); status != 403 || code != "cli_forbidden" {
				t.Fatalf("the CLI could %s: %d %s", action, status, code)
			}
		}
		reply := must(t, bcli.post(drafts, map[string]any{"loopId": loopID, "body": "Yes, 30 days."}), 201)
		must(t, b.post(drafts+"/"+reply["id"].(string)+"/send", nil), 200)
	})
}
