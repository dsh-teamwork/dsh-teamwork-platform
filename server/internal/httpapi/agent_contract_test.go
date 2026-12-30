package httpapi

import (
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"
)

type agentOperation struct {
	Native, Task, CLI, MCP, Assistant, Access, Feature string
	Web, Mobile, Panel                                 string
	NativeRoutes, Routes, Result                       []string
}

func (op agentOperation) agentVisible() bool {
	for _, entry := range []string{op.Native, op.Task, op.CLI, op.MCP} {
		if !strings.HasPrefix(entry, "-") {
			return true
		}
	}
	return false
}

type agentContract struct {
	Policy       string
	GuideRows    [][]string
	Operations   map[string]agentOperation
	Reasons      map[string]string
	MCPInputs    map[string]any
	Wire         map[string]string
	ServiceOnly  map[string]string
	PrivateNotes map[string]string
}

// Check the server's actual external grants, not a list inferred from documentation.
func TestAgentContract(t *testing.T) {
	raw, err := os.ReadFile("../../../api/agent-operations.json")
	if err != nil {
		t.Fatal(err)
	}
	var c agentContract
	if err = json.Unmarshal(raw, &c); err != nil {
		t.Fatal(err)
	}
	if c.Policy == "" || c.Policy != agentPolicy || !strings.Contains(mcpInstructions, c.Policy) {
		t.Fatal("include the shared api/agent-operations.json policy in MCP initialization")
	}
	checkAgentGuides(t, c)
	spec, err := openapi3.NewLoader().LoadFromFile("../../../api/openapi.yaml")
	if err != nil {
		t.Fatal(err)
	}
	grants := map[string]bool{}
	for route, enabled := range cliRoutes {
		if enabled {
			grants[strings.Replace(route, " /api/", " /", 1)] = strings.HasPrefix(route, "GET ")
		}
	}
	for route, read := range stateAccess {
		grants[strings.Replace(route, " /api/", " /", 1)] = read
	}
	seen := map[string]bool{}
	tools := map[string]mcpTool{}
	inputs := map[string]any{}
	for _, tool := range (&Server{stateRoutes: len(stateAccess)}).tools() {
		if _, ok := tools[tool.name]; ok || tool.description == "" || tool.build == nil {
			t.Fatalf("duplicate or incomplete MCP tool %s", tool.name)
		}
		tools[tool.name] = tool
		schema := tool.schema()
		delete(schema, "additionalProperties")
		delete(schema, "type")
		inputs[tool.name] = schema
	}
	wire := map[string]string{}
	referenced := map[string]bool{}
	for id, op := range c.Operations {
		active := false
		for surface, value := range map[string]string{"native": op.Native, "task": op.Task, "cli": op.CLI, "mcp": op.MCP, "web": op.Web, "mobile": op.Mobile, "panel": op.Panel, "assistant": op.Assistant} {
			if value == "" || strings.HasPrefix(value, "-") && strings.TrimSpace(c.Reasons[value]) == "" {
				t.Errorf("%s: declare %s or a documented exclusion in api/agent-operations.json", id, surface)
			}
			active = active || !strings.HasPrefix(value, "-")
		}
		local := op.Access == "local"
		if !op.agentVisible() && (op.Native != "-human" || op.Task != "-human" || op.CLI != "-human" || op.MCP != "-human" || op.Assistant != "-human") {
			t.Errorf("%s: use -human for member-only operations", id)
		}
		if !active || !slices.Contains([]string{"read", "write", "local"}, op.Access) || len(op.Result) == 0 || local != (len(op.Routes) == 0) {
			t.Errorf("%s: declare access, supported entrances, routes and result fields", id)
		}
		if op.Feature != "team" && op.Feature != "admin" && spec.Components.Schemas["TeamCapabilities"].Value.Properties[op.Feature] == nil {
			t.Errorf("%s: unknown team capability %q", id, op.Feature)
		}
		if (op.Feature == "admin") != strings.HasPrefix(op.Task, "admin_") {
			t.Errorf("%s: administration must require the administrator task", id)
		}
		if !strings.HasPrefix(op.MCP, "-") {
			tool, ok := tools[op.MCP]
			if !ok || tool.write != (op.Access == "write") {
				t.Errorf("%s: align MCP tool %s and its write grant", id, op.MCP)
			}
			referenced[op.MCP] = true
		}
		for _, route := range append(slices.Clone(op.Routes), op.NativeRoutes...) {
			read, granted := grants[route]
			if !strings.HasPrefix(op.CLI, "-") || !strings.HasPrefix(op.MCP, "-") {
				if !granted || read != (op.Access == "read") {
					t.Errorf("%s: check external grant for %s", id, route)
				}
				seen[route] = true
			}
			if op.Feature == "artifactState" {
				if _, mounted := stateAccess[strings.Replace(route, " /", " /api/", 1)]; !mounted {
					t.Errorf("%s: unknown edition route %s", id, route)
				}
				continue
			}
			method, path, _ := strings.Cut(route, " ")
			item := spec.Paths.Value(path)
			if item == nil || item.Operations()[method] == nil {
				t.Errorf("%s: fix missing OpenAPI route %s", id, route)
				continue
			}
			if (method == "GET" || id == "artifact.view_url" || id == "loop.parse" || id == "loop.guidance") != (op.Access == "read") {
				t.Errorf("%s: wrong access for %s", id, route)
			}
			wire[route] = agentSignature(item.Operations()[method])
		}
	}
	// Personal notes require a separate opt-in. They cannot be granted through the shared operation catalog.
	notes := c.PrivateNotes
	route := "POST /teams/{teamId}/knowledge/my-notes"
	if notes["route"] != route || notes["cli"] != "-grant" || notes["mcp"] != "-grant" || notes["native"] != "teamwork_notes" || notes["assistant"] != "teamwork_notes" || notes["task"] != "teamwork_task.notes_*" {
		t.Fatal("invalid private notes contract")
	}
	for _, surface := range []string{"web", "panel", "mobile"} {
		if notes[surface] != "my-notes" {
			t.Errorf("missing private notes surface %s", surface)
		}
	}
	if _, granted := grants[route]; granted {
		t.Fatal("private notes have an external grant")
	}
	wire[route] = agentSignature(spec.Paths.Value(strings.TrimPrefix(route, "POST ")).Post)
	// These resource families are shared by agents and interactive clients.
	// Account, infrastructure and edition-specific endpoints have separate contracts.
	for path, item := range spec.Paths.Map() {
		rel, ok := strings.CutPrefix(path, "/teams/{teamId}/")
		family, _, _ := strings.Cut(rel, "/")
		if !ok || !slices.Contains([]string{"knowledge", "artifacts", "loops", "loop-drafts", "installs", "seen"}, family) {
			continue
		}
		for method, operation := range item.Operations() {
			route := method + " " + path
			if _, found := wire[route]; !found {
				if strings.TrimSpace(c.ServiceOnly[route]) == "" {
					t.Errorf("classify %s for all clients in api/agent-operations.json", route)
				}
				delete(c.ServiceOnly, route)
				wire[route] = agentSignature(operation)
			}
		}
	}
	for route := range c.ServiceOnly {
		t.Errorf("remove obsolete service-only exclusion for %s", route)
	}
	for route := range grants {
		if !seen[route] {
			t.Errorf("classify external grant %s in api/agent-operations.json", route)
		}
	}
	for tool := range tools {
		if !referenced[tool] {
			t.Errorf("declare MCP tool %s in api/agent-operations.json", tool)
		}
	}
	for _, name := range []string{"TeamCapabilities", "KnowledgeFound", "Team", "ArtifactSummary", "ArtifactUploadMeta", "LoopSummary"} {
		wire[name] = agentShape(spec.Components.Schemas[name])
	}
	// Never strip descriptions on the shared tool definitions themselves.
	encoded, err := json.Marshal(inputs)
	if err != nil {
		t.Fatal(err)
	}
	var snapshot map[string]any
	if err := json.Unmarshal(encoded, &snapshot); err != nil {
		t.Fatal(err)
	}
	cleanDescriptions(snapshot)
	checkContractMap(t, "mcpInputs", c.MCPInputs, snapshot)
	checkContractMap(t, "wire", c.Wire, wire)
}

// A row groups operations with identical availability. Keep the labels in
// localized product content, not in the machine contract.
func checkAgentGuides(t *testing.T, c agentContract) {
	t.Helper()
	var rows []string
	seen := map[string]bool{}
	for i, group := range c.GuideRows {
		if len(group) == 0 {
			t.Fatalf("guideRows[%d]: list the operations described by this row", i)
		}
		for j, id := range group {
			op, ok := c.Operations[id]
			if !ok || seen[id] {
				t.Fatalf("guideRows: unknown or duplicate operation %q", id)
			}
			seen[id] = true
			row := "|"
			for _, value := range []string{op.Native, op.Task, op.CLI, op.MCP} {
				if strings.HasPrefix(value, "-") {
					row += " — |"
				} else {
					row += " ✓ |"
				}
			}
			if j == 0 {
				rows = append(rows, row)
			} else if row != rows[i] {
				t.Errorf("split %s into its own guide row; access differs", id)
			}
		}
	}
	for id, op := range c.Operations {
		if op.agentVisible() != seen[id] {
			t.Errorf("add %s to guideRows and both coding-agents guides", id)
		}
	}
	for _, lang := range []string{"en", "zh-CN"} {
		path := "../../../apps/web/content/docs/" + lang + "/coding-agents.md"
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		_, table, found := strings.Cut(string(data), "| DSH | `/teamwork` | CLI | MCP |\n")
		table, _, _ = strings.Cut(table, "\n\n")
		lines := strings.Split(table, "\n")
		if !found || len(lines) != len(rows)+1 {
			t.Errorf("%s: restore the four-entry table (%d data rows)", path, len(rows))
			continue
		}
		for i, suffix := range rows {
			if !strings.HasSuffix(lines[i+1], suffix) {
				t.Errorf("%s: update row %d for %v to end in %s", path, i+1, c.GuideRows[i], suffix)
			}
		}
	}
}

func TestAgentDraftHandles(t *testing.T) {
	team := []byte(`{"members":[{"handle":"lee","userId":"member"},{"handle":"sam","userId":"a"},{"handle":"Sam","userId":"b"}]}`)
	for _, h := range []string{"lee", "@Lee"} {
		ids, err := draftRecipients(team, []any{h})
		if err != nil || !slices.Equal(ids, []string{"member"}) {
			t.Fatalf("%s: %v %v", h, ids, err)
		}
	}
	for _, value := range []any{"member", "not-found", "sam", "", nil, 1} {
		if ids, err := draftRecipients(team, []any{"lee", value}); err == nil || ids != nil {
			t.Errorf("refuse the whole draft on invalid or ambiguous recipient %v", value)
		}
	}
}

func cleanDescriptions(v any) {
	switch m := v.(type) {
	case map[string]any:
		delete(m, "description")
		for _, p := range m {
			cleanDescriptions(p)
		}
	case []any:
		for _, p := range m {
			cleanDescriptions(p)
		}
	}
}

func checkContractMap[V any](t *testing.T, name string, want, got map[string]V) {
	t.Helper()
	for key, v := range got {
		actual, _ := json.Marshal(v)
		expected, _ := json.Marshal(want[key])
		if string(actual) != string(expected) {
			t.Errorf("%s.%s changed: align affected inputs, returned fields and examples before recording %s in api/agent-operations.json", name, key, actual)
		}
	}
	for key := range want {
		if _, ok := got[key]; !ok {
			t.Errorf("%s.%s was removed; reconcile its callers and contract", name, key)
		}
	}
}

// Keep the wire projection reviewable: check top-level fields, presence, types,
// bounds and defaults, without copying descriptions or expanding nested references.
func agentType(r *openapi3.SchemaRef) string {
	if r == nil || r.Value == nil {
		return "any"
	}
	s := r.Value
	typ := strings.Join(s.Type.Slice(), "|")
	if r.Ref != "" {
		typ = strings.TrimPrefix(r.Ref, "#/components/schemas/")
	} else if s.Items != nil {
		typ = "[]" + agentType(s.Items)
		if s.MaxItems != nil {
			typ += fmt.Sprintf("{%d:%d}", s.MinItems, *s.MaxItems)
		}
	} else if typ == "" {
		typ = "any"
		for _, group := range []struct {
			op       string
			variants openapi3.SchemaRefs
		}{{"oneOf", s.OneOf}, {"anyOf", s.AnyOf}, {"allOf", s.AllOf}} {
			if len(group.variants) == 0 {
				continue
			}
			var variants []string
			for _, variant := range group.variants {
				if variant.Ref != "" {
					variants = append(variants, agentType(variant))
				} else {
					variants = append(variants, agentShape(variant))
				}
			}
			typ = group.op + "(" + strings.Join(variants, " | ") + ")"
		}
	}
	if s.Nullable {
		typ += "?"
	}
	if s.MinLength != 0 || s.MaxLength != nil {
		typ += fmt.Sprintf("[%d:", s.MinLength)
		if s.MaxLength != nil {
			typ += fmt.Sprint(*s.MaxLength)
		}
		typ += "]"
	}
	if s.Min != nil {
		typ += fmt.Sprint(">=", *s.Min)
	}
	if s.Max != nil {
		typ += fmt.Sprint("<=", *s.Max)
	}
	if len(s.Enum) > 0 {
		typ += fmt.Sprint(s.Enum)
	}
	if s.Default != nil {
		typ += "=" + fmt.Sprint(s.Default)
	}
	return typ
}

func agentShape(r *openapi3.SchemaRef) string {
	if r == nil || r.Value == nil {
		return "any"
	}
	s := r.Value
	if s.Items != nil {
		return "[]" + agentShape(s.Items)
	}
	if len(s.Properties) == 0 {
		return agentType(r)
	}
	var fields []string
	for k, p := range s.Properties {
		if !slices.Contains(s.Required, k) {
			k += "?"
		}
		fields = append(fields, k+":"+agentType(p))
	}
	slices.Sort(fields)
	return strings.Join(fields, " ")
}

func agentSignature(op *openapi3.Operation) string {
	var fields []string
	for _, param := range op.Parameters {
		p := param.Value
		if p.In != "query" {
			continue
		}
		k := p.Name
		if !p.Required {
			k += "?"
		}
		fields = append(fields, k+":"+agentType(p.Schema))
	}
	if op.RequestBody != nil {
		for mime, p := range op.RequestBody.Value.Content {
			fields = append(fields, mime+" "+agentShape(p.Schema))
		}
	}
	slices.Sort(fields)
	var results []string
	for code, res := range op.Responses.Map() {
		if strings.HasPrefix(code, "2") {
			if len(res.Value.Content) == 0 {
				results = append(results, code)
			}
			for mime, p := range res.Value.Content {
				results = append(results, code+" "+mime+" "+agentShape(p.Schema))
			}
		}
	}
	slices.Sort(results)
	return strings.TrimSpace(strings.Join(fields, " ") + " -> " + strings.Join(results, "; "))
}
