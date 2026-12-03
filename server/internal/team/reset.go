package team

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/assetexclusion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/assetselection"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/configrevision"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeproposal"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespace"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/pluginpackage"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/resourcesubmission"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge/frontmatter"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

var seedID = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

type preparedConfig struct {
	id    string
	input wire.ConfigInput
}

type preparedArtifact struct {
	id, kind, title string
	versions        []preparedVersion
}

type preparedVersion struct {
	note, digest string
	content      []byte
}

// ResetTeamContent replaces everything a member can change with a small seed.
// The team, its members, built-in assistant, models, budgets, usage and wallet
// stay in place, and every member edits the seeded spaces, as JoinMember
// makes a later joiner do. Seed bytes are stored outside the database transaction; no
// network or object-store work happens inside it.
func (s *Service) ResetTeamContent(ctx context.Context, teamID, ownerID string, seed edition.TeamSeed) (generation int64, err error) {
	configs, artifacts, err := prepareSeed(seed)
	if err != nil {
		return 0, err
	}
	written := make([]artifactObject, 0, len(artifacts))
	committed := false
	defer func() {
		if !committed && len(written) > 0 {
			s.forgetArtifactObjects(context.WithoutCancel(ctx), written)
		}
	}()
	for _, a := range artifacts {
		if s.Objects == nil {
			return 0, fmt.Errorf("artifact object store is unavailable")
		}
		for _, v := range a.versions {
			if err := s.Objects.PutObject(ctx, teamID, "pages", v.digest, bytes.NewReader(v.content), int64(len(v.content))); err != nil {
				return 0, err
			}
			written = append(written, artifactObject{team: teamID, digest: v.digest})
		}
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	owner, err := tx.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(ownerID), membership.RoleEQ(membership.RoleAdmin)).Exist(ctx)
	if err != nil || !owner {
		if err == nil {
			err = fmt.Errorf("seed owner is not a team administrator")
		}
		return 0, err
	}

	// Personal choices and publication history belong to the content being
	// replaced, not to the members or their usage history.
	if _, err = tx.AssetSelection.Delete().Where(assetselection.TeamID(teamID)).Exec(ctx); err != nil {
		return 0, err
	}
	if _, err = tx.AssetExclusion.Delete().Where(assetexclusion.TeamID(teamID)).Exec(ctx); err != nil {
		return 0, err
	}
	if _, err = tx.ResourceSubmission.Delete().Where(resourcesubmission.TeamID(teamID)).Exec(ctx); err != nil {
		return 0, err
	}
	memberConfigs, err := tx.TeamConfig.Query().Where(teamconfig.TeamID(teamID), teamconfig.KindNEQ(teamconfig.KindModel), teamconfig.BuiltinIsNil()).All(ctx)
	if err != nil {
		return 0, err
	}
	configIDs := make([]string, 0, len(memberConfigs))
	for _, c := range memberConfigs {
		configIDs = append(configIDs, c.ID)
	}
	if len(configIDs) > 0 {
		if _, err = tx.ConfigRevision.Delete().Where(configrevision.TeamID(teamID), configrevision.ConfigIDIn(configIDs...)).Exec(ctx); err != nil {
			return 0, err
		}
	}
	if _, err = tx.TeamConfig.Delete().Where(teamconfig.TeamID(teamID), teamconfig.KindNEQ(teamconfig.KindModel), teamconfig.BuiltinIsNil()).Exec(ctx); err != nil {
		return 0, err
	}
	packages, err := tx.PluginPackage.Query().Where(pluginpackage.TeamID(teamID)).All(ctx)
	if err != nil {
		return 0, err
	}
	if _, err = tx.PluginPackage.Delete().Where(pluginpackage.TeamID(teamID)).Exec(ctx); err != nil {
		return 0, err
	}

	artifactIDs, err := tx.Artifact.Query().Where(artifact.TeamID(teamID)).IDs(ctx)
	if err != nil {
		return 0, err
	}
	objects, err := deleteArtifacts(ctx, tx.Client(), teamID, artifactIDs)
	if err != nil {
		return 0, err
	}
	knowledgeDigests, err := deleteKnowledge(ctx, tx.Client(), teamID)
	if err != nil {
		return 0, err
	}
	for _, digest := range knowledgeDigests {
		objects = append(objects, artifactObject{team: teamID, digest: digest, kind: knowledgeObjects})
	}

	local := *s
	local.DB = tx.Client()
	for _, c := range configs {
		create := tx.TeamConfig.Create().SetID(c.id).SetTeamID(teamID).SetKind(teamconfig.Kind(c.input.Kind)).
			SetName(c.input.Name).SetData(c.input.Canonical()).SetVersion(seed.Version)
		if c.input.Model != nil {
			id, err := modelID(ctx, tx.Client(), teamID, "", c.input.ModelID, c.input.Model.Model)
			if err != nil {
				return 0, err
			}
			create.SetModelID(id)
		}
		created, err := create.Save(ctx)
		if err != nil {
			return 0, err
		}
		if err := recordRevision(ctx, tx.Client(), created, ownerID, "", "Official seed", "system"); err != nil {
			return 0, err
		}
	}
	for _, c := range configs {
		if err := local.checkReferences(ctx, teamID, &c.input); err != nil {
			return 0, err
		}
	}
	// A seeded history reads as days of work: each older version a day before
	// the next, the current one now.
	day := func(at time.Time, back int) time.Time { return at.Add(-time.Duration(back) * 24 * time.Hour) }
	for _, space := range seed.Spaces {
		if _, err := tx.KnowledgeSpace.Create().SetID(space.ID).SetTeamID(teamID).SetName(space.Name).SetTemplatesFolderID(space.Templates).
			SetEdits(knowledgespace.Edits(space.Edits)).
			SetReading(knowledgespace.ReadingTeam).SetCreatedBy(ownerID).Save(ctx); err != nil {
			return 0, err
		}
		for _, f := range space.Folders {
			if err := tx.KnowledgeFolder.Create().SetID(f.ID).SetSpaceID(space.ID).SetParentID(f.Parent).SetName(f.Name).Exec(ctx); err != nil {
				return 0, err
			}
		}
		for _, document := range space.Documents {
			at := s.now()
			last := len(document.Versions) - 1
			current := seed.Version + last
			if _, err := tx.KnowledgeDocument.Create().SetID(document.ID).SetTeamID(teamID).SetSpaceID(space.ID).
				SetFolderID(document.Folder).SetTitle(document.Title).SetIcon(frontmatter.Icon(document.Versions[last].Text)).
				SetCurrentVersion(current).SetUpdatedAt(at).Save(ctx); err != nil {
				return 0, err
			}
			for i, v := range document.Versions {
				if err := tx.KnowledgeVersion.Create().SetDocumentID(document.ID).SetNumber(seed.Version + i).SetAuthorID(ownerID).
					SetSource(knowledgeversion.SourceConsole).SetNote(seedNote(v.Note)).SetText(v.Text).SetCreatedAt(day(at, last-i)).Exec(ctx); err != nil {
					return 0, err
				}
			}
			for _, c := range document.Comments {
				thread, err := tx.KnowledgeComment.Create().SetTeamID(teamID).SetDocumentID(document.ID).SetAuthorID(ownerID).
					SetVersion(current).SetQuote(c.Quote).SetAnchor(c.Anchor).SetBody(c.Body).SetCreatedAt(at).Save(ctx)
				if err != nil {
					return 0, err
				}
				for j, reply := range c.Replies {
					if err := tx.KnowledgeComment.Create().SetTeamID(teamID).SetDocumentID(document.ID).SetParentID(thread.ID).
						SetAuthorID(ownerID).SetVersion(current).SetBody(reply).SetCreatedAt(at.Add(time.Duration(j+1) * time.Minute)).Exec(ctx); err != nil {
						return 0, err
					}
				}
			}
			if p := document.Proposal; p != nil {
				if err := tx.KnowledgeProposal.Create().SetTeamID(teamID).SetDocumentID(document.ID).SetBaseVersion(current).
					SetAuthorID(ownerID).SetSource(knowledgeproposal.SourceAgent).SetNote(p.Note).SetText(p.Text).SetCreatedAt(at).Exec(ctx); err != nil {
					return 0, err
				}
			}
		}
	}
	members, err := tx.Membership.Query().Where(membership.TeamID(teamID), membership.RoleEQ(membership.RoleMember)).
		Select(membership.FieldUserID).Strings(ctx)
	if err != nil {
		return 0, err
	}
	spaces := make([]string, len(seed.Spaces))
	for i, space := range seed.Spaces {
		spaces[i] = space.ID
	}
	if err := editSpaces(ctx, tx.Client(), spaces, members); err != nil {
		return 0, err
	}
	for _, a := range artifacts {
		at := s.now()
		last := len(a.versions) - 1
		created, err := tx.Artifact.Create().SetID(a.id).SetTeamID(teamID).SetOwnerID(ownerID).SetKind(artifact.Kind(a.kind)).
			SetTitle(a.title).SetSharing(artifact.SharingTeam).SetCurrentVersion(seed.Version + last).SetUpdatedAt(at).Save(ctx)
		if err != nil {
			return 0, err
		}
		entry, contentType := artifactEntry(a.kind)
		for i, v := range a.versions {
			version, err := tx.ArtifactVersion.Create().SetArtifactID(created.ID).SetNumber(seed.Version + i).SetAuthorID(ownerID).
				SetNote(seedNote(v.note)).SetSize(int64(len(v.content))).SetCreatedAt(day(at, last-i)).Save(ctx)
			if err != nil {
				return 0, err
			}
			if err := tx.ArtifactFile.Create().SetVersionID(version.ID).SetTeamID(teamID).SetPath(entry).
				SetContentType(contentType).SetSize(int64(len(v.content))).SetDigest(v.digest).Exec(ctx); err != nil {
				return 0, err
			}
		}
	}
	// Increment in the same transaction as the content replacement. Writes
	// admitted at the previous generation now fail their commit fence.
	if err := tx.Team.UpdateOneID(teamID).AddContentGeneration(1).Exec(ctx); err != nil {
		return 0, err
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	committed = true
	s.forgetStored(context.WithoutCancel(ctx), packages, objects)
	current, err := s.DB.Team.Get(ctx, teamID)
	if err != nil {
		return 0, err
	}
	return current.ContentGeneration, nil
}

func prepareSeed(seed edition.TeamSeed) ([]preparedConfig, []preparedArtifact, error) {
	if seed.Version < 1 {
		return nil, nil, fmt.Errorf("seed version must be positive")
	}
	ids := map[string]bool{}
	unique := func(id string) error {
		if !seedID.MatchString(id) || len(id) > 32 || ids[id] {
			return fmt.Errorf("invalid or duplicate seed id %q", id)
		}
		ids[id] = true
		return nil
	}
	configs := make([]preparedConfig, 0, len(seed.Configs))
	for _, c := range seed.Configs {
		if err := unique(c.ID); err != nil {
			return nil, nil, err
		}
		if c.Kind != "preset" && c.Kind != "plugin" {
			return nil, nil, fmt.Errorf("seed configuration %s is not a preset or plugin", c.ID)
		}
		input := wire.ConfigInput{Kind: c.Kind, Name: c.Name, Data: c.Data}
		if err := input.Validate(); err != nil {
			return nil, nil, err
		}
		if input.Plugin != nil && input.Plugin.PackageID != "" {
			return nil, nil, fmt.Errorf("seed plugin packages are not supported")
		}
		configs = append(configs, preparedConfig{id: c.ID, input: input})
	}
	for _, space := range seed.Spaces {
		if err := unique(space.ID); err != nil {
			return nil, nil, err
		}
		if err := seedName(space.Name, 80); err != nil {
			return nil, nil, err
		}
		if knowledgespace.EditsValidator(knowledgespace.Edits(space.Edits)) != nil {
			return nil, nil, fmt.Errorf("seed space %s edits neither directly nor by review", space.ID)
		}
		folders := map[string]bool{"": true}
		for _, f := range space.Folders {
			if err := unique(f.ID); err != nil {
				return nil, nil, err
			}
			if !folders[f.Parent] {
				return nil, nil, fmt.Errorf("seed folder %s names a parent not before it in its space", f.ID)
			}
			if err := seedName(f.Name, 80); err != nil {
				return nil, nil, err
			}
			folders[f.ID] = true
		}
		if !folders[space.Templates] {
			return nil, nil, fmt.Errorf("seed space %s names a templates folder it does not have", space.ID)
		}
		for _, document := range space.Documents {
			if err := unique(document.ID); err != nil {
				return nil, nil, err
			}
			if err := seedName(document.Title, 120); err != nil {
				return nil, nil, err
			}
			if !folders[document.Folder] || len(document.Versions) == 0 {
				return nil, nil, fmt.Errorf("seed document %s has no folder of its space or no version", document.ID)
			}
			for _, v := range document.Versions {
				if !seedText(v.Text) || !seedLine(v.Note, 200) {
					return nil, nil, fmt.Errorf("invalid seed document version in %s", document.ID)
				}
			}
			for _, c := range document.Comments {
				ok := seedLine(c.Quote, 500) && seedLine(c.Anchor, 200) && seedComment(c.Body)
				for _, reply := range c.Replies {
					ok = ok && seedComment(reply)
				}
				if !ok {
					return nil, nil, fmt.Errorf("invalid seed comment in %s", document.ID)
				}
			}
			if p := document.Proposal; p != nil && (!seedText(p.Text) || !seedLine(p.Note, 200)) {
				return nil, nil, fmt.Errorf("invalid seed proposal in %s", document.ID)
			}
		}
	}
	artifacts := make([]preparedArtifact, 0, len(seed.Artifacts))
	for _, a := range seed.Artifacts {
		if err := unique(a.ID); err != nil {
			return nil, nil, err
		}
		if a.Kind != "html" && a.Kind != "svg" || len(a.Versions) == 0 {
			return nil, nil, fmt.Errorf("invalid seed artifact %s", a.ID)
		}
		if err := seedName(a.Title, 120); err != nil {
			return nil, nil, err
		}
		prepared := preparedArtifact{id: a.ID, kind: a.Kind, title: strings.TrimSpace(a.Title)}
		for _, v := range a.Versions {
			if len(v.Content) == 0 || len(v.Content) > 5<<20 || !seedLine(v.Note, 200) {
				return nil, nil, fmt.Errorf("invalid seed artifact %s", a.ID)
			}
			sum := sha256.Sum256(v.Content)
			prepared.versions = append(prepared.versions, preparedVersion{note: v.Note, digest: base64.RawURLEncoding.EncodeToString(sum[:24]), content: v.Content})
		}
		artifacts = append(artifacts, prepared)
	}
	return configs, artifacts, nil
}

// seedNote is a seeded version's note, "Official seed" where it gives none.
func seedNote(note string) string {
	if note == "" {
		return "Official seed"
	}
	return note
}

func seedText(text string) bool { return utf8.ValidString(text) && len(text) <= 1<<20 }

func seedLine(line string, max int) bool {
	return utf8.ValidString(line) && utf8.RuneCountInString(line) <= max && !strings.ContainsAny(line, "\r\n")
}

// seedComment is a comment's body as the knowledge rules take it: 1 to 4000
// characters.
func seedComment(body string) bool {
	body = strings.TrimSpace(body)
	return body != "" && utf8.ValidString(body) && utf8.RuneCountInString(body) <= 4000
}

func seedName(value string, max int) error {
	value = strings.TrimSpace(value)
	if value == "" || utf8.RuneCountInString(value) > max || strings.ContainsAny(value, "/\\") {
		return fmt.Errorf("invalid seed name")
	}
	for _, r := range value {
		if r < 0x20 || r == 0x7f {
			return fmt.Errorf("invalid seed name")
		}
	}
	return nil
}

func artifactEntry(kind string) (string, string) {
	if kind == "svg" {
		return "index.svg", "image/svg+xml"
	}
	return "index.html", "text/html; charset=utf-8"
}
