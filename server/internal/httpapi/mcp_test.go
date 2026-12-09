package httpapi_test

import (
	"encoding/json"
	"testing"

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

// The CLI publishes a team MCP server, as the panel and the console do.
func TestCliPublishesMcpServers(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		admin := e.admin("mcp-admin@x.io")
		member, _ := e.person("mcp-member@x.io")
		teamID := newTeam(t, admin, "Team servers")
		_, token := invite(t, admin, teamID)
		admitByInvite(t, admin, member, token)
		mine := docsServer()
		mine["serverName"] = "my-docs"
		must(t, e.cliFor(member).post("/api/teams/"+teamID+"/configs", map[string]any{"kind": "mcp", "name": "My docs", "data": mine}), 201)
	})
}
