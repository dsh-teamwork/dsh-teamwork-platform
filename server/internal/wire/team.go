package wire

import (
	"bytes"
	"encoding/json"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/modelmeta"
)

// The codes the team API refuses with (TEAM_ERRORS).
const (
	TeamNotFound            = "team_not_found"
	AdminRequired           = "admin_required"
	ConfigExists            = "config_exists"
	ModelIDTaken            = "model_id_taken"
	HandleTaken             = "handle_taken"
	HandleInvalid           = "handle_invalid"
	AvatarInvalid           = "avatar_invalid"
	IconInvalid             = "icon_invalid"
	FaceInvalid             = "face_invalid"
	ModelNotFound           = "model_not_found"
	PluginDependencyInvalid = "plugin_dependency_invalid"
	MaxTokensExceedsContext = "max_tokens_exceeds_context"
	ModelForbidden          = "model_forbidden"
	ProviderNotConfigured   = "provider_not_configured"
	UpstreamUnavailable     = "upstream_unavailable"
	UpstreamRateLimited     = "upstream_rate_limited"
	PayloadTooLarge         = "payload_too_large"
	ProviderExists          = "provider_exists"
	// Why an address is refused (internal/team/network.go): a private or
	// loopback address this instance does not allow, plain http to a public
	// one, or a host that does not resolve.
	ProviderAddressPrivate    = "provider_address_private"
	ProviderAddressPlainHTTP  = "provider_address_plain_http"
	ProviderAddressUnresolved = "provider_address_unresolved"
	// ProviderKeyRejected is the provider answering 401 or 403 to its key.
	ProviderKeyRejected     = "provider_key_rejected"
	ProviderKeysUnavailable = "provider_keys_unavailable"
	// ModelMetadataUnavailable is a public model catalog that could not be read.
	ModelMetadataUnavailable = "model_metadata_unavailable"
	// GatewayKeyNotFound is a gateway key that is not in the team;
	// GatewayKeyLimit is a team already holding MaxGatewayKeys live keys; GatewayKeyBrowserOnly is a Bearer asking to manage keys,
	// which only the person in the console may.
	GatewayKeyNotFound    = "gateway_key_not_found"
	GatewayKeyLimit       = "gateway_key_limit"
	GatewayKeyBrowserOnly = "gateway_key_browser_only"
)

var semver = regexp.MustCompile(`^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$`)
var npmPackage = regexp.MustCompile(`^(?:@[a-z0-9-]+/)?[a-z0-9][a-z0-9._-]*$`)

// avatarID is the shape of a preset avatar's id. The library itself is the
// clients' (packages/shared/src/avatars.ts), and a client draws an id it does
// not know as a fallback, so the server checks only the shape.
var avatarID = regexp.MustCompile(`^[a-z][a-z0-9-]{0,39}$`)

func length(s string) int { return utf8.RuneCountInString(s) }

// name is the trimmed name rule: 1 to 100 characters.
func name(is *Issues, v *string, path ...any) {
	*v = strings.TrimSpace(*v)
	if length(*v) < 1 || length(*v) > 100 {
		is.Add("Between 1 and 100 characters", path...)
	}
}

func tokens(is *Issues, v *int64, path ...any) {
	if v != nil && (*v < 1 || *v > 10_000_000) {
		is.Add("A whole number from 1 to 10000000", path...)
	}
}

func maxLen(is *Issues, v string, n int, path ...any) {
	if length(v) > n {
		is.Add("Too long", path...)
	}
}

// CreateTeam is POST /api/teams.
type CreateTeam struct {
	Name string `json:"name"`
}

func (c *CreateTeam) Validate() error {
	var is Issues
	name(&is, &c.Name, "name")
	return is.Err()
}

// Provider is POST /api/teams/:teamId/providers. The key is write-only.
type Provider struct {
	Name    string `json:"name"`
	BaseURL string `json:"baseUrl"`
	APIKey  string `json:"apiKey"`
}

func (p *Provider) Validate() error {
	var is Issues
	name(&is, &p.Name, "name")
	if p.Name == HostedProvider {
		is.Add("Reserved for the service's own models", "name")
	}
	if !ValidBaseURL(p.BaseURL) {
		is.Add("An http or https URL with no credentials, query or fragment", "baseUrl")
	}
	p.APIKey = strings.TrimSpace(p.APIKey)
	if length(p.APIKey) < 1 || length(p.APIKey) > 4096 {
		is.Add("Between 1 and 4096 characters", "apiKey")
	}
	return is.Err()
}

// ProviderCheck is POST /api/teams/{teamId}/providers/check: an address and a
// key to read a model list with before either is saved.
type ProviderCheck struct {
	BaseURL string `json:"baseUrl"`
	APIKey  string `json:"apiKey"`
}

func (p *ProviderCheck) Validate() error {
	var is Issues
	if !ValidBaseURL(p.BaseURL) {
		is.Add("An http or https URL with no credentials, query or fragment", "baseUrl")
	}
	p.APIKey = strings.TrimSpace(p.APIKey)
	if length(p.APIKey) < 1 || length(p.APIKey) > 4096 {
		is.Add("Between 1 and 4096 characters", "apiKey")
	}
	return is.Err()
}

// ValidBaseURL is an OpenAI-compatible base URL with nothing hidden in it.
func ValidBaseURL(s string) bool {
	if len(s) > 500 {
		return false
	}
	u, err := url.Parse(s)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" &&
		u.User == nil && u.RawQuery == "" && u.Fragment == "" && !strings.Contains(s, "?") && !strings.Contains(s, "#")
}

// HostedProvider is the provider every model an edition publishes names
// (edition.OwnedModel). Which edition owns it, and so funds its calls, is the
// configuration's route owner, never this string; no team provider may take
// the name, so a team's own models never read as one.
const HostedProvider = "hosted"

// ModelData is a provider's model, addressed the way the provider names it.
type ModelData struct {
	Provider         string   `json:"provider"`
	Model            string   `json:"model"`
	ContextWindow    *int64   `json:"contextWindow,omitempty"`
	MaxTokens        *int64   `json:"maxTokens,omitempty"`
	ReasoningEfforts []string `json:"reasoningEfforts,omitempty"`
	Vision           *bool    `json:"vision,omitempty"`
	// Offline is a hosted model its service has taken out of service: the
	// configuration stays, and comes back when the model does. Only that
	// service sets it (edition.OwnedModel); an admin's model never carries it.
	Offline bool `json:"offline,omitempty"`
}

func (m *ModelData) validate(is *Issues) {
	if m.Offline {
		is.Add("Only the service hosting a model marks it offline", "data", "offline")
	}
	name(is, &m.Provider, "data", "provider")
	if m.Provider == HostedProvider {
		is.Add("Only the service hosting a model names this provider", "data", "provider")
	}
	name(is, &m.Model, "data", "model")
	tokens(is, m.ContextWindow, "data", "contextWindow")
	tokens(is, m.MaxTokens, "data", "maxTokens")
	if !modelmeta.ValidReasoningEfforts(m.ReasoningEfforts) {
		is.Add("Distinct supported reasoning efforts", "data", "reasoningEfforts")
	}
}

// PluginDependency pins a team plugin at one version.
type PluginDependency struct {
	PluginConfigID string `json:"pluginConfigId"`
	Version        string `json:"version"`
}

// PresetData is what a preset composes, as DSH's own agent presets do: its
// prompt, tools and plugins. It names no model; a session chooses its model
// apart from its preset.
type PresetData struct {
	Avatar             string             `json:"avatar,omitempty"`
	Description        string             `json:"description"`
	Instructions       string             `json:"instructions"`
	OutputDescription  string             `json:"outputDescription"`
	PluginDependencies []PluginDependency `json:"pluginDependencies"`
	// Skills and McpServers are the team skills and MCP servers the preset
	// brings, each at one version, installed with it (docs/tech/team-catalogue.md).
	Skills        []AssetRef `json:"skills"`
	McpServers    []AssetRef `json:"mcpServers"`
	RequiredTools []string   `json:"requiredTools"`
	OptionalTools []string   `json:"optionalTools"`
	SystemPrompt  string     `json:"systemPrompt"`
	// Sandbox is the mode a session on the preset starts in: "read-only",
	// which DSH's sandbox enforces and the member may relax, or "" for the
	// session's own (docs/tech/team-catalogue.md).
	Sandbox string `json:"sandbox,omitempty"`
}

func toolList(is *Issues, list []string, field string) []string {
	if len(list) > 50 {
		is.Add("At most 50", "data", field)
	}
	out := make([]string, 0, len(list))
	for i, t := range list {
		t = strings.TrimSpace(t)
		if length(t) < 1 || length(t) > 100 {
			is.Add("Between 1 and 100 characters", "data", field, i)
		}
		out = append(out, t)
	}
	return out
}

func (p *PresetData) validate(is *Issues) {
	if p.Avatar != "" && !avatarID.MatchString(p.Avatar) {
		is.Add("A preset avatar's id", "data", "avatar")
	}
	maxLen(is, p.Description, 500, "data", "description")
	maxLen(is, p.Instructions, 4000, "data", "instructions")
	maxLen(is, p.OutputDescription, 2000, "data", "outputDescription")
	maxLen(is, p.SystemPrompt, 20_000, "data", "systemPrompt")
	if p.PluginDependencies == nil {
		p.PluginDependencies = []PluginDependency{}
	}
	if len(p.PluginDependencies) > 30 {
		is.Add("At most 30", "data", "pluginDependencies")
	}
	seen := map[string]bool{}
	for i, d := range p.PluginDependencies {
		if length(d.PluginConfigID) < 1 || length(d.PluginConfigID) > 100 {
			is.Add("Between 1 and 100 characters", "data", "pluginDependencies", i, "pluginConfigId")
		}
		if !semver.MatchString(d.Version) {
			is.Add("A semantic version", "data", "pluginDependencies", i, "version")
		}
		if seen[d.PluginConfigID] {
			is.Add("A plugin is listed twice.", "data", "pluginDependencies")
		}
		seen[d.PluginConfigID] = true
	}
	if p.Sandbox != "" && p.Sandbox != "read-only" {
		is.Add("read-only, or none", "data", "sandbox")
	}
	p.Skills = assetRefs(is, p.Skills, "skills")
	p.McpServers = assetRefs(is, p.McpServers, "mcpServers")
	p.RequiredTools = toolList(is, p.RequiredTools, "requiredTools")
	p.OptionalTools = toolList(is, p.OptionalTools, "optionalTools")
	tools := map[string]bool{}
	for _, t := range append(append([]string{}, p.RequiredTools...), p.OptionalTools...) {
		if tools[t] {
			is.Add("A tool is listed twice.", "data", "requiredTools")
			break
		}
		tools[t] = true
	}
}

// AssetRef names one of the team's items at one version.
type AssetRef struct {
	ConfigID string `json:"configId"`
	Version  int    `json:"version"`
}

func assetRefs(is *Issues, list []AssetRef, field string) []AssetRef {
	if list == nil {
		return []AssetRef{}
	}
	if len(list) > 30 {
		is.Add("At most 30", "data", field)
	}
	seen := map[string]bool{}
	for i, ref := range list {
		if length(ref.ConfigID) < 1 || length(ref.ConfigID) > 100 || ref.Version < 1 {
			is.Add("An item of the team and one of its versions", "data", field, i)
		}
		if seen[ref.ConfigID] {
			is.Add("An item is listed twice.", "data", field)
		}
		seen[ref.ConfigID] = true
	}
	return list
}

// McpCredential is one value a member supplies for a team MCP server on
// their own computer: the reference its headers name, and how to ask for it.
type McpCredential struct {
	Ref   string `json:"ref"`
	Label string `json:"label"`
	Help  string `json:"help"`
}

// McpData is a team MCP server as a template (docs/tech/team-catalogue.md):
// a remote server over Streamable HTTP whose headers hold no secret, only
// ${credential:REF} references to values each member keeps on their computer.
type McpData struct {
	ServerName  string            `json:"serverName"`
	Transport   string            `json:"transport"`
	URL         string            `json:"url"`
	Headers     map[string]string `json:"headers"`
	Credentials []McpCredential   `json:"credentials"`
	Description string            `json:"description"`
	// Icon is the server's own icon as a data URL, written by the server alone
	// (ADR 0103); what a caller sends is replaced.
	Icon string `json:"icon,omitempty"`
}

var (
	// McpServerName is a server's name, also its tools' namespace in DSH and
	// its key in another harness's settings.
	McpServerName = regexp.MustCompile(`^[a-z0-9]+(?:[-_][a-z0-9]+)*$`)
	// CredentialRef is DSH's credential grammar: a POSIX shell identifier.
	CredentialRef = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]{0,63}$`)
	// CredentialTemplate is a reference inside a header value.
	CredentialTemplate = regexp.MustCompile(`\$\{credential:([^}]*)\}`)
	headerName         = regexp.MustCompile(`^[A-Za-z0-9!#$%&'*+.^_|~-]{1,64}$`)
	// A query parameter named like one of these carries a secret in the URL.
	secretParam = regexp.MustCompile(`(?i)key|token|secret|password|auth|sig`)
)

// literalHeaders may hold a literal value: none of them carries a secret.
var literalHeaders = map[string]bool{"accept": true, "content-type": true, "mcp-protocol-version": true, "user-agent": true}

func (d *McpData) validate(is *Issues) {
	validIcon(d.Icon, is)
	if len(d.ServerName) > 64 || !McpServerName.MatchString(d.ServerName) {
		is.Add("A server name: lowercase letters and digits, single hyphens or underscores between them, at most 64", "data", "serverName")
	}
	if d.Transport == "" {
		d.Transport = "streamable-http"
	}
	if d.Transport != "streamable-http" {
		is.Add("streamable-http", "data", "transport")
	}
	if !mcpURL(d.URL) {
		is.Add("An https address, or http to this computer, with no user, password or secret in it", "data", "url")
	}
	maxLen(is, d.Description, 1000, "data", "description")
	if d.Headers == nil {
		d.Headers = map[string]string{}
	}
	if d.Credentials == nil {
		d.Credentials = []McpCredential{}
	}
	if len(d.Headers) > 20 {
		is.Add("At most 20", "data", "headers")
	}
	if len(d.Credentials) > 10 {
		is.Add("At most 10", "data", "credentials")
	}
	listed, used := map[string]bool{}, map[string]bool{}
	for i, c := range d.Credentials {
		if !CredentialRef.MatchString(c.Ref) || listed[c.Ref] {
			is.Add("A distinct reference: a letter or _, then letters, digits and _, at most 64", "data", "credentials", i, "ref")
		}
		listed[c.Ref] = true
		if length(c.Label) < 1 || length(c.Label) > 80 {
			is.Add("Between 1 and 80 characters", "data", "credentials", i, "label")
		}
		maxLen(is, c.Help, 300, "data", "credentials", i, "help")
	}
	for name, value := range d.Headers {
		if !headerName.MatchString(name) || length(value) > 1000 || strings.ContainsAny(value, "\r\n") {
			is.Add("A header name and a value of at most 1000 characters", "data", "headers", name)
			continue
		}
		refs := CredentialTemplate.FindAllStringSubmatch(value, -1)
		for _, m := range refs {
			if !listed[m[1]] {
				is.Add("Each ${credential:REF} names a listed credential", "data", "headers", name)
			}
			used[m[1]] = true
		}
		// A header with no reference holds its value literally, which only a header that carries no secret may.
		if len(refs) == 0 && !literalHeaders[strings.ToLower(name)] {
			is.Add("Put the secret in a credential: ${credential:REF}", "data", "headers", name)
		}
	}
	for i, c := range d.Credentials {
		if !used[c.Ref] {
			is.Add("A credential no header uses", "data", "credentials", i, "ref")
		}
	}
}

// mcpURL is an address a team MCP server may have: https, or http to the
// member's own computer; never a user, a password or a secret-looking query.
func mcpURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || len(raw) > 2000 || u.User != nil || u.Host == "" || u.Fragment != "" {
		return false
	}
	for name := range u.Query() {
		if secretParam.MatchString(name) {
			return false
		}
	}
	switch u.Scheme {
	case "https":
		return true
	case "http":
		host := u.Hostname()
		ip := net.ParseIP(host)
		return host == "localhost" || ip != nil && ip.IsLoopback()
	}
	return false
}

// SkillData is one uploaded skill archive (docs/tech/team-catalogue.md): the
// archive's id and digest, and what its SKILL.md and listing say, which the
// server holds equal to the archive when it is published.
type SkillData struct {
	ArchiveID   string   `json:"archiveId"`
	SHA256      string   `json:"sha256"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Files       []string `json:"files"`
	// Icon is the one the skill's folder declares, as a data URL, written by
	// the server alone from the archive (ADR 0103).
	Icon string `json:"icon,omitempty"`
}

// SkillName is a skill's name as the Agent Skills format and DSH take it:
// lowercase letters, digits and single hyphens, at most 64.
var SkillName = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

func (d *SkillData) validate(is *Issues) {
	validIcon(d.Icon, is)
	if len(d.ArchiveID) < 1 || len(d.ArchiveID) > 32 || !sha256Hex.MatchString(d.SHA256) {
		is.Add("An uploaded skill archive and its SHA-256 digest", "data", "archiveId")
	}
	if len(d.Name) > 64 || !SkillName.MatchString(d.Name) {
		is.Add("A skill name: lowercase letters, digits and single hyphens, at most 64", "data", "name")
	}
	if length(d.Description) < 1 || length(d.Description) > 1024 {
		is.Add("Between 1 and 1024 characters", "data", "description")
	}
	if d.Files == nil {
		d.Files = []string{}
	}
}

var sha256Hex = regexp.MustCompile(`^[a-f0-9]{64}$`)

// PluginData pins an npm package at one exact version.
type PluginData struct {
	PackageID     string   `json:"packageId,omitempty"`
	SHA256        string   `json:"sha256,omitempty"`
	Package       string   `json:"package"`
	Version       string   `json:"version"`
	ProvidesTools []string `json:"providesTools"`
	Description   string   `json:"description"`
	// Icon is the package's own icon as a data URL, written by the server
	// alone from the package (ADR 0103); what a caller sends is replaced.
	Icon string `json:"icon,omitempty"`
}

// itemIcon is an icon the server stored: an image data URL of at most 64 KiB.
var itemIcon = regexp.MustCompile(`^data:image/(?:svg\+xml|png|jpeg|webp|x-icon);base64,[A-Za-z0-9+/]+={0,2}$`)

func validIcon(icon string, is *Issues) {
	if icon != "" && (len(icon) > 90000 || !itemIcon.MatchString(icon)) {
		is.Add("An SVG, PNG, JPEG, WebP or ICO data URL", "data", "icon")
	}
}

func (p *PluginData) validate(is *Issues) {
	validIcon(p.Icon, is)
	if (p.PackageID == "") != (p.SHA256 == "") || len(p.PackageID) > 32 || (p.SHA256 != "" && !regexp.MustCompile(`^[a-f0-9]{64}$`).MatchString(p.SHA256)) {
		is.Add("A package and its SHA-256 digest are required together", "data", "packageId")
	}
	if !npmPackage.MatchString(p.Package) {
		is.Add("An npm package name", "data", "package")
	}
	if !semver.MatchString(p.Version) {
		is.Add("A semantic version", "data", "version")
	}
	if p.ProvidesTools == nil {
		p.ProvidesTools = []string{}
	}
	if len(p.ProvidesTools) > 100 {
		is.Add("At most 100", "data", "providesTools")
	}
	for i, t := range p.ProvidesTools {
		p.ProvidesTools[i] = strings.TrimSpace(t)
		if length(p.ProvidesTools[i]) < 1 || length(p.ProvidesTools[i]) > 100 {
			is.Add("Between 1 and 100 characters", "data", "providesTools", i)
		}
	}
	maxLen(is, p.Description, 1000, "data", "description")
}

var (
	modelID      = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$`)
	notInModelID = regexp.MustCompile(`[^A-Za-z0-9._:-]+`)
)

// ModelIDOf is the id a model gets from the upstream model it calls (ADR
// 0080): its last path segment, any run of other characters turned into -,
// at most 64 characters, starting and ending with a letter or digit.
func ModelIDOf(upstream string) string {
	if i := strings.LastIndex(upstream, "/"); i >= 0 {
		upstream = upstream[i+1:]
	}
	id := strings.Trim(notInModelID.ReplaceAllString(upstream, "-"), "._:-")
	id = strings.TrimRight(id[:min(len(id), 64)], "._:-")
	if id == "" {
		return "model"
	}
	return id
}

// ConfigInput is a configuration as a member or administrator writes it: its kind, name and
// the kind's data. Data is checked strictly: an unknown field is refused.
type ConfigInput struct {
	MemberAsset bool   `json:"memberAsset,omitempty"`
	Kind        string `json:"kind"`
	Name        string `json:"name"`
	// ModelID is a model's id in DSH (ADR 0080); left out, a new model's is
	// derived from data.model and an edited one keeps its own.
	ModelID string          `json:"modelId,omitempty"`
	Data    json.RawMessage `json:"data"`

	Model  *ModelData  `json:"-"`
	Preset *PresetData `json:"-"`
	Plugin *PluginData `json:"-"`
	Skill  *SkillData  `json:"-"`
	Mcp    *McpData    `json:"-"`
}

// Validate parses Data for the kind and holds it to the kind's rules.
func (c *ConfigInput) Validate() error {
	var is Issues
	c.Name = strings.TrimSpace(c.Name)
	if length(c.Name) < 1 || length(c.Name) > 120 {
		is.Add("Between 1 and 120 characters", "name")
	}
	if c.ModelID != "" && (c.Kind != "model" || !modelID.MatchString(c.ModelID)) {
		is.Add("A model's id: a letter or digit, then letters, digits and . _ : -, at most 64", "modelId")
	}
	strict := func(v any) bool {
		dec := json.NewDecoder(bytes.NewReader(c.Data))
		dec.DisallowUnknownFields()
		if len(c.Data) == 0 || dec.Decode(v) != nil {
			is.Add("Invalid data for this kind", "data")
			return false
		}
		return true
	}
	switch c.Kind {
	case "model":
		c.Model = &ModelData{}
		if strict(c.Model) {
			c.Model.validate(&is)
		}
	case "preset":
		c.Preset = &PresetData{}
		if strict(c.Preset) {
			c.Preset.validate(&is)
		}
	case "plugin":
		c.Plugin = &PluginData{}
		if strict(c.Plugin) {
			c.Plugin.validate(&is)
		}
	case "skill":
		c.Skill = &SkillData{}
		if strict(c.Skill) {
			c.Skill.validate(&is)
		}
	case "mcp":
		c.Mcp = &McpData{}
		if strict(c.Mcp) {
			c.Mcp.validate(&is)
		}
	default:
		is.Add("One of model, preset, plugin, skill, mcp", "kind")
	}
	return is.Err()
}

// Canonical is the data as stored and answered: what the rules normalized,
// defaults filled in.
func (c *ConfigInput) Canonical() json.RawMessage {
	var v any
	switch {
	case c.Model != nil:
		v = c.Model
	case c.Preset != nil:
		v = c.Preset
	case c.Plugin != nil:
		v = c.Plugin
	case c.Skill != nil:
		v = c.Skill
	case c.Mcp != nil:
		v = c.Mcp
	}
	b, _ := json.Marshal(v)
	return b
}

// ProviderUpdate is PUT /api/teams/:teamId/providers/:id. The name stays,
// since team models refer to it; a key left out stays as it was.
type ProviderUpdate struct {
	BaseURL string  `json:"baseUrl"`
	APIKey  *string `json:"apiKey"`
}

func (p *ProviderUpdate) Validate() error {
	var is Issues
	if !ValidBaseURL(p.BaseURL) {
		is.Add("An http or https URL with no credentials, query or fragment", "baseUrl")
	}
	if p.APIKey != nil {
		*p.APIKey = strings.TrimSpace(*p.APIKey)
		if length(*p.APIKey) < 1 || length(*p.APIKey) > 4096 {
			is.Add("Between 1 and 4096 characters", "apiKey")
		}
	}
	return is.Err()
}

// UpdateConfig is PATCH /api/teams/:teamId/configs/:id: the whole
// configuration again, and the version it was read at.
type UpdateConfig struct {
	ConfigInput
	Version int `json:"version"`
}

func (u *UpdateConfig) Validate() error {
	err := u.ConfigInput.Validate()
	if u.Version < 1 {
		var is Issues
		if inv, ok := err.(*Invalid); ok {
			is = inv.Issues
		}
		is.Add("A positive whole number", "version")
		return is.Err()
	}
	return err
}

// AddMember is POST /api/teams/:teamId/members, where the instance holds
// passwords.
type AddMember struct {
	Email string `json:"email"`
}

func (a *AddMember) Validate() error {
	var is Issues
	email, ok := Email(a.Email)
	if !ok {
		is.Add("An email address", "email")
	}
	a.Email = email
	return is.Err()
}

// RedeemInvite is POST /api/invites/redeem.
type RedeemInvite struct {
	Token string `json:"token"`
}

func (r *RedeemInvite) Validate() error {
	var is Issues
	if len(r.Token) < 32 || len(r.Token) > 100 {
		is.Add("An invitation token", "token")
	}
	return is.Err()
}

// Locales are the interface languages (packages/shared/src/locales.ts).
var Locales = []string{"en", "zh-CN"}

// UpdateProfile is PATCH /api/profile: any field, a value or null; a
// handle cannot be cleared.
type UpdateProfile struct {
	Name   Optional[string] `json:"name"`
	Locale Optional[string] `json:"locale"`
	Handle Optional[string] `json:"handle"`
}

func (u *UpdateProfile) Validate() error {
	var is Issues
	if u.Name.Set && u.Name.Value != nil {
		*u.Name.Value = strings.TrimSpace(*u.Name.Value)
		if length(*u.Name.Value) < 1 || length(*u.Name.Value) > 80 {
			is.Add("Between 1 and 80 characters", "name")
		}
	}
	if u.Locale.Set && u.Locale.Value != nil && !IsLocale(*u.Locale.Value) {
		is.Add("One of en, zh-CN", "locale")
	}
	if err := is.Err(); err != nil {
		return err
	}
	if u.Handle.Set {
		if u.Handle.Value == nil {
			return E(http.StatusBadRequest, HandleInvalid)
		}
		*u.Handle.Value = strings.ToLower(strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(*u.Handle.Value), "@")))
		if !IsHandle(*u.Handle.Value) {
			return E(http.StatusBadRequest, HandleInvalid)
		}
	}
	return nil
}

// A handle (ADR 0083) is 2 to 32 of a-z, 0-9, - and _, starting and ending
// with a letter or digit, and not one of the reserved words: those that
// address a group or could pass for the product.
var (
	handleShape     = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,30}[a-z0-9]$`)
	notInHandle     = regexp.MustCompile(`[^a-z0-9_-]+`)
	reservedHandles = []string{
		"all", "everyone", "here", "channel", "team", "members", "admin", "admins", "administrator",
		"root", "system", "support", "privacy", "security", "dsh", "teamwork", "deepseek", "me", "you",
		"null", "undefined", "none",
	}
)

// IsHandle is whether h is a handle an account may hold.
func IsHandle(h string) bool {
	return handleShape.MatchString(h) && !slices.Contains(reservedHandles, h)
}

// HandleOf is the handle an account starts from: its email's local part,
// else its name, lower-cased, each run of other characters turned into -,
// at most 28 characters so a -2 still fits. It is "" when neither gives a
// handle; the account then gets a random one (db.FreeHandle).
func HandleOf(email, name *string) string {
	for i, v := range []*string{email, name} {
		if v == nil {
			continue
		}
		s := strings.ToLower(*v)
		if at := strings.LastIndexByte(s, '@'); i == 0 && at >= 0 {
			s = s[:at]
		}
		h := strings.Trim(notInHandle.ReplaceAllString(s, "-"), "_-")
		h = strings.TrimRight(h[:min(len(h), 28)], "_-")
		if IsHandle(h) {
			return h
		}
	}
	return ""
}

// IsLocale is whether s is one of Locales.
func IsLocale(s string) bool {
	return slices.Contains(Locales, s)
}

// ChooseLocale is POST /api/locale.
type ChooseLocale struct {
	Locale string `json:"locale"`
}

func (c *ChooseLocale) Validate() error {
	var is Issues
	if !IsLocale(c.Locale) {
		is.Add("One of en, zh-CN", "locale")
	}
	return is.Err()
}

// Optional is a field that may be absent, null, or a value.
type Optional[T any] struct {
	Set   bool
	Value *T
}

func (o *Optional[T]) UnmarshalJSON(b []byte) error {
	o.Set = true
	if string(b) == "null" {
		o.Value = nil
		return nil
	}
	var v T
	if err := json.Unmarshal(b, &v); err != nil {
		return err
	}
	o.Value = &v
	return nil
}

// DeleteTeam is DELETE /api/teams/{teamId}: confirm is the team's name.
type DeleteTeam struct {
	Confirm string `json:"confirm"`
}

// TeamName is PUT /api/teams/{teamId}/name: the team's new name, trimmed, as
// a new team's is.
type TeamName struct {
	Name string `json:"name"`
}

func (t *TeamName) Validate() error {
	var is Issues
	name(&is, &t.Name, "name")
	return is.Err()
}

// TeamIcon is PUT /api/teams/{teamId}/icon: one of the clients' backgrounds,
// `tw:{id}`, or null for the one the team's id picks.
// Face is the account choosing one of the clients' drawn faces (ADR 0089).
type Face struct {
	Face string `json:"face"`
}

type TeamIcon struct {
	Icon *string `json:"icon"`
}

func (d *DeleteTeam) Validate() error {
	var is Issues
	if length(d.Confirm) < 1 || length(d.Confirm) > 320 {
		is.Add("The team's name", "confirm")
	}
	return is.Err()
}

// DeleteAccount is DELETE /api/profile: confirm is the account's email.
type DeleteAccount struct {
	Confirm string `json:"confirm"`
}

func (d *DeleteAccount) Validate() error {
	var is Issues
	if length(d.Confirm) < 1 || length(d.Confirm) > 320 {
		is.Add("The account's email", "confirm")
	}
	return is.Err()
}

// CreateGatewayKey is POST /api/teams/{teamId}/gateway-keys
// (docs/adr/0096-gateway-keys.md): a name its member will recognise, and how
// many days it lives, at most a year.
type CreateGatewayKey struct {
	Name          string `json:"name"`
	ExpiresInDays int    `json:"expiresInDays"`
}

func (c *CreateGatewayKey) Validate() error {
	var is Issues
	c.Name = strings.TrimSpace(c.Name)
	if length(c.Name) < 1 || length(c.Name) > 64 {
		is.Add("Between 1 and 64 characters", "name")
	}
	if c.ExpiresInDays < 1 || c.ExpiresInDays > 365 {
		is.Add("A whole number from 1 to 365", "expiresInDays")
	}
	return is.Err()
}
