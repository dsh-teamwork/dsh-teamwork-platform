package httpapi_test

import (
	"encoding/json"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// The starter set the server ships is read by a team's members in their own
// language, and every item in every language imports as an ordinary
// team-owned publication (docs/tech/team-catalogue.md, "Publishing and
// importing").
func TestStarterSetImportsThroughPublishing(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		env := start(t, d, options{})
		admin := env.admin("starter-admin@x.io")
		outsider, _ := env.person("starter-outsider@x.io")
		base := "/api/teams/" + newTeam(t, admin, "Team starter")

		read := func() []map[string]any {
			t.Helper()
			r := admin.get(base + "/starter")
			if r.status != 200 {
				t.Fatalf("starter: %d %s", r.status, r.body)
			}
			var items []map[string]any
			if err := json.Unmarshal(r.body, &items); err != nil {
				t.Fatal(err)
			}
			return items
		}
		english := read()
		if len(english) < 4 || english[0]["name"] != "Writer" {
			t.Fatalf("starter set in English: %v", english)
		}
		must(t, admin.post("/api/locale", map[string]string{"locale": "zh-CN"}), 204)
		chinese := read()
		if len(chinese) != len(english) || chinese[0]["name"] == english[0]["name"] {
			t.Fatalf("starter set in the reader's language: %v", chinese)
		}
		for _, items := range [][]map[string]any{english, chinese} {
			for _, item := range items {
				data := item["data"].(map[string]any)
				if item["area"] == "" || item["persona"] == "" || data["systemPrompt"] == "" || data["description"] == "" {
					t.Fatalf("an entry misses words in a language: %v", item)
				}
				created := must(t, admin.post(base+"/configs", map[string]any{"kind": item["kind"], "name": item["name"], "data": data}), 201)
				if created["assetOwnerId"] != nil || created["version"] != float64(1) {
					t.Fatalf("an import is the team's own, at its first version: %v", created)
				}
			}
		}
		// Importing one again is refused as any duplicate name is.
		if r := admin.post(base+"/configs", map[string]any{"kind": "preset", "name": english[0]["name"], "data": english[0]["data"]}); r.status == 201 {
			t.Fatal("the same starter item imported twice")
		}
		must(t, outsider.get(base+"/starter"), 404)
	})
}
