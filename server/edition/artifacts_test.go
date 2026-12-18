package edition_test

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"strings"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition/editiontest"
)

// request sends what the plugin or the console would, with a Bearer token.
func request(t *testing.T, method, url, token, contentType string, body []byte) map[string]any {
	t.Helper()
	req, _ := http.NewRequest(method, url, bytes.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", contentType)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		t.Fatalf("%s %s: %d", method, url, res.StatusCode)
	}
	var out map[string]any
	json.NewDecoder(res.Body).Decode(&out)
	return out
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

		var body bytes.Buffer
		w := multipart.NewWriter(&body)
		w.WriteField("meta", `{"title":"Q4","kind":"html"}`)
		part, _ := w.CreateFormFile("index.html", "index.html")
		part.Write([]byte("<!doctype html><h1>Q4</h1>"))
		w.Close()
		base := in.URL + "/api/teams/" + teamID + "/artifacts"
		token := in.Bearer(owner)
		id := request(t, "POST", base, token, w.FormDataContentType(), body.Bytes())["id"].(string)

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
