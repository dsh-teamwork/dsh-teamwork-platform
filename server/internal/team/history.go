package team

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/configrevision"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

func (s *Service) History(ctx context.Context, userID, teamID, configID, kind, author string, from, to *time.Time, offset int) ([]RevisionView, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, false); err != nil {
		return nil, err
	}
	q := s.DB.ConfigRevision.Query().Where(configrevision.TeamID(teamID))
	if configID != "" {
		q.Where(configrevision.ConfigID(configID))
	}
	if kind != "" {
		if kind != "preset" && kind != "plugin" && kind != "skill" && kind != "mcp" && kind != "model" {
			return nil, wire.E(400, "invalid_request")
		}
		q.Where(configrevision.KindEQ(configrevision.Kind(kind)))
	}
	if author != "" {
		q.Where(configrevision.AuthorID(author))
	}
	if from != nil {
		q.Where(configrevision.CreatedAtGTE(*from))
	}
	if to != nil {
		q.Where(configrevision.CreatedAtLT(*to))
	}
	rows, err := q.Order(ent.Desc(configrevision.FieldCreatedAt), ent.Desc(configrevision.FieldID)).Offset(offset).Limit(50).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]RevisionView, 0, len(rows))
	for _, r := range rows {
		out = append(out, revisionView(r))
	}
	return out, nil
}
func (s *Service) historical(ctx context.Context, userID, teamID, id string, admin bool) (*ent.ConfigRevision, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, admin); err != nil {
		return nil, err
	}
	row, err := s.DB.ConfigRevision.Query().Where(configrevision.ID(id), configrevision.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, wire.E(http.StatusNotFound, "revision_not_found")
	}
	return row, err
}
func (s *Service) RestoreRevision(ctx context.Context, userID, teamID, id string, base int, note string) (ConfigView, error) {
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return ConfigView{}, err
	}
	defer tx.Rollback()
	local := *s
	local.DB = tx.Client()
	row, err := local.historical(ctx, userID, teamID, id, true)
	if err != nil {
		return ConfigView{}, err
	}
	if row.Kind == configrevision.KindModel || len([]rune(note)) > 2000 {
		return ConfigView{}, wire.E(http.StatusBadRequest, "invalid_request")
	}
	in := wire.ConfigInput{Kind: string(row.Kind), Name: row.Name, Data: row.Data}
	config, err := local.publish(ctx, teamID, row.ConfigID, base, in, userID, note, "", false)
	if err != nil {
		return ConfigView{}, err
	}
	if err := tx.Commit(); err != nil {
		return ConfigView{}, err
	}
	return configView(config), nil
}

type BackupManifest struct {
	Format   int           `json:"format"`
	Resource RevisionView  `json:"resource"`
	Packages []PackageView `json:"packages"`
	// Skill is a skill revision's archive, written beside the manifest as skills/{id}.tgz.
	Skill *SkillArchiveView `json:"skill,omitempty"`
}

func (s *Service) ExportRevision(ctx context.Context, userID, teamID, id string) (BackupManifest, []string, error) {
	row, err := s.historical(ctx, userID, teamID, id, true)
	if err != nil {
		return BackupManifest{}, nil, err
	}
	packageIDs := []string{}
	metadata := []PackageView{}
	var plugin wire.PluginData
	if row.Kind == configrevision.KindPlugin {
		if err := json.Unmarshal(row.Data, &plugin); err != nil {
			return BackupManifest{}, nil, err
		}
		if plugin.PackageID != "" {
			packageIDs = append(packageIDs, plugin.PackageID)
		}
	}
	var skill *SkillArchiveView
	if row.Kind == configrevision.KindSkill {
		var data wire.SkillData
		if err := json.Unmarshal(row.Data, &data); err != nil {
			return BackupManifest{}, nil, err
		}
		archive, err := s.SkillArchive(ctx, userID, teamID, data.ArchiveID)
		if err != nil {
			return BackupManifest{}, nil, err
		}
		view := skillArchiveView(archive)
		skill = &view
	}
	seen := map[string]bool{}
	unique := []string{}
	for _, packageID := range packageIDs {
		if seen[packageID] {
			continue
		}
		seen[packageID] = true
		pkg, err := s.Package(ctx, userID, teamID, packageID)
		if err != nil {
			return BackupManifest{}, nil, err
		}
		if err := s.checkPackage(ctx, teamID, &wire.PluginData{Package: pkg.Package, Version: pkg.Version, PackageID: pkg.ID, SHA256: pkg.Sha256}); err != nil {
			return BackupManifest{}, nil, err
		}
		metadata = append(metadata, packageView(pkg))
		unique = append(unique, packageID)
	}
	return BackupManifest{Format: 1, Resource: revisionView(row), Packages: metadata, Skill: skill}, unique, nil
}
