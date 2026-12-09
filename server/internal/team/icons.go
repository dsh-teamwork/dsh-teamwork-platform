package team

import (
	"archive/tar"
	"bufio"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/netip"
	"net/url"
	"path"
	"regexp"
	"sort"
	"strings"
	"time"

	"golang.org/x/net/publicsuffix"
	"gopkg.in/yaml.v3"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/pluginpackage"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/skillarchive"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// An item's icon is read from where the item comes from, by the server alone
// (ADR 0103), and stored in its data as a data URL:
//
//   - a plugin's from its package, as native DSH reads it
//     (@deepseek-ai/dsh-app-boot, readPluginMeta): package.json's `icon`, a
//     file path inside the package, or else the file it exports as `./icon`;
//     from an uploaded package's archive, or the npm registry's tarball of a
//     pinned version;
//   - a skill's from its uploaded folder: SKILL.md's `icon`, else the
//     `icon_small` or `icon_large` its agents/openai.yaml gives as Codex reads
//     it, else an `icon.svg`, `.png`, `.webp` or `.jpg` beside SKILL.md;
//   - an MCP server's from the server's own answer to `initialize`
//     (serverInfo.icons), asked with no credential, else its site's
//     /favicon.ico, then its registrable domain's.
//
// Every file is checked to be an SVG, PNG, JPEG, WebP or ICO image by its
// bytes. An icon it cannot find, read or fit is no icon, never an error.

// MaxPluginIcon is the largest icon file kept, smaller than DSH's 256 KiB
// because every member's snapshot carries it.
const MaxPluginIcon = 64 << 10

// npmFetchTimeout bounds the one registry request a save may wait on.
const npmFetchTimeout = 5 * time.Second

// mcpIconTimeout bounds everything an MCP server's icon may wait on, and
// mcpInitializeTimeout the server's own answer within it.
const (
	mcpIconTimeout       = 8 * time.Second
	mcpInitializeTimeout = 5 * time.Second
)

var iconTypes = map[string]string{".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}

// iconDataURL is an image file as a data URL, by what its bytes are, or "".
func iconDataURL(data []byte) string {
	if len(data) == 0 || len(data) > MaxPluginIcon {
		return ""
	}
	var kind string
	head := data[:min(len(data), 1024)]
	switch sniffed := http.DetectContentType(data); {
	case sniffed == "image/png" || sniffed == "image/jpeg" || sniffed == "image/webp" || sniffed == "image/x-icon":
		kind = sniffed
	case bytes.Contains(head, []byte("<svg")) && !bytes.Contains(bytes.ToLower(head), []byte("<html")):
		kind = "image/svg+xml"
	default:
		return ""
	}
	return "data:" + kind + ";base64," + base64.StdEncoding.EncodeToString(data)
}

// relativeIcon is a declared icon path as a clean path inside a folder, or
// "" for one that is absolute, a URL, or leaves the folder.
func relativeIcon(file string) string {
	if file == "" || strings.Contains(file, ":") || strings.HasPrefix(file, "/") || strings.Contains(file, "\\") {
		return ""
	}
	clean := path.Clean(strings.TrimPrefix(file, "./"))
	if clean == "." || clean == ".." || strings.HasPrefix(clean, "../") {
		return ""
	}
	return clean
}

// previous is the stored data of the item being edited, read into v.
func (s *Service) previous(ctx context.Context, teamID, configID string, v any) bool {
	if configID == "" {
		return false
	}
	current, err := s.DB.TeamConfig.Query().Where(teamconfig.ID(configID), teamconfig.TeamID(teamID)).Only(ctx)
	return err == nil && json.Unmarshal(current.Data, v) == nil
}

var topManifest = regexp.MustCompile(`^([^/]+)/package\.json$`)

// packageFacts is what a plugin's data takes from its package.json: its icon
// as a data URL and its description, each "" where it has none.
type packageFacts struct{ icon, description string }

// factsFromTarball reads a package tarball without extracting or running it.
func factsFromTarball(input io.Reader) packageFacts {
	gz, err := gzip.NewReader(input)
	if err != nil {
		return packageFacts{}
	}
	defer gz.Close()
	tr := tar.NewReader(&io.LimitedReader{R: gz, N: MaxExpandedSize})
	var root string
	var manifest []byte
	images := map[string][]byte{}
	for entries := 0; entries < MaxPackageEntries; entries++ {
		h, err := tr.Next()
		if err != nil {
			break
		}
		if h.Typeflag != tar.TypeReg && h.Typeflag != tar.TypeRegA {
			continue
		}
		name := path.Clean(h.Name)
		if m := topManifest.FindStringSubmatch(name); m != nil && manifest == nil {
			if h.Size > 65536 {
				return packageFacts{}
			}
			if manifest, err = io.ReadAll(tr); err != nil {
				return packageFacts{}
			}
			root = m[1]
			continue
		}
		if _, ok := iconTypes[strings.ToLower(path.Ext(name))]; ok && h.Size <= MaxPluginIcon && len(images) < 64 {
			if data, err := io.ReadAll(tr); err == nil {
				images[name] = data
			}
		}
	}
	if manifest == nil {
		return packageFacts{}
	}
	var m struct {
		Description any `json:"description"`
	}
	json.Unmarshal(manifest, &m)
	facts := packageFacts{}
	if d, ok := m.Description.(string); ok {
		facts.description = truncateRunes(strings.TrimSpace(d), 1000)
	}
	if file := relativeIcon(iconPath(manifest)); file != "" {
		facts.icon = iconDataURL(images[root+"/"+file])
	}
	return facts
}

// truncateRunes keeps at most n characters of s.
func truncateRunes(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

// iconPath is where package.json puts the icon: its `icon`, which DSH takes
// first, or the target it exports as `./icon` (a string, or a condition map's
// default, import or require).
func iconPath(manifest []byte) string {
	var m struct {
		Icon    any                        `json:"icon"`
		Exports map[string]json.RawMessage `json:"exports"`
	}
	if json.Unmarshal(manifest, &m) != nil {
		// `exports` may be a string or a list; only `icon` can then name one.
		var only struct {
			Icon any `json:"icon"`
		}
		if json.Unmarshal(manifest, &only) != nil {
			return ""
		}
		m.Icon = only.Icon
	}
	if icon, ok := m.Icon.(string); ok && icon != "" {
		return icon
	}
	raw, ok := m.Exports["./icon"]
	if !ok {
		return ""
	}
	var target string
	if json.Unmarshal(raw, &target) == nil {
		return target
	}
	var conditions map[string]json.RawMessage
	if json.Unmarshal(raw, &conditions) != nil {
		return ""
	}
	for _, key := range []string{"default", "import", "require"} {
		if json.Unmarshal(conditions[key], &target) == nil && target != "" {
			return target
		}
	}
	return ""
}

// pluginFacts sets what a plugin's data takes from its package on
// publication: the icon, which replaces whatever the caller sent (ADR 0103),
// and the description where the caller left it empty, so an admin pinning an
// npm version need type no more than its name. An edit that keeps the package
// and version keeps what it has, so renaming fetches nothing; otherwise, and
// for an item saved before it had an icon, both are read from the uploaded
// archive or the registry.
func (s *Service) pluginFacts(ctx context.Context, teamID, configID string, p *wire.PluginData) {
	var old wire.PluginData
	if s.previous(ctx, teamID, configID, &old) && old.Icon != "" && old.Package == p.Package && old.Version == p.Version && old.PackageID == p.PackageID {
		p.Icon = old.Icon
		return
	}
	facts := packageFacts{}
	if p.PackageID != "" {
		if r, err := s.DB.PluginPackage.Query().Where(pluginpackage.ID(p.PackageID), pluginpackage.TeamID(teamID)).Only(ctx); err == nil {
			if f, err := s.PackageFile(ctx, r); err == nil {
				facts = factsFromTarball(f)
				f.Close()
			}
		}
	} else {
		facts = s.npmFacts(ctx, p.Package, p.Version)
	}
	p.Icon = facts.icon
	if p.Description == "" {
		p.Description = facts.description
	}
}

// npmFacts reads the registry's tarball of one exact version. The address is
// built from the validated name and version, never taken from the registry's
// own answer.
func (s *Service) npmFacts(ctx context.Context, pkg, version string) packageFacts {
	if s.NpmRegistry == "" {
		return packageFacts{}
	}
	base := pkg[strings.LastIndex(pkg, "/")+1:]
	url := fmt.Sprintf("%s/%s/-/%s-%s.tgz", strings.TrimRight(s.NpmRegistry, "/"), pkg, base, version)
	ctx, cancel := context.WithTimeout(ctx, npmFetchTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return packageFacts{}
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		slog.Debug("plugin icon: registry unreachable", "package", pkg, "error", err)
		return packageFacts{}
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return packageFacts{}
	}
	return factsFromTarball(io.LimitReader(res.Body, MaxPackageSize))
}

// skillIcon is the icon a skill's data gets on publication: the one it had
// while its archive is the same, else read from the archive.
func (s *Service) skillIcon(ctx context.Context, teamID, configID string, d *wire.SkillData) string {
	var old wire.SkillData
	if s.previous(ctx, teamID, configID, &old) && old.Icon != "" && old.ArchiveID == d.ArchiveID {
		return old.Icon
	}
	row, err := s.DB.SkillArchive.Query().Where(skillarchive.ID(d.ArchiveID), skillarchive.TeamID(teamID)).Only(ctx)
	if err != nil {
		return ""
	}
	f, err := s.SkillArchiveFile(ctx, row)
	if err != nil {
		return ""
	}
	defer f.Close()
	return iconFromSkill(f)
}

// skillIconFiles are the names an icon beside SKILL.md may have, in the order
// they are taken.
var skillIconFiles = []string{"icon.svg", "icon.png", "icon.webp", "icon.jpg", "icon.jpeg"}

// iconFromSkill reads a skill's archive, which InspectSkill already held to
// its rules, and answers the icon its folder declares or holds, or "".
func iconFromSkill(input io.Reader) string {
	gz, err := gzip.NewReader(input)
	if err != nil {
		return ""
	}
	defer gz.Close()
	tr := tar.NewReader(&io.LimitedReader{R: gz, N: MaxSkillExpanded})
	var manifest, codex []byte
	images := map[string][]byte{}
	for {
		h, err := tr.Next()
		if err != nil {
			break
		}
		if h.Typeflag != tar.TypeReg && h.Typeflag != tar.TypeRegA {
			continue
		}
		name := path.Clean(strings.TrimPrefix(h.Name, "./"))
		switch {
		case name == "SKILL.md" && h.Size <= 1<<20:
			manifest, _ = io.ReadAll(tr)
		case name == "agents/openai.yaml" && h.Size <= 64<<10:
			codex, _ = io.ReadAll(tr)
		case iconTypes[strings.ToLower(path.Ext(name))] != "" && h.Size <= MaxPluginIcon && len(images) < 64:
			if data, err := io.ReadAll(tr); err == nil {
				images[name] = data
			}
		}
	}
	candidates := []string{frontMatterField(manifest, "icon")}
	var openai struct {
		Interface struct {
			IconSmall string `yaml:"icon_small"`
			IconLarge string `yaml:"icon_large"`
		} `yaml:"interface"`
	}
	if yaml.Unmarshal(codex, &openai) == nil {
		candidates = append(candidates, openai.Interface.IconSmall, openai.Interface.IconLarge)
	}
	candidates = append(candidates, skillIconFiles...)
	for _, c := range candidates {
		if file := relativeIcon(c); file != "" {
			if icon := iconDataURL(images[file]); icon != "" {
				return icon
			}
		}
	}
	return ""
}

// mcpIcon is the icon an MCP server's data gets on publication: the one it
// had while its address is the same, else asked of the server and its site.
// Every request goes through the provider network rule (ADR 0006), carries
// no credential and no header of the template, and none is sent anywhere
// but the server's own host and its registrable domain.
func (s *Service) mcpIcon(ctx context.Context, teamID, configID string, d *wire.McpData) string {
	var old wire.McpData
	if s.previous(ctx, teamID, configID, &old) && old.Icon != "" && old.URL == d.URL {
		return old.Icon
	}
	u, err := url.Parse(d.URL)
	if !s.McpIcons || s.Network == nil || err != nil || u.Host == "" {
		return ""
	}
	ctx, cancel := context.WithTimeout(ctx, mcpIconTimeout)
	defer cancel()
	client := s.Network.Client()
	// A site's favicon often redirects (to www, to a CDN); the dialer still
	// refuses any address the rule does not allow.
	client.CheckRedirect = func(_ *http.Request, via []*http.Request) error {
		if len(via) >= 3 {
			return http.ErrUseLastResponse
		}
		return nil
	}
	if icon := declaredMcpIcon(ctx, client, u); icon != "" {
		return icon
	}
	sites := []string{u.Scheme + "://" + u.Host}
	if _, err := netip.ParseAddr(u.Hostname()); err != nil { // a name, which has a registrable domain
		if domain, err := publicsuffix.EffectiveTLDPlusOne(u.Hostname()); err == nil && domain != u.Hostname() {
			sites = append(sites, "https://"+domain)
		}
	}
	for _, site := range sites {
		if icon := fetchIcon(ctx, client, site+"/favicon.ico"); icon != "" {
			return icon
		}
	}
	return ""
}

// declaredMcpIcon asks the server to initialize, as a client would before
// signing in, and takes the first icon its serverInfo lists that is not for
// a dark theme, else any. A server that wants a credential first answers
// nothing usable, which is no icon.
func declaredMcpIcon(ctx context.Context, client *http.Client, u *url.URL) string {
	// The favicon keeps what initialize leaves of the whole budget.
	ctx, cancel := context.WithTimeout(ctx, mcpInitializeTimeout)
	defer cancel()
	body := `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"dsh-teamwork","version":"1"}}}`
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, u.String(), strings.NewReader(body))
	if err != nil {
		return ""
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	res, err := client.Do(req)
	if err != nil {
		return ""
	}
	defer res.Body.Close()
	if session := res.Header.Get("Mcp-Session-Id"); session != "" {
		defer endMcpSession(ctx, client, u, session)
	}
	if res.StatusCode != http.StatusOK {
		return ""
	}
	// A streamable HTTP server answers as one JSON body or as events, on a
	// stream it may keep open: the first event that answers is enough.
	answer := io.LimitReader(res.Body, 256<<10)
	if !strings.HasPrefix(res.Header.Get("Content-Type"), "text/event-stream") {
		raw, err := io.ReadAll(answer)
		if err != nil {
			return ""
		}
		icon, _ := iconInEvent(ctx, client, u, raw)
		return icon
	}
	lines := bufio.NewScanner(answer)
	lines.Buffer(make([]byte, 0, 64<<10), 256<<10)
	for lines.Scan() {
		if data, ok := bytes.CutPrefix(lines.Bytes(), []byte("data:")); ok {
			if icon, answered := iconInEvent(ctx, client, u, bytes.TrimSpace(data)); answered {
				return icon
			}
		}
	}
	return ""
}

// iconInEvent reads one JSON-RPC message: whether it is the answer, and the
// first icon it lists that is not for a dark theme, else any, that can be read.
func iconInEvent(ctx context.Context, client *http.Client, u *url.URL, m []byte) (string, bool) {
	var answer struct {
		ID     json.RawMessage `json:"id"`
		Result struct {
			ServerInfo struct {
				Icons []struct {
					Src   string `json:"src"`
					Theme string `json:"theme"`
				} `json:"icons"`
			} `json:"serverInfo"`
		} `json:"result"`
	}
	if json.Unmarshal(m, &answer) != nil || len(answer.ID) == 0 {
		return "", false
	}
	icons := answer.Result.ServerInfo.Icons
	sort.SliceStable(icons, func(i, j int) bool { return icons[i].Theme != "dark" && icons[j].Theme == "dark" })
	for _, icon := range icons[:min(len(icons), 8)] {
		if found := iconAt(ctx, client, u, icon.Src); found != "" {
			return found, true
		}
	}
	return "", true
}

// iconAt reads an icon a server lists: a data URL as it is, or an https
// address (http only where the server's own address is).
func iconAt(ctx context.Context, client *http.Client, server *url.URL, src string) string {
	if rest, ok := strings.CutPrefix(src, "data:"); ok {
		meta, payload, ok := strings.Cut(rest, ",")
		if !ok || !strings.HasSuffix(meta, ";base64") {
			return ""
		}
		data, err := base64.StdEncoding.DecodeString(payload)
		if err != nil {
			return ""
		}
		return iconDataURL(data)
	}
	target, err := server.Parse(src)
	if err != nil || (target.Scheme != "https" && target.Scheme != server.Scheme) || target.User != nil {
		return ""
	}
	return fetchIcon(ctx, client, target.String())
}

// fetchIcon reads one image of at most MaxPluginIcon bytes.
func fetchIcon(ctx context.Context, client *http.Client, address string) string {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return ""
	}
	res, err := client.Do(req)
	if err != nil {
		return ""
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return ""
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, MaxPluginIcon+1))
	if err != nil {
		return ""
	}
	return iconDataURL(data)
}

// endMcpSession ends the session initialize opened, as a polite client does.
func endMcpSession(ctx context.Context, client *http.Client, u *url.URL, session string) {
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, u.String(), nil)
	if err != nil {
		return
	}
	req.Header.Set("Mcp-Session-Id", session)
	if res, err := client.Do(req); err == nil {
		res.Body.Close()
	}
}
