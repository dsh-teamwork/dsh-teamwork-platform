package httpapi_test

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// upstream is a provider whose answer each test chooses, recording the
// requests that reached it.
type upstream struct {
	*httptest.Server
	mu     sync.Mutex
	auths  []string
	bodies [][]byte
	paths  []string
}

func newUpstream(t *testing.T, h http.HandlerFunc) *upstream {
	u := &upstream{}
	u.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		u.mu.Lock()
		u.auths, u.bodies, u.paths = append(u.auths, r.Header.Get("Authorization")), append(u.bodies, b), append(u.paths, r.Method+" "+r.URL.Path)
		u.mu.Unlock()
		h(w, r)
	}))
	t.Cleanup(u.Close)
	return u
}

func (u *upstream) hits() int {
	u.mu.Lock()
	defer u.mu.Unlock()
	return len(u.auths)
}

func answerJSON(w http.ResponseWriter, body string) {
	w.Header().Set("Content-Type", "application/json")
	io.WriteString(w, body)
}

// stubTeam is a team whose provider "stub" is u, called with key, and a
// model calling it.
func stubTeam(t *testing.T, b *browser, u *upstream, key string) (teamID, modelID string) {
	t.Helper()
	teamID = newTeam(t, b, "Team")
	must(t, b.post("/api/teams/"+teamID+"/providers", map[string]string{"name": "stub", "baseUrl": u.URL, "apiKey": key}), 201)
	modelID = must(t, b.post("/api/teams/"+teamID+"/configs", map[string]any{
		"kind": "model", "name": "Stub", "data": map[string]any{"provider": "stub", "model": "stub-model"},
	}), 201)["id"].(string)
	price(t, b, teamID, modelID)
	return teamID, modelID
}

func call(p *plugin, configID string, stream bool) response {
	return chat(p, configID, map[string]any{"stream": stream, "messages": []any{map[string]string{"role": "user", "content": "hi"}}})
}

// route is where the plugin sends a configuration and what it names as the
// model (ADR 0080): its team's gateway path and its model id, read from the
// caller's own snapshot. A configuration the caller does not see goes to a
// team it is not in, under its configuration id.
func route(p *plugin, configID string) (path, model string) {
	var snap struct {
		Teams []struct {
			TeamID  string `json:"teamId"`
			Configs []struct {
				ID, ModelID string
			} `json:"configs"`
		} `json:"teams"`
	}
	_ = json.Unmarshal(p.get("/api/configs").body, &snap)
	for _, team := range snap.Teams {
		for _, c := range team.Configs {
			if c.ID == configID {
				return "/api/llm/teams/" + team.TeamID + "/chat/completions", cmp.Or(c.ModelID, configID)
			}
		}
	}
	return "/api/llm/teams/not-a-member/chat/completions", configID
}

// chat posts body to the gateway for a configuration, as the plugin does.
func chat(p *plugin, configID string, body map[string]any) response {
	path, model := route(p, configID)
	body["model"] = model
	return p.post(path, body)
}

// A caller may ask only for an effort the model's configuration publishes.
func TestGatewayForwardsOnlyThePublishedEfforts(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"choices":[]}`) })
		admin := e.admin("a@x.io")
		teamID, plain := stubTeam(t, admin, u, "sk-team")
		thinking := must(t, admin.post("/api/teams/"+teamID+"/configs", map[string]any{
			"kind": "model", "name": "Thinking", "data": map[string]any{"provider": "stub", "model": "stub-model", "reasoningEfforts": []string{"low", "high"}},
		}), 201)["id"].(string)
		price(t, admin, teamID, thinking)
		p := e.pluginFor(admin)
		ask := func(model string, effort any) response {
			return chat(p, model, map[string]any{"reasoning_effort": effort,
				"messages": []any{map[string]string{"role": "user", "content": "hi"}}})
		}

		must(t, ask(thinking, "high"), 200)
		if u.hits() != 1 || !strings.Contains(string(u.bodies[0]), `"reasoning_effort":"high"`) {
			t.Fatalf("published effort not forwarded: %s", u.bodies)
		}
		for _, refused := range []struct {
			model  string
			effort any
		}{{thinking, "max"}, {thinking, 1}, {plain, "low"}} {
			must(t, ask(refused.model, refused.effort), 400)
		}
		if u.hits() != 1 {
			t.Fatalf("a refused effort reached the upstream: %d calls", u.hits())
		}
	})
}

// A model's output capability limits explicit requests without becoming their default.
func TestGatewayOutputCapabilityIsNotARequestDefault(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"choices":[]}`) })
		admin := e.admin("a@x.io")
		teamID := newTeam(t, admin, "Team")
		must(t, admin.post("/api/teams/"+teamID+"/providers", map[string]string{"name": "stub", "baseUrl": u.URL, "apiKey": "sk-team"}), 201)
		modelID := must(t, admin.post("/api/teams/"+teamID+"/configs", map[string]any{
			"kind": "model", "name": "Kimi", "data": map[string]any{
				"provider": "stub", "model": "kimi-k3.1-pro", "contextWindow": 1048576, "maxTokens": 1048576,
			},
		}), 201)["id"].(string)
		price(t, admin, teamID, modelID)
		p := e.pluginFor(admin)
		ask := func(maxTokens any) response {
			body := map[string]any{"messages": []any{map[string]string{"role": "user", "content": "hi"}}}
			if maxTokens != nil {
				body["max_tokens"] = maxTokens
			}
			return chat(p, modelID, body)
		}

		must(t, ask(nil), 200)
		if u.hits() != 1 || strings.Contains(string(u.bodies[0]), `"max_tokens"`) || strings.Contains(string(u.bodies[0]), `"max_completion_tokens"`) {
			t.Fatalf("the model capability became a request default: %s", u.bodies[0])
		}
		must(t, ask(65536), 200)
		if u.hits() != 2 || !strings.Contains(string(u.bodies[1]), `"max_tokens":65536`) {
			t.Fatalf("an explicit output cap was not forwarded: %s", u.bodies[1])
		}
		before := u.hits()
		refused(t, "an output above the model's capability", ask(1048577), 400, "max_tokens_exceeds_context")
		if u.hits() != before {
			t.Fatal("a refused output cap reached the provider")
		}
	})
}

// An upstream failure is answered with a code, never with its body.
func TestGatewayUpstreamFailures(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		var mode string
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) {
			switch mode {
			case "500":
				w.WriteHeader(500)
				io.WriteString(w, "upstream-secret-detail")
			case "429":
				w.Header().Set("Retry-After", "30")
				w.WriteHeader(429)
				io.WriteString(w, "upstream-secret-detail")
			case "json":
				answerJSON(w, `{"detail":"upstream-secret-detail"}`)
			}
		})
		admin := e.admin("a@x.io")
		_, modelID := stubTeam(t, admin, u, "sk-key")
		p := e.pluginFor(admin)

		mode = "500"
		r := call(p, modelID, false)
		refused(t, "an upstream 500", r, 502, "upstream_unavailable")
		if strings.Contains(string(r.body), "upstream-secret-detail") {
			t.Fatalf("the upstream body reached the caller: %s", r.body)
		}
		mode = "429"
		r = call(p, modelID, false)
		refused(t, "an upstream 429", r, 429, "upstream_rate_limited")
		if strings.Contains(string(r.body), "upstream-secret-detail") {
			t.Fatalf("the upstream body reached the caller: %s", r.body)
		}
		mode = "json"
		r = call(p, modelID, true)
		refused(t, "a JSON answer to a stream request", r, 502, "upstream_unavailable")
		if strings.Contains(string(r.body), "upstream-secret-detail") {
			t.Fatalf("the upstream body reached the caller: %s", r.body)
		}
		if u.hits() != 3 {
			t.Fatalf("%d calls reached upstream", u.hits())
		}
	})
}

// Only a model is a route: a preset's id is refused like a missing one, and
// nothing is called (ADR 0079).
func TestGatewayRefusesAPresetID(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"choices":[]}`) })
		admin := e.admin("a@x.io")
		teamA, _ := stubTeam(t, admin, u, "sk-a")
		preset := must(t, admin.post("/api/teams/"+teamA+"/configs", map[string]any{"kind": "preset", "name": "Review", "data": map[string]any{}}), 201)["id"].(string)
		refused(t, "a preset's id as the model", call(e.pluginFor(admin), preset, false), 403, "model_forbidden")
		if u.hits() != 0 {
			t.Fatal("upstream was called for a preset's id")
		}
	})
}

// A model's id is the upstream model's own name, -2 after one the team already
// has, and an admin's rename unless another model holds it; the gateway finds
// a model by that id in the team the path names, and in no other (ADR 0080).
func TestGatewayFindsAModelByItsIDInThePathsTeam(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"choices":[]}`) })
		admin := e.admin("a@x.io")
		teamA, first := stubTeam(t, admin, u, "sk-a")
		configs := "/api/teams/" + teamA + "/configs"
		second := must(t, admin.post(configs, map[string]any{"kind": "model", "name": "Again", "data": map[string]any{"provider": "stub", "model": "vendor/stub-model"}}), 201)
		named := must(t, admin.post(configs, map[string]any{"kind": "model", "name": "Named", "modelId": "my.model:v1", "data": map[string]any{"provider": "stub", "model": "x"}}), 201)
		ids := map[string]string{}
		for _, c := range jsonArray(t, admin.get(configs)) {
			row := c.(map[string]any)
			if row["kind"] == "model" {
				ids[row["id"].(string)] = row["modelId"].(string)
			}
		}
		if ids[first] != "stub-model" || ids[second["id"].(string)] != "stub-model-2" || ids[named["id"].(string)] != "my.model:v1" {
			t.Fatalf("model ids: %v", ids)
		}
		refused(t, "a model id another model holds", admin.send("PATCH", configs+"/"+named["id"].(string), map[string]any{
			"kind": "model", "name": "Named", "modelId": "stub-model", "version": 1, "data": map[string]any{"provider": "stub", "model": "x"}}), 409, "model_id_taken")
		refused(t, "a model id of another shape", admin.post(configs, map[string]any{"kind": "model", "name": "Bad", "modelId": "a b", "data": map[string]any{"provider": "stub", "model": "x"}}), 400, "invalid_request")

		p := e.pluginFor(admin)
		path := "/api/llm/teams/" + teamA + "/chat/completions"
		body := func(model string) map[string]any {
			return map[string]any{"model": model, "messages": []any{map[string]string{"role": "user", "content": "hi"}}}
		}
		must(t, p.post(path, body("stub-model")), 200)
		refused(t, "a configuration id as the model", p.post(path, body(first)), 403, "model_forbidden")

		// Another team with a model of the same id: each path reaches its own.
		other, _ := e.person("b@x.io")
		teamB, _ := stubTeam(t, other, u, "sk-b")
		before := u.hits()
		refused(t, "a team the caller is not in", p.post("/api/llm/teams/"+teamB+"/chat/completions", body("stub-model")), 403, "model_forbidden")
		must(t, e.pluginFor(other).post("/api/llm/teams/"+teamB+"/chat/completions", body("stub-model")), 200)
		if u.hits() != before+1 || u.auths[len(u.auths)-1] != "Bearer sk-b" {
			t.Fatalf("calls: %d, keys %v", u.hits()-before, u.auths)
		}
	})
}

// Two teams each with a provider named "stub": each call reaches only its
// own team's address, with the key sealed for that team.
func TestGatewayCallsOnlyTheTeamsOwnProvider(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		ok := func(w http.ResponseWriter, r *http.Request) { answerJSON(w, `{"choices":[]}`) }
		ua, ub := newUpstream(t, ok), newUpstream(t, ok)
		a := e.admin("a@x.io")
		b, _ := e.person("b@x.io")
		_, modelA := stubTeam(t, a, ua, "sk-team-a")
		_, modelB := stubTeam(t, b, ub, "sk-team-b")

		must(t, call(e.pluginFor(a), modelA, false), 200)
		if ua.hits() != 1 || ub.hits() != 0 || ua.auths[0] != "Bearer sk-team-a" {
			t.Fatalf("team A's call: A got %v, B got %v", ua.auths, ub.auths)
		}
		must(t, call(e.pluginFor(b), modelB, false), 200)
		if ua.hits() != 1 || ub.hits() != 1 || ub.auths[0] != "Bearer sk-team-b" {
			t.Fatalf("team B's call: A got %v, B got %v", ua.auths, ub.auths)
		}
	})
}

// The address rule as a provider is saved, by what its host resolves to.
func TestProviderAddressRuleByResolution(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		lookup := func(ctx context.Context, host string) ([]netip.Addr, error) {
			switch host {
			case "public.example":
				return []netip.Addr{netip.MustParseAddr("93.184.216.34")}, nil
			case "private.example":
				return []netip.Addr{netip.MustParseAddr("10.0.0.1")}, nil
			case "mixed.example":
				return []netip.Addr{netip.MustParseAddr("93.184.216.34"), netip.MustParseAddr("10.0.0.1")}, nil
			}
			return nil, errors.New("no such host")
		}
		save := func(e *env, b *browser, teamID, url string) response {
			return b.post("/api/teams/"+teamID+"/providers", map[string]string{"name": "p" + url[len(url)-8:], "baseUrl": url, "apiKey": "k"})
		}

		strict := start(t, d, options{lookup: lookup})
		sa := strict.admin("a@x.io")
		st := newTeam(t, sa, "Strict")
		must(t, save(strict, sa, st, "https://public.example/v1"), 201)
		// Each refusal says why, so an admin knows what to change.
		for url, code := range map[string]string{
			"http://127.0.0.1/v1":        "provider_address_private",
			"http://public.example/v1":   "provider_address_plain_http",
			"https://private.example/v1": "provider_address_private",
			"https://mixed.example/v1":   "provider_address_private",
			"https://nowhere.example/v1": "provider_address_unresolved",
		} {
			refused(t, "strict "+url, save(strict, sa, st, url), 400, code)
		}

		open := start(t, testdb.New(t, d.Name), options{allowPrivate: true, lookup: lookup})
		oa := open.admin("a@x.io")
		ot := newTeam(t, oa, "Open")
		must(t, save(open, oa, ot, "http://private.example/v1"), 201)
		for url, code := range map[string]string{
			"http://public.example/v1":   "provider_address_plain_http",
			"http://mixed.example/v1":    "provider_address_plain_http",
			"https://nowhere.example/v1": "provider_address_unresolved",
		} {
			refused(t, "open "+url, save(open, oa, ot, url), 400, code)
		}
	})
}

func TestModelCatalog(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{allowPrivate: true})
		var answer func(w http.ResponseWriter)
		u := newUpstream(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != "GET" || r.URL.Path != "/models" {
				w.WriteHeader(404)
				return
			}
			answer(w)
		})
		admin := e.admin("a@x.io")
		teamID, _ := stubTeam(t, admin, u, "sk-catalog")
		catalog := "/api/teams/" + teamID + "/model-catalog"

		t.Run("reports only the limits the provider states", func(t *testing.T) {
			answer = func(w http.ResponseWriter) {
				answerJSON(w, `{"object":"list","data":[
					{"id":"kimi","display_name":"Kimi","context_length":1048576,"apiKey":"secret-key","owned_by":"someone","pricing":{"prompt":"1"}},
					{"id":"other","limit":{"context":128000,"output":8192}},
					{"id":"third","context_window":32000,"max_completion_tokens":4000},
					{"id":"fourth","max_output_tokens":100}
				]}`)
			}
			r := admin.get(catalog + "?provider=stub")
			var got struct {
				Provider string           `json:"provider"`
				Models   []map[string]any `json:"models"`
			}
			if r.status != 200 || json.Unmarshal(r.body, &got) != nil {
				t.Fatalf("catalog: %d %s", r.status, r.body)
			}
			want := []map[string]any{
				{"id": "kimi", "name": "Kimi", "contextWindow": float64(1048576)},
				{"id": "other", "name": "other", "contextWindow": float64(128000), "maxTokens": float64(8192)},
				{"id": "third", "name": "third", "contextWindow": float64(32000), "maxTokens": float64(4000)},
				{"id": "fourth", "name": "fourth", "maxTokens": float64(100)},
			}
			wb, _ := json.Marshal(want)
			gb, _ := json.Marshal(got.Models)
			if got.Provider != "stub" || string(wb) != string(gb) {
				t.Fatalf("catalog %s\nwant %s", r.body, wb)
			}
			for _, leak := range []string{"secret-key", "owned_by", "someone", "pricing", "sk-catalog"} {
				if strings.Contains(string(r.body), leak) {
					t.Fatalf("%q reached the answer: %s", leak, r.body)
				}
			}
			if u.auths[len(u.auths)-1] != "Bearer sk-catalog" {
				t.Fatalf("upstream auth: %v", u.auths)
			}
		})

		t.Run("names a key the provider refuses, and only a 401 or 403", func(t *testing.T) {
			for _, status := range []int{401, 403} {
				answer = func(w http.ResponseWriter) { w.WriteHeader(status); io.WriteString(w, "secret-key") }
				r := admin.get(catalog + "?provider=stub")
				refused(t, fmt.Sprint("an upstream ", status), r, 400, "provider_key_rejected")
				if strings.Contains(string(r.body), "secret-key") {
					t.Fatalf("%d: the upstream body reached the caller: %s", status, r.body)
				}
			}
			answer = func(w http.ResponseWriter) { w.WriteHeader(500) }
			refused(t, "an upstream 500", admin.get(catalog+"?provider=stub"), 502, "upstream_unavailable")
		})

		// The console checks a typed key before saving it (pages/team/models.tsx).
		t.Run("checks an address and key without saving either", func(t *testing.T) {
			check := "/api/teams/" + teamID + "/providers/check"
			answer = func(w http.ResponseWriter) { answerJSON(w, `{"data":[{"id":"kimi"}]}`) }
			before := d.Client.TeamProvider.Query().CountX(context.Background())
			got := must(t, admin.post(check, map[string]string{"baseUrl": u.URL, "apiKey": "sk-typed"}), 200)
			if models := got["models"].([]any); len(models) != 1 || models[0].(map[string]any)["id"] != "kimi" {
				t.Fatalf("check: %v", got)
			}
			if u.auths[len(u.auths)-1] != "Bearer sk-typed" {
				t.Fatalf("upstream auth: %v", u.auths)
			}
			answer = func(w http.ResponseWriter) { w.WriteHeader(401) }
			refused(t, "a refused key", admin.post(check, map[string]string{"baseUrl": u.URL, "apiKey": "sk-wrong"}), 400, "provider_key_rejected")
			refused(t, "a refused address", admin.post(check, map[string]string{"baseUrl": "http://203.0.113.10/v1", "apiKey": "k"}), 400, "provider_address_plain_http")
			if n := d.Client.TeamProvider.Query().CountX(context.Background()); n != before {
				t.Fatalf("a check saved a provider: %d → %d", before, n)
			}
		})

		t.Run("is for admins only", func(t *testing.T) {
			member, _ := e.person("m@x.io")
			_, token := invite(t, admin, teamID)
			must(t, member.post("/api/invites/redeem", map[string]string{"token": token}), 200)
			before := u.hits()
			refused(t, "a member", member.get(catalog+"?provider=stub"), 403, "admin_required")
			if u.hits() != before {
				t.Fatal("a member's request reached the provider")
			}
		})

		t.Run("answers an upstream error, a malformed list or an oversized one with one code", func(t *testing.T) {
			for what, a := range map[string]func(w http.ResponseWriter){
				"a negative limit": func(w http.ResponseWriter) {
					answerJSON(w, `{"data":[{"id":"bad","context_length":-1}]}`)
				},
				"no list":  func(w http.ResponseWriter) { answerJSON(w, `{"models":[]}`) },
				"not JSON": func(w http.ResponseWriter) { answerJSON(w, `secret-key`) },
				"over a megabyte": func(w http.ResponseWriter) {
					answerJSON(w, `{"data":[{"id":"x","display_name":"`+strings.Repeat("x", 1<<20)+`"}]}`)
				},
			} {
				answer = a
				r := admin.get(catalog + "?provider=stub")
				refused(t, what, r, 502, "upstream_unavailable")
				if strings.Contains(string(r.body), "secret-key") {
					t.Fatalf("%s: the upstream body reached the caller: %s", what, r.body)
				}
			}
		})

		t.Run("names a provider", func(t *testing.T) {
			refused(t, "no provider", admin.get(catalog), 400, "invalid_request")
		})
	})
}
