package httpapi_test

import (
	"encoding/json"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// docsServer is a team MCP server as a template: its one header names a
// credential each member keeps on their own computer.
func docsServer() map[string]any {
	return map[string]any{
		"serverName": "team-docs", "url": "https://mcp.example.com/mcp",
		"headers":     map[string]string{"Authorization": "Bearer ${credential:DOCS_TOKEN}", "Accept": "application/json"},
		"credentials": []map[string]string{{"ref": "DOCS_TOKEN", "label": "Docs token", "help": "Settings, API tokens"}},
		"description": "The team's documentation search",
	}
}

// A template never holds a secret: no literal value in a header that could
// carry one, no reference left unlisted or listed unused, no credential in
// the address (docs/tech/team-catalogue.md, "Validation").
func TestMcpTemplatesHoldNoSecret(t *testing.T) {
	with := func(change func(map[string]any)) wire.ConfigInput {
		d := docsServer()
		change(d)
		b, _ := json.Marshal(d)
		return wire.ConfigInput{Kind: "mcp", Name: "Docs", Data: b}
	}
	good := with(func(map[string]any) {})
	if err := good.Validate(); err != nil {
		t.Fatalf("a template with a reference: %v", err)
	}
	if good.Mcp.Transport != "streamable-http" {
		t.Fatalf("the transport defaults to Streamable HTTP: %q", good.Mcp.Transport)
	}
	for name, change := range map[string]func(map[string]any){
		"a literal token": func(d map[string]any) { d["headers"] = map[string]string{"Authorization": "Bearer sk-live-123"} },
		"a literal custom header": func(d map[string]any) {
			d["headers"] = map[string]string{"X-Api-Key": "abc", "Authorization": "${credential:DOCS_TOKEN}"}
		},
		"an unlisted reference":   func(d map[string]any) { d["headers"] = map[string]string{"Authorization": "${credential:OTHER}"} },
		"an unused credential":    func(d map[string]any) { d["headers"] = map[string]string{"Accept": "application/json"} },
		"a key in the address":    func(d map[string]any) { d["url"] = "https://mcp.example.com/mcp?api_key=abc" },
		"a user in the address":   func(d map[string]any) { d["url"] = "https://me:pw@mcp.example.com/mcp" },
		"plain http to elsewhere": func(d map[string]any) { d["url"] = "http://mcp.example.com/mcp" },
		"a stdio transport":       func(d map[string]any) { d["transport"] = "stdio" },
		"a reference outside DSH's grammar": func(d map[string]any) {
			d["headers"] = map[string]string{"Authorization": "${credential:docs-token}"}
			d["credentials"] = []map[string]string{{"ref": "docs-token", "label": "Docs"}}
		},
	} {
		in := with(change)
		if in.Validate() == nil {
			t.Errorf("accepted %s", name)
		}
	}
	local := with(func(d map[string]any) { d["url"] = "http://127.0.0.1:8931/mcp" })
	if err := local.Validate(); err != nil {
		t.Errorf("refused a server on this computer: %v", err)
	}
}

// A preset brings skills and MCP servers at versions the team published;
// installing it on a computer installs those the computer lacks, pinned, and
// leaves what it already has. The CLI publishes an MCP server as it does a skill.
func TestPresetsBringSkillsAndMcpServers(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		admin := e.admin("mcp-admin@x.io")
		member, _ := e.person("mcp-member@x.io")
		teamID := newTeam(t, admin, "Team servers")
		_, token := invite(t, admin, teamID)
		must(t, member.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		base := "/api/teams/" + teamID

		server := must(t, admin.post(base+"/configs", map[string]any{"kind": "mcp", "name": "Docs", "memberAsset": false, "data": docsServer()}), 201)
		archive := must(t, admin.post(base+"/skill-archives", string(skillArchive(t, map[string]string{"SKILL.md": skillManifest}))), 201)
		skill := must(t, admin.post(base+"/configs", map[string]any{"kind": "skill", "name": "Release notes", "memberAsset": false, "data": map[string]any{
			"archiveId": archive["id"], "sha256": archive["sha256"], "name": archive["name"], "description": archive["description"]}}), 201)
		ref := func(c map[string]any) map[string]any {
			return map[string]any{"configId": c["id"], "version": c["version"]}
		}

		refused(t, "a reference to a version never published", admin.post(base+"/configs", map[string]any{"kind": "preset", "name": "Bad", "data": map[string]any{
			"mcpServers": []any{map[string]any{"configId": server["id"], "version": 9}}}}), 400, "reference_invalid")
		refused(t, "a skill listed as a server", admin.post(base+"/configs", map[string]any{"kind": "preset", "name": "Bad", "data": map[string]any{
			"mcpServers": []any{ref(skill)}}}), 400, "reference_invalid")
		preset := must(t, admin.post(base+"/configs", map[string]any{"kind": "preset", "name": "Writer", "data": map[string]any{
			"skills": []any{ref(skill)}, "mcpServers": []any{ref(server)}}}), 201)

		// A newer version of the server: the preset still names version 1.
		updated := docsServer()
		updated["description"] = "Search, now with pages"
		must(t, admin.send("PATCH", base+"/configs/"+server["id"].(string), map[string]any{"kind": "mcp", "name": "Docs", "version": 1, "data": updated}), 200)

		laptop, _ := e.computerFor(member, "mcp-laptop")
		must(t, laptop.send("PUT", base+"/installs/"+skill["id"].(string), map[string]string{"mode": "latest"}), 204)
		must(t, laptop.send("PUT", base+"/installs/"+preset["id"].(string), map[string]string{"mode": "latest"}), 204)
		installs := map[string]map[string]any{}
		for _, i := range must(t, laptop.get(base+"/catalogue"), 200)["installs"].([]any) {
			row := i.(map[string]any)
			installs[row["configId"].(string)] = row
		}
		if s := installs[server["id"].(string)]; s == nil || s["mode"] != "pinned" || s["version"] != float64(1) {
			t.Fatalf("the preset's server is installed at the version it names: %v", installs)
		}
		if s := installs[skill["id"].(string)]; s == nil || s["mode"] != "latest" {
			t.Fatalf("a skill the computer had stays as it was: %v", installs)
		}
		var data map[string]any
		for _, row := range must(t, laptop.get("/api/configs"), 200)["teams"].([]any)[0].(map[string]any)["configs"].([]any) {
			if c := row.(map[string]any); c["kind"] == "mcp" {
				data = c["data"].(map[string]any)
			}
		}
		if data == nil || data["description"] != "The team's documentation search" {
			t.Fatalf("the computer syncs the server at its pinned version: %v", data)
		}

		// The CLI publishes an MCP server, and still no preset.
		cli := e.cliFor(member)
		mine := docsServer()
		mine["serverName"] = "my-docs"
		must(t, cli.post(base+"/configs", map[string]any{"kind": "mcp", "name": "My docs", "data": mine}), 201)
	})
}
