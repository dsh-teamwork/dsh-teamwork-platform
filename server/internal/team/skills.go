package team

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path"
	"strings"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/configrevision"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/skillarchive"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/ids"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// A skill archive's limits (docs/tech/team-catalogue.md, "Validation"): packed,
// files, and unpacked.
const (
	MaxSkillSize     int64 = 5 << 20
	MaxSkillFiles          = 200
	MaxSkillExpanded int64 = 20 << 20
)

// skillObjects is the object kind a skill archive's bytes are stored under:
// teams/{team}/skills/{id}.
const skillObjects = "skills"

// SkillArchiveView is an uploaded archive: what a skill's data copies.
type SkillArchiveView struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	SHA256      string   `json:"sha256"`
	Size        int64    `json:"size"`
	Files       []string `json:"files"`
}

func skillArchiveView(r *ent.SkillArchive) SkillArchiveView {
	return SkillArchiveView{r.ID, r.Name, r.Description, r.Sha256, r.Size, r.Files}
}

// InspectSkill reads a gzipped tar of a skill's folder, whose root holds its
// SKILL.md, without extracting or running anything: regular files and folders
// only, no path outside the root, nothing that looks like a secret, and a
// front matter with a name and a description.
func InspectSkill(input io.Reader) (name, description string, files []string, err error) {
	unsafe := func() (string, string, []string, error) { return "", "", nil, wire.E(400, "unsafe_skill") }
	// What is not a gzipped tar at all is the wrong format, worded apart from an unsafe archive.
	gz, err := gzip.NewReader(input)
	if err != nil {
		return "", "", nil, wire.E(400, "invalid_skill_format")
	}
	defer gz.Close()
	limited := &io.LimitedReader{R: gz, N: MaxSkillExpanded + 1}
	tr := tar.NewReader(limited)
	seen := map[string]bool{}
	files = []string{}
	var manifest []byte
	for {
		h, err := tr.Next()
		if err == io.EOF {
			break
		}
		// Nothing readable as a tar's first entry: the wrong format, not an unsafe archive.
		if err != nil && len(seen) == 0 {
			return "", "", nil, wire.E(400, "invalid_skill_format")
		}
		if err != nil {
			return unsafe()
		}
		name := strings.TrimPrefix(strings.TrimSuffix(h.Name, "/"), "./")
		if name == "." && h.Typeflag == tar.TypeDir {
			continue
		}
		if name == "" || name != path.Clean(name) || path.IsAbs(name) || name == ".." || strings.HasPrefix(name, "../") ||
			strings.ContainsAny(name, ":\\") || !utf8.ValidString(name) || len(name) > 255 || seen[name] || h.Size < 0 {
			return unsafe()
		}
		seen[name] = true
		switch h.Typeflag {
		case tar.TypeDir:
			continue
		case tar.TypeReg, tar.TypeRegA:
		default:
			return unsafe()
		}
		if len(files) >= MaxSkillFiles || secretFile(name) {
			return unsafe()
		}
		data, err := io.ReadAll(io.LimitReader(tr, MaxSkillExpanded+1))
		if err != nil || limited.N <= 0 || privateKey.Match(data) {
			return unsafe()
		}
		files = append(files, name)
		if name == "SKILL.md" {
			manifest = data
		}
	}
	tail, err := io.ReadAll(limited)
	if err != nil || limited.N <= 0 || len(bytes.Trim(tail, "\x00")) > 0 {
		return unsafe()
	}
	name, description, problem := skillFrontMatter(manifest)
	if problem != "" {
		return "", "", nil, wire.E(400, problem)
	}
	return name, description, files, nil
}

// skillFrontMatter is a SKILL.md's name and description, or the error code
// that says which one is wrong: invalid_skill without a SKILL.md at all.
func skillFrontMatter(text []byte) (name, description, problem string) {
	if text == nil {
		return "", "", "invalid_skill"
	}
	name, description = frontMatterField(text, "name"), frontMatterField(text, "description")
	// teamwork and teamwork-… are the Teamwork plugin's and CLI's own skills, which a team skill would shadow.
	reserved := name == "teamwork" || strings.HasPrefix(name, "teamwork-")
	switch {
	case len(name) > 64 || !wire.SkillName.MatchString(name) || reserved:
		return name, description, "invalid_skill_name"
	case description == "" || utf8.RuneCountInString(description) > 1024:
		return name, description, "invalid_skill_description"
	}
	return name, description, ""
}

// frontMatterField is a value in a SKILL.md's front matter, read as the
// Teamwork plugin reads it (frontMatterField in src/bundled-skills.ts): a plain
// or quoted scalar, which may run on over indented lines, or a folded (`>`) or
// literal (`|`) block, the forms skills written for other harnesses use.
func frontMatterField(text []byte, key string) string {
	s := strings.ReplaceAll(string(text), "\r\n", "\n")
	if !strings.HasPrefix(s, "---\n") {
		return ""
	}
	end := strings.Index(s[4:], "\n---")
	if end < 0 {
		return ""
	}
	lines := strings.Split(s[4:4+end], "\n")
	for i, line := range lines {
		v, ok := strings.CutPrefix(line, key+":")
		if !ok {
			continue
		}
		v = strings.TrimSpace(v)
		// The lines that continue the value: indented, or blank between indented ones.
		var more []string
		for _, next := range lines[i+1:] {
			if strings.TrimSpace(next) != "" && next[0] != ' ' && next[0] != '\t' {
				break
			}
			more = append(more, strings.TrimSpace(next))
		}
		for len(more) > 0 && more[len(more)-1] == "" {
			more = more[:len(more)-1]
		}
		if v != "" && (v[0] == '>' || v[0] == '|') && strings.Trim(v[1:], "+-0123456789") == "" {
			if v[0] == '|' {
				return strings.Join(more, "\n")
			}
			return fold(more)
		}
		v = fold(append([]string{v}, more...))
		if len(v) >= 2 && (v[0] == '"' || v[0] == '\'') && v[len(v)-1] == v[0] {
			v = v[1 : len(v)-1]
		}
		return v
	}
	return ""
}

// fold joins a folded block's lines with spaces, a blank line keeping a break.
func fold(lines []string) string {
	var b strings.Builder
	for i, line := range lines {
		switch {
		case line == "":
			b.WriteString("\n")
		case i > 0 && lines[i-1] != "":
			b.WriteString(" " + line)
		default:
			b.WriteString(line)
		}
	}
	return strings.TrimSpace(b.String())
}

// UploadSkill stores an archive a member uploads for a skill they publish.
// It is theirs until a publication names it, then the team's to read.
func (s *Service) UploadSkill(ctx context.Context, userID, teamID string, input io.Reader) (SkillArchiveView, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, false); err != nil {
		return SkillArchiveView{}, err
	}
	if s.Objects == nil {
		return SkillArchiveView{}, wire.E(http.StatusServiceUnavailable, "package_storage_unavailable")
	}
	f, err := os.CreateTemp("", "teamwork-skill-*")
	if err != nil {
		return SkillArchiveView{}, err
	}
	defer func() { f.Close(); os.Remove(f.Name()) }()
	hash := sha256.New()
	n, err := io.Copy(io.MultiWriter(f, hash), io.LimitReader(input, MaxSkillSize+1))
	if err != nil {
		return SkillArchiveView{}, err
	}
	if n > MaxSkillSize {
		return SkillArchiveView{}, wire.E(http.StatusRequestEntityTooLarge, wire.PayloadTooLarge)
	}
	if _, err := f.Seek(0, 0); err != nil {
		return SkillArchiveView{}, err
	}
	name, description, files, err := InspectSkill(f)
	if err != nil {
		return SkillArchiveView{}, err
	}
	if _, err := f.Seek(0, 0); err != nil {
		return SkillArchiveView{}, err
	}
	id := ids.New()
	if err := s.Objects.PutObject(ctx, teamID, skillObjects, id, f, n); err != nil {
		return SkillArchiveView{}, err
	}
	r, err := s.DB.SkillArchive.Create().SetID(id).SetTeamID(teamID).SetAuthorID(userID).SetName(name).SetDescription(description).
		SetSha256(hex.EncodeToString(hash.Sum(nil))).SetSize(n).SetFiles(files).Save(ctx)
	if err != nil {
		// The row may have committed with its acknowledgement lost: keep the bytes, as a plugin upload does.
		slog.Error("skill archive metadata outcome unknown; bytes retained", "archive", id, "error", err)
		return SkillArchiveView{}, err
	}
	return skillArchiveView(r), nil
}

// SkillArchive is an archive the caller may read: one a publication names, or
// their own, or any for an admin.
func (s *Service) SkillArchive(ctx context.Context, userID, teamID, id string) (*ent.SkillArchive, error) {
	m, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return nil, err
	}
	r, err := s.DB.SkillArchive.Query().Where(skillarchive.ID(id), skillarchive.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, wire.E(http.StatusNotFound, "skill_not_found")
	}
	if err != nil {
		return nil, err
	}
	if !r.Published && r.AuthorID != userID && m.Role != membership.RoleAdmin {
		return nil, wire.E(http.StatusNotFound, "skill_not_found")
	}
	return r, nil
}

// SkillArchiveFile is an authorized archive's bytes, held to its size and digest.
func (s *Service) SkillArchiveFile(ctx context.Context, row *ent.SkillArchive) (*packageFile, error) {
	if s.Objects == nil {
		return nil, wire.E(http.StatusServiceUnavailable, "package_storage_unavailable")
	}
	body, err := s.Objects.OpenObject(ctx, row.TeamID, skillObjects, row.ID)
	if err != nil {
		return nil, err
	}
	defer body.Close()
	f, err := os.CreateTemp("", "teamwork-skill-*")
	if err != nil {
		return nil, err
	}
	file := &packageFile{f}
	hash := sha256.New()
	n, err := io.Copy(io.MultiWriter(f, hash), io.LimitReader(body, MaxSkillSize+1))
	if err == nil && (n != row.Size || hex.EncodeToString(hash.Sum(nil)) != row.Sha256) {
		err = wire.E(http.StatusConflict, "skill_mismatch")
	}
	if err == nil {
		_, err = f.Seek(0, 0)
	}
	if err != nil {
		file.Close()
		return nil, err
	}
	return file, nil
}

// checkSkill holds a skill's data to its archive: the team's, uploaded by
// the publisher unless already published, and the same name, description,
// digest and files.
func (s *Service) checkSkill(ctx context.Context, teamID, userID string, data *wire.SkillData) error {
	r, err := s.DB.SkillArchive.Query().Where(skillarchive.ID(data.ArchiveID), skillarchive.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) || (err == nil && !r.Published && r.AuthorID != userID) {
		return wire.E(http.StatusBadRequest, "skill_not_found")
	}
	if err != nil {
		return err
	}
	if r.Sha256 != data.SHA256 || r.Name != data.Name || r.Description != data.Description {
		return wire.E(http.StatusBadRequest, "skill_mismatch")
	}
	data.Files = r.Files
	return nil
}

// secretFile is a path a published archive may not hold: credentials and
// their stores (shared by plugin and skill archives).
func secretFile(name string) bool {
	base := strings.ToLower(path.Base(name))
	return base == ".env" || strings.HasPrefix(base, ".env.") || base == ".npmrc" || base == ".netrc" || strings.HasPrefix(base, "id_rsa") ||
		strings.HasSuffix(base, ".pem") || strings.HasSuffix(base, ".key") ||
		strings.Contains("/"+name, "/.git/") || strings.Contains("/"+name, "/.aws/") || strings.Contains("/"+name, "/.ssh/")
}

// deleteSkillArchives removes a team's skill archives and returns their
// objects, for the caller to delete once this commits.
func deleteSkillArchives(ctx context.Context, db *ent.Client, teamID string) ([]artifactObject, error) {
	archives, err := db.SkillArchive.Query().Where(skillarchive.TeamID(teamID)).IDs(ctx)
	if err != nil {
		return nil, err
	}
	if _, err := db.SkillArchive.Delete().Where(skillarchive.TeamID(teamID)).Exec(ctx); err != nil {
		return nil, err
	}
	out := make([]artifactObject, len(archives))
	for i, id := range archives {
		out[i] = artifactObject{team: teamID, digest: id, kind: skillObjects}
	}
	return out, nil
}

// RecommendedSkill is a skill an admin recommends in a team, at the version
// they recommend: what an agent that is no computer's, such as a closed
// edition's team assistant, offers in place of a computer's installs.
type RecommendedSkill struct {
	Name        string
	Description string
	Version     int
	ArchiveID   string
	SHA256      string
	Files       []string
}

// RecommendedSkills lists a team's recommended skills, by name, each at its
// recommended revision, for one of its members; an outsider is the public
// 404. A withdrawn skill, or one whose recommended revision is gone, is left
// out rather than failing the list.
func (s *Service) RecommendedSkills(ctx context.Context, userID, teamID string) ([]RecommendedSkill, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, false); err != nil {
		return nil, err
	}
	configs, err := s.DB.TeamConfig.Query().Where(teamconfig.TeamID(teamID), teamconfig.KindEQ(teamconfig.KindSkill),
		teamconfig.RecommendedVersionGT(0), teamconfig.AssetArchived(false)).Order(ent.Asc(teamconfig.FieldName)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]RecommendedSkill, 0, len(configs))
	for _, config := range configs {
		data := config.Data
		if config.RecommendedVersion != config.Version {
			row, err := s.DB.ConfigRevision.Query().Where(configrevision.TeamID(teamID), configrevision.ConfigID(config.ID),
				configrevision.Version(config.RecommendedVersion)).Only(ctx)
			if ent.IsNotFound(err) {
				continue
			}
			if err != nil {
				return nil, err
			}
			data = row.Data
		}
		var skill wire.SkillData
		if err := json.Unmarshal(data, &skill); err != nil {
			slog.Warn("team: a recommended skill's data does not read", "config", config.ID, "error", err)
			continue
		}
		out = append(out, RecommendedSkill{Name: skill.Name, Description: skill.Description, Version: config.RecommendedVersion,
			ArchiveID: skill.ArchiveID, SHA256: skill.SHA256, Files: skill.Files})
	}
	return out, nil
}
