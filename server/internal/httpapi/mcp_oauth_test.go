package httpapi_test

import (
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/config"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/httpapi"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// The OAuth server and /mcp (docs/adr/0108-mcp-over-oauth.md).

const mcpVerifier = "mcp-verifier-mcp-verifier-mcp-verifier-mcp-v"

// oauthForm posts a form to an OAuth endpoint.
func oauthForm(t *testing.T, e *env, form url.Values) (int, map[string]any) {
	t.Helper()
	res, err := http.PostForm(e.url+"/oauth/token", form)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var v map[string]any
	b, _ := io.ReadAll(res.Body)
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatalf("token endpoint: %d %s", res.StatusCode, b)
	}
	return res.StatusCode, v
}

// consent walks the consent page for b's person and answers the client's
// redirect address.
func consent(t *testing.T, b *browser, q url.Values, answer map[string]any) *url.URL {
	t.Helper()
	answer["query"] = q.Encode()
	back := must(t, b.post("/api/oauth/authorize", answer), 200)["redirect"].(string)
	u, err := url.Parse(back)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func authQuery(clientID, redirect, scope string, e *env) url.Values {
	return url.Values{"response_type": {"code"}, "client_id": {clientID}, "redirect_uri": {redirect},
		"code_challenge": {auth.ChallengeOf(mcpVerifier)}, "code_challenge_method": {"S256"}, "state": {"st-1"},
		"scope": {scope}, "resource": {e.url + "/mcp"}}
}

// rpc sends one JSON-RPC request to /mcp.
func rpc(t *testing.T, e *env, token, method string, params any) (int, map[string]any) {
	t.Helper()
	body, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
	req, _ := http.NewRequest("POST", e.url+"/mcp", strings.NewReader(string(body)))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var v map[string]any
	b, _ := io.ReadAll(res.Body)
	_ = json.Unmarshal(b, &v)
	if res.StatusCode == 401 && !strings.Contains(res.Header.Get("WWW-Authenticate"), `resource_metadata="`+e.url+`/.well-known/oauth-protected-resource/mcp"`) {
		t.Fatalf("401 without its challenge: %q", res.Header.Get("WWW-Authenticate"))
	}
	return res.StatusCode, v
}

// tool calls a tool and answers its text and whether it failed.
func tool(t *testing.T, e *env, token, name string, args map[string]any) (string, bool) {
	t.Helper()
	status, v := rpc(t, e, token, "tools/call", map[string]any{"name": name, "arguments": args})
	if status != 200 || v["result"] == nil {
		t.Fatalf("%s: %d %v", name, status, v)
	}
	r := v["result"].(map[string]any)
	return r["content"].([]any)[0].(map[string]any)["text"].(string), r["isError"].(bool)
}

func toolNames(t *testing.T, e *env, token string) []string {
	t.Helper()
	_, v := rpc(t, e, token, "tools/list", map[string]any{})
	var names []string
	for _, x := range v["result"].(map[string]any)["tools"].([]any) {
		names = append(names, x.(map[string]any)["name"].(string))
	}
	return names
}

// A connector that registers itself signs its person in through the consent
// page, gets only what the person let it reach, refreshes by rotation, and
// stops when its sign-in is revoked.
func mountState(s *httpapi.Server) {
	const base = "/api/teams/{teamId}/artifacts/{id}/state"
	for _, pattern := range []string{"GET " + base + ":dictionary", "GET " + base + "/{path...}", "POST " + base + ":query", "PUT " + base + "/{path...}"} {
		s.ArtifactStateRoute(pattern, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			who, err := s.AgentBearerIdentity(r.Context(), strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))
			if err != nil || who == nil || who.Client != "mcp" {
				http.Error(w, "refused", 403)
				return
			}
			body, _ := io.ReadAll(r.Body)
			json.NewEncoder(w).Encode(map[string]string{"request": r.PathValue("path") + ":" + r.URL.RawQuery + ":" + string(body)})
		}))
	}
}

func TestMCPRegisteredClient(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{mount: mountState})
		admin := e.admin("admin@mcp.test")
		teamA := must(t, admin.post("/api/teams", map[string]string{"name": "A"}), 201)["id"].(string)
		teamB := must(t, admin.post("/api/teams", map[string]string{"name": "B"}), 201)["id"].(string)

		// Discovery, from the 401 to both metadata documents.
		if status, _ := rpc(t, e, "", "initialize", map[string]any{}); status != 401 {
			t.Fatalf("unauthenticated /mcp: %d", status)
		}
		pr := must(t, do(t, http.DefaultClient, "GET", e.url+"/.well-known/oauth-protected-resource/mcp", nil, nil), 200)
		if pr["resource"] != e.url+"/mcp" || pr["authorization_servers"].([]any)[0] != e.url {
			t.Fatalf("protected resource: %v", pr)
		}
		as := must(t, do(t, http.DefaultClient, "GET", e.url+"/.well-known/oauth-authorization-server", nil, nil), 200)
		if as["token_endpoint"] != e.url+"/oauth/token" || as["client_id_metadata_document_supported"] != true {
			t.Fatalf("authorization server: %v", as)
		}

		// A browser-based client may call them from its own site.
		preflight, _ := http.NewRequest("OPTIONS", e.url+"/oauth/token", nil)
		if res, err := http.DefaultClient.Do(preflight); err != nil || res.StatusCode != 204 || res.Header.Get("Access-Control-Allow-Origin") != "*" {
			t.Fatalf("preflight: %v %v", res, err)
		}

		const redirect = "https://claude.ai/api/mcp/auth_callback"
		reg := must(t, do(t, http.DefaultClient, "POST", e.url+"/oauth/register",
			map[string]any{"client_name": "Claude", "redirect_uris": []string{redirect}, "token_endpoint_auth_method": "none"}, nil), 201)
		clientID := reg["client_id"].(string)
		if r := do(t, http.DefaultClient, "POST", e.url+"/oauth/register", map[string]any{"redirect_uris": []string{"javascript:alert(1)"}}, nil); r.status != 400 {
			t.Fatalf("a script address registered: %d", r.status)
		}

		// The consent page's request.
		q := authQuery(clientID, redirect, "teamwork:read teamwork:write", e)
		view := must(t, admin.get("/api/oauth/request?query="+url.QueryEscape(q.Encode())), 200)
		if view["client"].(map[string]any)["name"] != "Claude" || view["access"] != "write" || view["redirectHost"] != "claude.ai" {
			t.Fatalf("request: %v", view)
		}
		for name, bad := range map[string]url.Values{
			"invalid_redirect": authQuery(clientID, "https://evil.test/cb", "", e),
			"invalid_client":   authQuery("nobody", redirect, "", e),
			"invalid_target": func() url.Values {
				v := authQuery(clientID, redirect, "", e)
				v.Set("resource", "https://other.test/mcp")
				return v
			}(),
			"invalid_request": func() url.Values {
				v := authQuery(clientID, redirect, "", e)
				v.Set("code_challenge_method", "plain")
				return v
			}(),
		} {
			if r := admin.get("/api/oauth/request?query=" + url.QueryEscape(bad.Encode())); r.status != 400 || r.code() != name {
				t.Errorf("%s: %d %s", name, r.status, r.body)
			}
		}

		// Denied, the client hears so; a team the person is not in is refused.
		if back := consent(t, admin, q, map[string]any{"approve": false}); back.Query().Get("error") != "access_denied" || back.Query().Get("state") != "st-1" {
			t.Fatalf("denied: %v", back)
		}
		if r := admin.post("/api/oauth/authorize", map[string]any{"query": q.Encode(), "approve": true, "teams": []string{"elsewhere"}}); r.status != 400 || r.code() != "invalid_scope" {
			t.Fatalf("a team not the person's: %d %s", r.status, r.body)
		}

		// Allowed read-only, for team A.
		back := consent(t, admin, q, map[string]any{"approve": true, "access": "read", "teams": []string{teamA}})
		if back.Host != "claude.ai" || back.Query().Get("state") != "st-1" || back.Query().Get("iss") != e.url {
			t.Fatalf("allowed: %v", back)
		}
		code := back.Query().Get("code")
		redeem := url.Values{"grant_type": {"authorization_code"}, "code": {code}, "code_verifier": {mcpVerifier}, "client_id": {clientID}, "redirect_uri": {redirect}}
		if status, v := oauthForm(t, e, url.Values{"grant_type": {"authorization_code"}, "code": {code}, "code_verifier": {strings.Repeat("w", 43)}, "client_id": {clientID}}); status != 400 || v["error"] != "invalid_grant" {
			t.Fatalf("a wrong verifier: %d %v", status, v)
		}
		status, tokens := oauthForm(t, e, redeem)
		if status != 200 || tokens["scope"] != "teamwork:read" || tokens["token_type"] != "Bearer" {
			t.Fatalf("token: %d %v", status, tokens)
		}
		if status, v := oauthForm(t, e, redeem); status != 400 || v["error"] != "invalid_grant" {
			t.Fatalf("a code redeemed twice: %d %v", status, v)
		}
		access := tokens["access_token"].(string)

		// What it reaches: reads alone, in team A alone.
		if out, failed := tool(t, e, access, "team_status", map[string]any{"teamId": teamA}); failed || !strings.Contains(out, `"access":"read"`) {
			t.Fatal(out)
		}
		if status, v := rpc(t, e, access, "initialize", map[string]any{"protocolVersion": "2025-06-18"}); status != 200 || v["result"].(map[string]any)["protocolVersion"] != "2025-06-18" {
			t.Fatalf("initialize: %d %v", status, v)
		}
		names := strings.Join(toolNames(t, e, access), ",")
		if !strings.Contains(names, "artifact_state_get") || !strings.Contains(names, "artifact_state_query") || strings.Contains(names, "artifact_state_put") {
			t.Fatal(names)
		}
		args := map[string]any{"teamId": teamA, "artifactId": "page", "collection": "metrics"}
		if out, failed := tool(t, e, access, "artifact_state_query", args); failed || out != `{"artifactId":"page","request":"::{\"collection\":\"metrics\"}","teamId":"`+teamA+`","url":"`+e.url+`/teams/`+teamA+`/artifacts/page"}` {
			t.Fatal(out)
		}
		delete(args, "collection")
		args["teamId"] = teamB
		if _, failed := tool(t, e, access, "artifact_state_dictionary", args); !failed {
			t.Fatal("read another team")
		}
		if _, failed := tool(t, e, access, "artifact_state_put", map[string]any{"teamId": teamA, "artifactId": "page", "path": "a/b", "version": 1, "rev": 0, "data": map[string]any{}}); !failed {
			t.Fatal("read grant wrote state")
		}
		for _, name := range []string{"knowledge_create", "knowledge_update", "knowledge_rename", "artifact_create", "artifact_update", "loop_draft_request", "loop_draft_reply"} {
			if strings.Contains(names, name) {
				t.Fatalf("read-only grant advertises %s", name)
			}
		}
		if !strings.Contains(names, "knowledge_read") || !strings.Contains(names, "artifact_state_dictionary") {
			t.Fatalf("a read-only client's tools: %s", names)
		}
		if out, failed := tool(t, e, access, "team_list", nil); failed || !strings.Contains(out, e.url+"/teams/"+teamA+"/home") || strings.Contains(out, teamB) {
			t.Fatalf("team_list: %s", out)
		}
		if _, failed := tool(t, e, access, "knowledge_tree", map[string]any{"teamId": teamA}); failed {
			t.Fatal("team A's knowledge refused")
		}
		if out, failed := tool(t, e, access, "knowledge_tree", map[string]any{"teamId": teamB}); !failed || !strings.Contains(out, "team_not_found") {
			t.Fatalf("team B's knowledge: %s", out)
		}
		if out, failed := tool(t, e, access, "knowledge_create", map[string]any{"teamId": teamA, "spaceId": "x", "title": "T", "text": "t"}); !failed || !strings.Contains(out, "cli_forbidden") {
			t.Fatalf("a read-only client wrote: %s", out)
		}
		// Its token opens nothing else of the API.
		if r := do(t, http.DefaultClient, "GET", e.url+"/api/profile", nil, map[string]string{"Authorization": "Bearer " + access}); r.status != 403 {
			t.Fatalf("profile: %d", r.status)
		}

		// The devices page names it.
		var grantID string
		for _, g := range grantsOf(t, admin.get("/api/grants")) {
			if g["client"] == "mcp" {
				grantID = g["id"].(string)
				teams := g["teams"].([]any)
				if g["device"] != "Claude" || g["access"] != "read" || len(teams) != 1 || teams[0].(map[string]any)["name"] != "A" {
					t.Fatalf("grant: %v", g)
				}
			}
		}
		if grantID == "" {
			t.Fatal("no MCP grant listed")
		}

		// Refresh rotates: the one spent opens nothing after.
		refresh := url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tokens["refresh_token"].(string)}, "client_id": {clientID}}
		status, next := oauthForm(t, e, refresh)
		if status != 200 || next["refresh_token"] == tokens["refresh_token"] {
			t.Fatalf("refresh: %d %v", status, next)
		}
		if status, v := oauthForm(t, e, refresh); status != 400 || v["error"] != "invalid_grant" {
			t.Fatalf("a refresh token spent twice: %d %v", status, v)
		}
		if status, v := oauthForm(t, e, url.Values{"grant_type": {"refresh_token"}, "refresh_token": {next["refresh_token"].(string)}, "client_id": {"another"}}); status != 400 || v["error"] != "invalid_grant" {
			t.Fatalf("another client's refresh: %d %v", status, v)
		}
		if _, failed := tool(t, e, next["access_token"].(string), "team_list", nil); failed {
			t.Fatal("the refreshed token refused")
		}

		// Revoked, neither its token nor its refresh opens.
		must(t, admin.send("DELETE", "/api/grants/"+grantID, nil), 204)
		if status, _ := rpc(t, e, next["access_token"].(string), "tools/list", map[string]any{}); status != 401 {
			t.Fatalf("a revoked token: %d", status)
		}
		if status, _ := oauthForm(t, e, url.Values{"grant_type": {"refresh_token"}, "refresh_token": {next["refresh_token"].(string)}, "client_id": {clientID}}); status != 400 {
			t.Fatalf("a revoked refresh: %d", status)
		}

		// A client that asked for reads alone cannot be given writes.
		readOnly := authQuery(clientID, redirect, "teamwork:read", e)
		if r := admin.post("/api/oauth/authorize", map[string]any{"query": readOnly.Encode(), "approve": true, "access": "write"}); r.status != 400 || r.code() != "invalid_scope" {
			t.Fatalf("more than asked: %d %s", r.status, r.body)
		}
	})
}

// A client that names itself by a metadata document, with a loopback
// listener on any port, gets every team and writes.
func TestMCPMetadataDocumentClient(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		var docURL string
		docs := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			self := "https://" + r.Host + r.URL.Path
			switch r.URL.Path {
			case "/chatgpt.json":
				// ChatGPT's shape: it prefers private_key_jwt, lists none as
				// supported and carries its keys.
				json.NewEncoder(w).Encode(map[string]any{"client_id": self, "client_name": "ChatGPT", "redirect_uris": []string{"https://chatgpt.test/redirect"},
					"token_endpoint_auth_method": "private_key_jwt", "token_endpoint_auth_methods_supported": []string{"none", "private_key_jwt"},
					"jwks": map[string]any{"keys": []any{map[string]any{"kty": "RSA", "n": strings.Repeat("A", 6000), "e": "AQAB"}}}})
			case "/secret.json":
				json.NewEncoder(w).Encode(map[string]any{"client_id": self, "redirect_uris": []string{"https://chatgpt.test/redirect"},
					"token_endpoint_auth_method": "private_key_jwt"})
			default:
				json.NewEncoder(w).Encode(map[string]any{"client_id": docURL, "client_name": "Code", "redirect_uris": []string{"http://127.0.0.1/callback"}, "token_endpoint_auth_method": "none"})
			}
		}))
		t.Cleanup(docs.Close)
		docURL = docs.URL + "/client.json"
		trust := x509.NewCertPool()
		trust.AddCert(docs.Certificate())
		e := start(t, d, options{allowPrivate: true, trust: trust, mount: mountState})
		admin := e.admin("admin@cimd.test")
		teamID := must(t, admin.post("/api/teams", map[string]string{"name": "A"}), 201)["id"].(string)
		space := must(t, admin.post("/api/teams/"+teamID+"/knowledge/spaces", map[string]string{"name": "Runbooks"}), 201)["id"].(string)

		const listener = "http://127.0.0.1:53682/callback"
		q := authQuery(docURL, listener, "", e)
		view := must(t, admin.get("/api/oauth/request?query="+url.QueryEscape(q.Encode())), 200)
		if c := view["client"].(map[string]any); c["name"] != "Code" || c["host"] != "127.0.0.1" {
			t.Fatalf("request: %v", view)
		}
		back := consent(t, admin, q, map[string]any{"approve": true})
		if back.Host != "127.0.0.1:53682" {
			t.Fatalf("sent to %v", back)
		}
		status, tokens := oauthForm(t, e, url.Values{"grant_type": {"authorization_code"}, "code": {back.Query().Get("code")}, "code_verifier": {mcpVerifier}, "client_id": {docURL}})
		if status != 200 || tokens["scope"] != "teamwork:read teamwork:write" {
			t.Fatalf("token: %d %v", status, tokens)
		}
		access := tokens["access_token"].(string)
		available := strings.Join(toolNames(t, e, access), ",")
		for _, name := range []string{"artifact_create", "artifact_update", "loop_draft_request", "loop_draft_reply", "knowledge_create", "knowledge_update"} {
			if !strings.Contains(available, name) {
				t.Fatalf("missing write tool %s", name)
			}
		}
		if out, failed := tool(t, e, access, "artifact_state_put", map[string]any{"teamId": teamID, "artifactId": "page", "path": "metrics/today", "version": 2, "rev": 0, "data": map[string]any{"amount": 9007199254740993}}); failed || out != `{"artifactId":"page","request":"metrics/today:version=2:{\"data\":{\"amount\":9007199254740993},\"rev\":0}","teamId":"`+teamID+`","url":"`+e.url+`/teams/`+teamID+`/artifacts/page","version":2}` {
			t.Fatal(out)
		}
		// Every input schema is one a strict client accepts: ChatGPT refuses
		// the whole list over a null, or a required field with no property.
		_, list := rpc(t, e, access, "tools/list", map[string]any{})
		for _, x := range list["result"].(map[string]any)["tools"].([]any) {
			schema := x.(map[string]any)["inputSchema"].(map[string]any)
			if raw, _ := json.Marshal(schema); strings.Contains(string(raw), "null") {
				t.Fatalf("a null in %v: %s", x.(map[string]any)["name"], raw)
			}
			props := schema["properties"].(map[string]any)
			if req, ok := schema["required"]; ok {
				for _, name := range req.([]any) {
					if props[name.(string)] == nil {
						t.Fatalf("%v requires %v, which it does not describe", x.(map[string]any)["name"], name)
					}
				}
			}
		}
		base := e.url + "/teams/" + teamID
		call := func(name string, args map[string]any) map[string]any {
			t.Helper()
			args["teamId"] = teamID
			out, failed := tool(t, e, access, name, args)
			var obj map[string]any
			if failed || json.Unmarshal([]byte(out), &obj) != nil || obj["url"] == nil || obj["teamId"] != teamID {
				t.Fatalf("%s: %s", name, out)
			}
			return obj
		}
		check := func(obj map[string]any, path string) {
			t.Helper()
			if obj["url"] != base+path {
				t.Fatalf("want %s, got %v", path, obj)
			}
		}
		first := func(obj map[string]any, key string) map[string]any {
			t.Helper()
			rows, _ := obj[key].([]any)
			if len(rows) == 0 {
				t.Fatalf("missing %s in %v", key, obj)
			}
			return rows[0].(map[string]any)
		}
		info := call("team_status", map[string]any{})
		check(info, "/home")
		members := call("team_members", map[string]any{})
		check(members, "/home")
		if info["members"] != nil || members["members"] == nil || members["capabilities"] != nil {
			t.Fatal("team tools must return distinct views")
		}
		flags := info["capabilities"].(map[string]any)
		if info["edition"] != "community" || info["access"] != "write" || flags["knowledge"] != true || flags["cloudDsh"] != false || flags["assistant"] != false || len(flags) != 7 {
			t.Fatal(info)
		}
		if shared := call("artifact_list", map[string]any{"list": "shared"}); shared["list"] != "shared" {
			t.Fatal(shared)
		}
		doc := call("knowledge_create", map[string]any{"spaceId": space, "title": "Deploys", "text": "v1"})
		if doc["actor"] != "agent" || doc["state"] != "accepted" {
			t.Fatal(doc)
		}
		docID := doc["documentId"].(string)
		docPath := "/knowledge/" + docID
		if page := call("knowledge_search", map[string]any{"query": "Deploys", "before": docID}); page["total"] != float64(1) || page["next"] != nil || len(page["results"].([]any)) != 0 {
			t.Fatal(page)
		}
		check(doc, docPath)
		check(call("knowledge_update", map[string]any{"documentId": docID, "baseVersion": 1, "text": "v2"}), docPath)
		pending := call("knowledge_create", map[string]any{"spaceId": space, "title": "Review", "text": "draft", "reviewOnly": true})
		if pending["state"] != "pending" {
			t.Fatal(pending)
		}
		check(pending, "/knowledge/proposals/"+pending["id"].(string))
		check(call("knowledge_read", map[string]any{"documentId": docID, "version": 1}), docPath+"?version=1")
		check(first(call("knowledge_search", map[string]any{"query": "Deploys"}), "results"), docPath)
		root := first(call("knowledge_tree", map[string]any{}), "spaces")
		check(root, "/knowledge/spaces/"+space)
		check(first(root, "documents"), docPath)
		renamed := call("knowledge_rename", map[string]any{"documentId": docID, "title": "Release notes"})
		check(renamed, docPath)
		if renamed["title"] != "Release notes" || renamed["text"] != "v2" || renamed["currentVersion"] != float64(2) {
			t.Fatal(renamed)
		}
		page := call("artifact_create", map[string]any{"title": "Chart", "kind": "html", "files": []any{map[string]any{"path": "index.html", "content": "<h1>hi</h1>"}}})
		pagePath := "/artifacts/" + page["id"].(string)
		check(page, pagePath)
		check(call("artifact_update", map[string]any{"artifactId": page["id"], "baseVersion": 1, "title": "Chart", "kind": "html", "files": []any{map[string]any{"path": "index.html", "content": "<h1>updated</h1>"}}}), pagePath)
		check(call("artifact_read", map[string]any{"artifactId": page["id"]}), pagePath)
		check(first(call("artifact_list", map[string]any{}), "artifacts"), pagePath)
		draft := call("loop_draft_request", map[string]any{"title": "Review", "body": "Please look", "everyone": true})
		draftPath := "/loops/drafts/" + draft["id"].(string)
		check(draft, draftPath)
		check(first(call("loop_draft_list", map[string]any{}), "drafts"), draftPath)

		// A document that does not name itself is no client.
		if r := admin.get("/api/oauth/request?query=" + url.QueryEscape(authQuery(docs.URL+"/other.json", listener, "", e).Encode())); r.status != 400 || r.code() != "invalid_client" {
			t.Fatalf("a document naming another client: %d %s", r.status, r.body)
		}
		// Nor is one that can only authenticate with a key.
		if r := admin.get("/api/oauth/request?query=" + url.QueryEscape(authQuery(docs.URL+"/secret.json", "https://chatgpt.test/redirect", "", e).Encode())); r.status != 400 || r.code() != "invalid_client" {
			t.Fatalf("a private_key_jwt-only client: %d %s", r.status, r.body)
		}

		// ChatGPT's document is accepted, and its token request may name
		// it only in a client_assertion.
		gpt := docs.URL + "/chatgpt.json"
		q = authQuery(gpt, "https://chatgpt.test/redirect", "", e)
		if c := must(t, admin.get("/api/oauth/request?query="+url.QueryEscape(q.Encode())), 200)["client"].(map[string]any); c["name"] != "ChatGPT" {
			t.Fatalf("chatgpt request: %v", c)
		}
		back = consent(t, admin, q, map[string]any{"approve": true})
		assertion := func(sub string) string {
			enc := base64.RawURLEncoding.EncodeToString
			return enc([]byte(`{"alg":"RS256"}`)) + "." + enc([]byte(`{"iss":"`+sub+`","sub":"`+sub+`"}`)) + ".c2ln"
		}
		form := url.Values{"grant_type": {"authorization_code"}, "code": {back.Query().Get("code")}, "code_verifier": {mcpVerifier},
			"redirect_uri": {"https://chatgpt.test/redirect"}, "client_assertion_type": {"urn:ietf:params:oauth:client-assertion-type:jwt-bearer"}}
		form.Set("client_assertion", assertion(gpt))
		form.Set("client_id", docURL)
		if status, out := oauthForm(t, e, form); status != 401 || out["error"] != "invalid_client" {
			t.Fatalf("an assertion naming another client: %d %v", status, out)
		}
		form.Del("client_id")
		if status, out := oauthForm(t, e, form); status != 200 || out["access_token"] == nil {
			t.Fatalf("chatgpt token: %d %v", status, out)
		}
	})
}

// The CLI's sign-in takes the same scope (ADR 0108).
func TestCLIScope(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		admin := e.admin("admin@scope.test")
		teamA := must(t, admin.post("/api/teams", map[string]string{"name": "A"}), 201)["id"].(string)
		teamB := must(t, admin.post("/api/teams", map[string]string{"name": "B"}), 201)["id"].(string)
		space := must(t, admin.post("/api/teams/"+teamA+"/knowledge/spaces", map[string]string{"name": "S"}), 201)["id"].(string)

		verifier := strings.Repeat("s", 43)
		if r := admin.post("/api/auth/plugin/code", map[string]any{"challenge": auth.ChallengeOf(verifier), "access": "read"}); r.status != 400 {
			t.Fatalf("a scope for the plugin: %d", r.status)
		}
		code := must(t, admin.post("/api/auth/plugin/code", map[string]any{"challenge": auth.ChallengeOf(verifier), "client": "cli", "access": "read", "teams": []string{teamA}}), 200)["code"].(string)
		tok := must(t, do(t, http.DefaultClient, "POST", e.url+"/api/auth/plugin/token", map[string]string{"code": code, "verifier": verifier}, nil), 200)
		cli := &plugin{e: e, token: tok["token"].(string)}

		refused(t, "read-only rename", cli.send("PATCH", "/api/teams/"+teamA+"/knowledge/documents/doc", map[string]string{"title": "Changed"}), 403, "cli_forbidden")
		snap := must(t, cli.get("/api/configs"), 200)
		if teams := snap["teams"].([]any); len(teams) != 1 || teams[0].(map[string]any)["teamId"] != teamA {
			t.Fatalf("configs: %v", snap["teams"])
		}
		must(t, cli.get("/api/teams/"+teamA+"/knowledge"), 200)
		if r := cli.get("/api/teams/" + teamB + "/knowledge"); r.status != 404 {
			t.Fatalf("team B: %d", r.status)
		}
		if r := cli.post("/api/teams/"+teamA+"/knowledge/proposals", map[string]any{"spaceId": space, "title": "T", "text": "t"}); r.status != 403 || r.code() != "cli_forbidden" {
			t.Fatalf("a read-only CLI wrote: %d %s", r.status, r.body)
		}
		if r := admin.post("/api/auth/plugin/code", map[string]any{"challenge": auth.ChallengeOf(verifier), "client": "cli", "teams": []string{"elsewhere"}}); r.status != 400 || r.code() != "invalid_scope" {
			t.Fatalf("a team not the person's: %d %s", r.status, r.body)
		}
	})
}

// A client given APP_URL's twin is told of the twin's /mcp, since it checks
// that the resource is the address it was given (RFC 9728 §3.3), and either
// name is a resource it may ask a token for.
func TestMCPResourceOnTheTwin(t *testing.T) {
	h := (&httpapi.Server{Config: config.Config{AppURL: "https://www.dshteamwork.com"}}).Handler()
	get := func(host string) (resource, challenge string) {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", "https://"+host+"/.well-known/oauth-protected-resource/mcp", nil))
		var doc map[string]any
		if w.Code != 200 || json.NewDecoder(w.Body).Decode(&doc) != nil {
			t.Fatalf("%s: %d %s", host, w.Code, w.Body)
		}
		w = httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("POST", "https://"+host+"/mcp", strings.NewReader("{}")))
		if w.Code != 401 {
			t.Fatalf("%s /mcp: %d", host, w.Code)
		}
		return doc["resource"].(string), w.Header().Get("WWW-Authenticate")
	}
	if res, ch := get("dshteamwork.com"); res != "https://dshteamwork.com/mcp" || !strings.Contains(ch, `"https://dshteamwork.com/.well-known/oauth-protected-resource/mcp"`) {
		t.Fatalf("the twin: %s %s", res, ch)
	}
	if res, ch := get("www.dshteamwork.com"); res != "https://www.dshteamwork.com/mcp" || !strings.Contains(ch, `"https://www.dshteamwork.com/.well-known/`) {
		t.Fatalf("APP_URL: %s %s", res, ch)
	}
	for res, ok := range map[string]bool{"https://www.dshteamwork.com/mcp": true, "https://dshteamwork.com/mcp/": true, "https://evil.example/mcp": false, "https://dshteamwork.com/": false} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest("POST", "https://www.dshteamwork.com/oauth/token", strings.NewReader(url.Values{"client_id": {"x"}, "resource": {res}, "grant_type": {"none"}}.Encode()))
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		h.ServeHTTP(w, r)
		if got := !strings.Contains(w.Body.String(), "invalid_target"); got != ok {
			t.Fatalf("%s: %s", res, w.Body)
		}
	}
}
