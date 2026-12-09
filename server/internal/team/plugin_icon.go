package team

import (
	"archive/tar"
	"compress/gzip"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"path"
	"regexp"
	"strings"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/pluginpackage"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// A plugin's icon is read from its package as native DSH reads it
// (@deepseek-ai/dsh-app-boot, readPluginMeta): package.json's `icon`, a file
// path inside the package, or else the file the package exports as `./icon`;
// SVG, PNG, JPEG or WebP. The server alone writes it (ADR 0103): from an
// uploaded package's archive, or from the npm registry's tarball of a pinned
// version. An icon it cannot find, read or fit is no icon, never an error.

// MaxPluginIcon is the largest icon file kept, smaller than DSH's 256 KiB
// because every member's snapshot carries it.
const MaxPluginIcon = 64 << 10

// npmFetchTimeout bounds the one registry request a save may wait on.
const npmFetchTimeout = 5 * time.Second

var iconTypes = map[string]string{".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}

var topManifest = regexp.MustCompile(`^([^/]+)/package\.json$`)

// iconFromTarball reads a package tarball without extracting or running it
// and answers its icon as a data URL, or "".
func iconFromTarball(input io.Reader) string {
	gz, err := gzip.NewReader(input)
	if err != nil {
		return ""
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
				return ""
			}
			if manifest, err = io.ReadAll(tr); err != nil {
				return ""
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
		return ""
	}
	file := iconPath(manifest)
	if file == "" || strings.Contains(file, ":") || strings.HasPrefix(file, "/") || strings.Contains(file, "\\") {
		return ""
	}
	target := path.Join(root, file)
	if !strings.HasPrefix(target, root+"/") {
		return ""
	}
	data, ok := images[target]
	if !ok || len(data) == 0 {
		return ""
	}
	return "data:" + iconTypes[strings.ToLower(path.Ext(target))] + ";base64," + base64.StdEncoding.EncodeToString(data)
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

// pluginIcon is the icon a plugin's data gets on publication. An edit that
// keeps the package and version keeps the icon it has, so renaming fetches
// nothing; otherwise, and for an item saved before it had one, it is read
// from the uploaded archive or the registry.
func (s *Service) pluginIcon(ctx context.Context, teamID, configID string, p *wire.PluginData) string {
	if configID != "" {
		if current, err := s.DB.TeamConfig.Query().Where(teamconfig.ID(configID), teamconfig.TeamID(teamID)).Only(ctx); err == nil {
			var old wire.PluginData
			if json.Unmarshal(current.Data, &old) == nil && old.Icon != "" && old.Package == p.Package && old.Version == p.Version && old.PackageID == p.PackageID {
				return old.Icon
			}
		}
	}
	if p.PackageID != "" {
		r, err := s.DB.PluginPackage.Query().Where(pluginpackage.ID(p.PackageID), pluginpackage.TeamID(teamID)).Only(ctx)
		if err != nil {
			return ""
		}
		f, err := s.PackageFile(ctx, r)
		if err != nil {
			return ""
		}
		defer f.Close()
		return iconFromTarball(f)
	}
	return s.npmIcon(ctx, p.Package, p.Version)
}

// npmIcon reads the icon from the registry's tarball of one exact version.
// The address is built from the validated name and version, never taken from
// the registry's own answer.
func (s *Service) npmIcon(ctx context.Context, pkg, version string) string {
	if s.NpmRegistry == "" {
		return ""
	}
	base := pkg[strings.LastIndex(pkg, "/")+1:]
	url := fmt.Sprintf("%s/%s/-/%s-%s.tgz", strings.TrimRight(s.NpmRegistry, "/"), pkg, base, version)
	ctx, cancel := context.WithTimeout(ctx, npmFetchTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return ""
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		slog.Debug("plugin icon: registry unreachable", "package", pkg, "error", err)
		return ""
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return ""
	}
	return iconFromTarball(io.LimitReader(res.Body, MaxPackageSize))
}
