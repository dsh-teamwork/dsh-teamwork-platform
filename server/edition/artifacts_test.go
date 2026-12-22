package edition_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"mime/multipart"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition/editiontest"
)

// send is what the plugin or the console would send, with a Bearer token:
// the status and the JSON answer.
func send(t *testing.T, method, url, token, contentType string, body []byte) (int, map[string]any) {
	t.Helper()
	req, _ := http.NewRequest(method, url, bytes.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", contentType)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

// request is send that expects success.
func request(t *testing.T, method, url, token, contentType string, body []byte) map[string]any {
	t.Helper()
	status, out := send(t, method, url, token, contentType, body)
	if status >= 300 {
		t.Fatalf("%s %s: %d %v", method, url, status, out)
	}
	return out
}

// upload is the plugin's publish of one index.html: its multipart body and type.
func upload(meta, page string, more ...string) ([]byte, string) {
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	w.WriteField("meta", meta)
	part, _ := w.CreateFormFile("index.html", "index.html")
	part.Write([]byte(page))
	for i := 0; i+1 < len(more); i += 2 {
		part, _ := w.CreateFormFile(more[i], more[i])
		part.Write([]byte(more[i+1]))
	}
	w.Close()
	return body.Bytes(), w.FormDataContentType()
}

// An edition reads an artifact for a member by the rule every artifact route
// applies, and learns how they stand to it.
func TestEditionReadsAnArtifactAsItsMemberMay(t *testing.T) {
	var host edition.Host
	editiontest.Each(t, []edition.Extension{probe(&host)}, editiontest.Options{Env: map[string]string{"ARTIFACT_LOCAL_DIR": t.TempDir()}}, func(t *testing.T, in *editiontest.Instance) {
		ctx := context.Background()
		admin := in.Account("admin@example.test")
		teamID := in.Team(admin)
		owner, reader := in.Account("owner@example.test"), in.Account("reader@example.test")
		in.Member(teamID, owner)
		in.Member(teamID, reader)
		outsider := in.Account("outsider@example.test")
		in.Team(outsider)

		body, kind := upload(`{"title":"Q4","kind":"html"}`, "<!doctype html><h1>Q4</h1>", "artifact.json", `{"runtime":1}`)
		base := in.URL + "/api/teams/" + teamID + "/artifacts"
		token := in.Bearer(owner)
		id := request(t, "POST", base, token, kind, body)["id"].(string)

		if got, err := host.ArtifactFile(ctx, owner, teamID, id, 1, "artifact.json"); err != nil || string(got) != `{"runtime":1}` {
			t.Fatalf("a file of the version: %q %v", got, err)
		}
		for name, ask := range map[string]struct {
			user, path string
			version    int
		}{
			"a file the version lacks":     {owner, "missing.json", 1},
			"a version the artifact lacks": {owner, "artifact.json", 2},
			"a path no upload may name":    {owner, "../artifact.json", 1},
			"a reader it does not admit":   {reader, "artifact.json", 1},
			"someone outside the team":     {outsider, "artifact.json", 1},
		} {
			if _, err := host.ArtifactFile(ctx, ask.user, teamID, id, ask.version, ask.path); err == nil || !strings.Contains(err.Error(), "not_found") {
				t.Fatalf("%s: %v", name, err)
			}
		}

		got, err := host.Artifact(ctx, owner, teamID, id)
		if err != nil || got.Standing != "owner" || got.OwnerID != owner || got.Title != "Q4" || got.Kind != "html" || got.Sharing != "private" || got.CurrentVersion != 1 || got.Archived || got.Origin.Client != "plugin" {
			t.Fatalf("owner: %+v %v", got, err)
		}
		if got, err := host.Artifact(ctx, admin, teamID, id); err != nil || got.Standing != "admin" {
			t.Fatalf("the team's admin: %+v %v", got, err)
		}
		for name, userID := range map[string]string{"a reader it does not admit": reader, "someone outside the team": outsider} {
			if _, err := host.Artifact(ctx, userID, teamID, id); err == nil || !strings.Contains(err.Error(), "not_found") {
				t.Fatalf("%s: %v", name, err)
			}
		}
		request(t, "PUT", base+"/"+id+"/sharing", token, "application/json", []byte(`{"mode":"team","members":[]}`))
		if got, err := host.Artifact(ctx, reader, teamID, id); err != nil || got.Standing != "reader" || got.Sharing != "team" {
			t.Fatalf("a reader the team sharing admits: %+v %v", got, err)
		}
		request(t, "POST", base+"/"+id+"/archive", token, "application/json", []byte(`{}`))
		if got, err := host.Artifact(ctx, owner, teamID, id); err != nil || !got.Archived {
			t.Fatalf("archived: %+v %v", got, err)
		}
	})
}

// An edition hears each change to an artifact inside its transaction, and
// refusing one rolls the change back.
func TestEditionHearsArtifactChangesInTheirTransaction(t *testing.T) {
	var heard []edition.ArtifactChange
	refuse := ""
	ext := edition.Extension{Name: "listener", Mount: func(h edition.Host) (func(), error) {
		return nil, h.SubscribeArtifacts(func(_ context.Context, _ edition.SQLExecutor, c edition.ArtifactChange) error {
			if c.Kind == refuse {
				return errors.New("refused")
			}
			heard = append(heard, c)
			return nil
		})
	}}
	var host edition.Host
	editiontest.Each(t, []edition.Extension{ext, probe(&host)}, editiontest.Options{Env: map[string]string{"ARTIFACT_LOCAL_DIR": t.TempDir()}}, func(t *testing.T, in *editiontest.Instance) {
		heard, refuse = nil, ""
		owner := in.Account("owner@example.test")
		teamID := in.Team(owner)
		token := in.Bearer(owner)
		base := in.URL + "/api/teams/" + teamID + "/artifacts"
		body, kind := upload(`{"title":"Q4","kind":"html"}`, "<!doctype html><h1>Q4</h1>")
		id := request(t, "POST", base, token, kind, body)["id"].(string)
		body, kind = upload(`{"kind":"html","baseVersion":1}`, "<!doctype html><h1>Q4, fixed</h1>")
		request(t, "POST", base+"/"+id+"/versions", token, kind, body)
		request(t, "POST", base+"/"+id+"/versions/1/restore", token, "application/json", []byte(`{}`))
		request(t, "PUT", base+"/"+id+"/sharing", token, "application/json", []byte(`{"mode":"team","members":[]}`))
		request(t, "POST", base+"/"+id+"/archive", token, "application/json", []byte(`{}`))
		request(t, "POST", base+"/deleted/"+id+"/restore", token, "application/json", []byte(`{}`))

		refuse = edition.ArtifactArchived
		if status, _ := send(t, "POST", base+"/"+id+"/archive", token, "application/json", []byte(`{}`)); status < 500 {
			t.Fatalf("a refused archive answered %d", status)
		}
		if got, err := host.Artifact(context.Background(), owner, teamID, id); err != nil || got.Archived {
			t.Fatalf("the refused archive was kept: %+v %v", got, err)
		}
		refuse = ""
		request(t, "POST", base+"/"+id+"/archive", token, "application/json", []byte(`{}`))
		revision := request(t, "GET", base+"/deleted", token, "", nil)["artifacts"].([]any)[0].(map[string]any)["revision"].(string)
		request(t, "DELETE", base+"/deleted/"+id+"?revision="+url.QueryEscape(revision), token, "", nil)

		want := []edition.ArtifactChange{
			{Kind: edition.ArtifactVersionAdded, Version: 1},
			{Kind: edition.ArtifactVersionAdded, Version: 2},
			{Kind: edition.ArtifactVersionAdded, Version: 3},
			{Kind: edition.ArtifactSharingChanged},
			{Kind: edition.ArtifactArchived},
			{Kind: edition.ArtifactRestored},
			{Kind: edition.ArtifactArchived},
			{Kind: edition.ArtifactPurged},
		}
		if len(heard) != len(want) {
			t.Fatalf("heard %+v", heard)
		}
		for i, w := range want {
			w.TeamID, w.ArtifactID, w.ActorID = teamID, id, owner
			if heard[i] != w {
				t.Fatalf("change %d: %+v, want %+v", i, heard[i], w)
			}
		}

		// A private artifact goes with its owner's account, and the edition hears it.
		heard = nil
		other := in.Account("other@example.test")
		in.Member(teamID, other)
		body, kind = upload(`{"title":"Mine","kind":"html"}`, "<!doctype html>")
		mine := request(t, "POST", base, in.Bearer(other), kind, body)["id"].(string)
		heard = nil
		req, _ := http.NewRequest("DELETE", in.URL+"/api/profile", strings.NewReader(`{"confirm":"other@example.test"}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", in.URL)
		req.AddCookie(in.Session(other, "password"))
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode >= 300 {
			t.Fatalf("deleting the account: %d", res.StatusCode)
		}
		if len(heard) != 1 || heard[0] != (edition.ArtifactChange{Kind: edition.ArtifactPurged, TeamID: teamID, ArtifactID: mine, ActorID: other}) {
			t.Fatalf("account deletion: %+v", heard)
		}
	})
}

func TestManifestCheckRunsInsidePublication(t *testing.T) {
	var host edition.Host
	ext := edition.Extension{Name: "manifest", Mount: func(h edition.Host) (func(), error) {
		host = h
		return nil, h.RegisterArtifactManifestGuard(func(ctx context.Context, w edition.ArtifactWrite, data []byte) (func(edition.SQLExecutor) error, error) {
			if w.Kind == edition.ArtifactCreate && w.ArtifactID == "" && data == nil {
				return nil, nil
			}
			return func(tx edition.SQLExecutor) error {
				for _, version := range []int{1, 2} {
					ok, err := h.CheckArtifactVersion(ctx, tx, w.ArtifactID, version)
					if err != nil || ok != (version == 2) {
						return &edition.FundingError{Status: 500, Code: "unexpected_head"}
					}
				}
				return &edition.FundingError{Status: 409, Code: "data_conflict"}
			}, nil
		})
	}}
	editiontest.Each(t, []edition.Extension{ext}, editiontest.Options{Env: map[string]string{"ARTIFACT_LOCAL_DIR": t.TempDir()}}, func(t *testing.T, in *editiontest.Instance) {
		owner := in.Account("owner@example.test")
		team, token := in.Team(owner), in.Bearer(owner)
		base := in.URL + "/api/teams/" + team + "/artifacts"
		body, kind := upload(`{"title":"Q4","kind":"html"}`, "<!doctype html>")
		id := request(t, "POST", base, token, kind, body)["id"].(string)
		body, kind = upload(`{"kind":"html","baseVersion":1}`, "<!doctype html><p>new")
		for _, suffix := range []string{"/versions", "/versions/1/restore"} {
			if suffix != "/versions" {
				body, kind = []byte(`{}`), "application/json"
			}
			status, out := send(t, "POST", base+"/"+id+suffix, token, kind, body)
			if status != 409 || out["error"] != "data_conflict" {
				t.Fatalf("%s: %d %v", suffix, status, out)
			}
			if got, err := host.Artifact(t.Context(), owner, team, id); err != nil || got.CurrentVersion != 1 {
				t.Fatalf("%s did not roll back: %+v %v", suffix, got, err)
			}
		}
	})
}

// An edition's guard has the last say over a write the open rules admit,
// before anything is stored; the open rules still refuse first.
func TestEditionGuardsArtifactWrites(t *testing.T) {
	var asked []edition.ArtifactWrite
	var owner string
	ext := edition.Extension{Name: "guard", Mount: func(h edition.Host) (func(), error) {
		return nil, h.RegisterArtifactWriteGuard(func(_ context.Context, w edition.ArtifactWrite) error {
			asked = append(asked, w)
			if w.UserID != owner {
				return &edition.FundingError{Status: http.StatusForbidden, Code: "artifact_role"}
			}
			return nil
		})
	}}
	var host edition.Host
	editiontest.Each(t, []edition.Extension{ext, probe(&host)}, editiontest.Options{Env: map[string]string{"ARTIFACT_LOCAL_DIR": t.TempDir()}}, func(t *testing.T, in *editiontest.Instance) {
		asked = nil
		owner = in.Account("owner@example.test")
		teamID := in.Team(owner)
		reader := in.Account("reader@example.test")
		in.Member(teamID, reader)
		token := in.Bearer(owner)
		base := in.URL + "/api/teams/" + teamID + "/artifacts"
		body, kind := upload(`{"title":"Q4","kind":"html"}`, "<!doctype html>")
		id := request(t, "POST", base, token, kind, body)["id"].(string)
		if len(asked) != 0 {
			t.Fatalf("publishing a new artifact asked the guard: %+v", asked)
		}

		// A reader of a private artifact is refused by the open rules, unasked.
		body, kind = upload(`{"kind":"html","baseVersion":1}`, "<!doctype html><p>mine")
		if status, _ := send(t, "POST", base+"/"+id+"/versions", in.Bearer(reader), kind, body); status != 404 || len(asked) != 0 {
			t.Fatalf("an unadmitted reader: %d, asked %+v", status, asked)
		}
		request(t, "PUT", base+"/"+id+"/sharing", token, "application/json", []byte(`{"mode":"team","members":[]}`))
		status, out := send(t, "POST", base+"/"+id+"/versions", in.Bearer(reader), kind, body)
		if status != http.StatusForbidden || out["error"] != "artifact_role" {
			t.Fatalf("a reader the guard refuses: %d %v", status, out)
		}
		if got, _ := host.Artifact(context.Background(), owner, teamID, id); got.CurrentVersion != 1 {
			t.Fatalf("a refused version was stored: %+v", got)
		}
		request(t, "POST", base+"/"+id+"/versions", token, kind, body)
		request(t, "POST", base+"/"+id+"/versions/1/restore", token, "application/json", []byte(`{}`))
		request(t, "PATCH", base+"/"+id, token, "application/json", []byte(`{"title":"Q4, fixed"}`))

		want := []edition.ArtifactWrite{
			{Kind: edition.ArtifactShare, UserID: owner},
			{Kind: edition.ArtifactAddVersion, UserID: reader},
			{Kind: edition.ArtifactAddVersion, UserID: owner},
			{Kind: edition.ArtifactRestore, UserID: owner},
			{Kind: edition.ArtifactRename, UserID: owner},
		}
		if len(asked) != len(want) {
			t.Fatalf("asked %+v", asked)
		}
		for i, w := range want {
			w.TeamID, w.ArtifactID = teamID, id
			if asked[i] != w {
				t.Fatalf("write %d: %+v, want %+v", i, asked[i], w)
			}
		}
	})
}

// The CLI's token opens an edition's route only where the edition marked it
// for the CLI, and every identity says which client holds it.
func TestEditionTellsTheClientAndOpensTheCLIWhereAsked(t *testing.T) {
	whoOn := func(h edition.Host, agent bool) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
			open := h.Bearer
			if agent {
				open = h.AgentBearer
			}
			who, err := open(r.Context(), token)
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			if who == nil {
				json.NewEncoder(w).Encode(map[string]string{})
				return
			}
			json.NewEncoder(w).Encode(map[string]string{"user": who.UserID, "client": who.Client})
		}
	}
	var host edition.Host
	ext := edition.Extension{Name: "clients", Mount: func(h edition.Host) (func(), error) {
		host = h
		h.Mux.HandleFunc("GET /plain", whoOn(h, false))
		h.CLIRoute("GET /cli", whoOn(h, false))
		h.CLIRoute("GET /cli-agent", whoOn(h, true))
		h.CLIRoute("GET /cli/{teamId}", whoOn(h, false))
		h.CLIRoute("POST /cli/{teamId}", whoOn(h, false))
		return nil, nil
	}}
	editiontest.Each(t, []edition.Extension{ext}, editiontest.Options{}, func(t *testing.T, in *editiontest.Instance) {
		ada := in.Account("ada@example.test")
		teamID := in.Team(ada)
		computer, _, err := host.MintComputerToken(context.Background(), ada, teamID, "cloud-1", time.Hour)
		if err != nil {
			t.Fatal(err)
		}
		readOnly := in.ReadOnlyCLI(ada, teamID)
		if got := request(t, "POST", in.URL+"/cli/"+teamID, readOnly, "", nil); got["client"] != nil {
			t.Fatalf("a read-only grant admitted a write: %v", got)
		}
		for _, c := range []struct {
			path, token, want string
		}{
			{"/cli/" + teamID, readOnly, "cli"},
			{"/cli/another", readOnly, ""},
			{"/cli", readOnly, ""},
			{"/plain", in.Bearer(ada), "plugin"},
			{"/plain", in.CLIBearer(ada), ""},
			{"/cli", in.Bearer(ada), "plugin"},
			{"/cli", in.CLIBearer(ada), "cli"},
			{"/cli-agent", in.CLIBearer(ada), "cli"},
			{"/cli-agent", computer, "computer"},
		} {
			got := request(t, "GET", in.URL+c.path, c.token, "", nil)
			if got["client"] != nil && got["client"] != c.want || got["client"] == nil && c.want != "" {
				t.Fatalf("%s: %v, want client %q", c.path, got, c.want)
			}
			if c.want != "" && got["user"] != ada {
				t.Fatalf("%s: %v", c.path, got)
			}
		}
		req, _ := http.NewRequest("GET", in.URL+"/probe", nil)
		req.AddCookie(in.Session(ada, "password"))
		if who, err := host.Session(req); err != nil || who == nil || who.Client != "console" {
			t.Fatalf("a browser session's client: %+v %v", who, err)
		}
	})
}
