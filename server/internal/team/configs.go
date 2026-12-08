package team

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/assetinstall"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/configrevision"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// ListConfigs is one team's configuration, for its console.
func (s *Service) ListConfigs(ctx context.Context, userID, teamID string) ([]ConfigView, error) {
	m, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return nil, err
	}
	rows, err := s.DB.TeamConfig.Query().Where(teamconfig.TeamID(m.TeamID), teamconfig.AssetArchived(false)).All(ctx)
	if err != nil {
		return nil, err
	}
	sortConfigs(rows)
	out := make([]ConfigView, 0, len(rows))
	for _, r := range rows {
		out = append(out, configView(r))
	}
	return out, nil
}

// UpdateConfig edits a configuration, naming the version it was read at; a
// stale one is config_conflict.
func (s *Service) UpdateConfig(ctx context.Context, userID, teamID, configID string, in wire.UpdateConfig) (ConfigView, error) {
	return s.publishDirect(ctx, userID, teamID, "", configID, in.Version, in.ConfigInput)
}

// DeleteConfig removes a configuration no preset of the team still uses: a
// model a preset references, or a plugin a preset pins, stays until those
// presets change, as a provider stays while a model calls it. An owned model
// goes the same way, and its edition hears ModelRemoved.
func (s *Service) DeleteConfig(ctx context.Context, userID, teamID, configID string) error {
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	local := *s
	local.DB = tx.Client()
	if err := local.deleteConfig(ctx, userID, teamID, configID); err != nil {
		return err
	}
	return tx.Commit()
}
func (s *Service) deleteConfig(ctx context.Context, userID, teamID, configID string) error {
	admin, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return err
	}
	target, err := s.DB.TeamConfig.Query().Where(teamconfig.ID(configID), teamconfig.TeamID(admin.TeamID)).Only(ctx)
	if err != nil && !ent.IsNotFound(err) {
		return err
	}
	if target != nil && target.AssetOwnerID != "" {
		if target.AssetOwnerID != userID && admin.Role != membership.RoleAdmin {
			return wire.E(http.StatusForbidden, "config_owned")
		}
		ownerWithdrawal := target.AssetOwnerID == userID
		update := s.DB.TeamConfig.Update().Where(teamconfig.ID(configID), teamconfig.TeamID(admin.TeamID))
		if ownerWithdrawal {
			// Repeated owner requests must not overwrite an administrative archive.
			update.Where(teamconfig.AssetArchived(false))
		}
		return update.SetAssetArchived(true).SetAssetOwnerWithdrawn(ownerWithdrawal).Exec(ctx)
	}
	if admin.Role != membership.RoleAdmin {
		return wire.E(http.StatusForbidden, "admin_required")
	}
	if target != nil && target.Kind == teamconfig.KindPlugin {
		presets, err := s.DB.TeamConfig.Query().Where(teamconfig.TeamID(admin.TeamID), teamconfig.KindEQ(teamconfig.KindPreset), teamconfig.AssetArchived(false)).All(ctx)
		if err != nil {
			return err
		}
		selected, err := s.pinnedPresetData(ctx, teamID)
		if err != nil {
			return err
		}
		for _, preset := range presets {
			selected = append(selected, preset.Data)
		}
		for _, raw := range selected {
			var data wire.PresetData
			if json.Unmarshal(raw, &data) != nil {
				continue
			}
			for _, d := range data.PluginDependencies {
				if target.Kind == teamconfig.KindPlugin && d.PluginConfigID == configID {
					return wire.E(http.StatusConflict, "plugin_in_use")
				}
			}
		}
	}
	if target != nil {
		exists, err := s.DB.ConfigRevision.Query().Where(configrevision.TeamID(teamID), configrevision.ConfigID(configID), configrevision.Version(target.Version)).Exist(ctx)
		if err != nil {
			return err
		}
		if !exists {
			if err := recordRevision(ctx, s.DB, target, "", "", "Pre-deletion baseline", "legacy"); err != nil {
				return err
			}
		}
	}
	if _, err := s.DB.TeamConfig.Delete().Where(teamconfig.ID(configID), teamconfig.TeamID(admin.TeamID)).Exec(ctx); err != nil {
		return err
	}
	if _, err := s.DB.AssetInstall.Delete().Where(assetinstall.TeamID(admin.TeamID), assetinstall.ConfigID(configID)).Exec(ctx); err != nil {
		return err
	}
	// An owned model's route is its edition's: it forgets it, in this transaction.
	if target != nil && target.RouteOwner != "" {
		return s.changed(ctx, s.DB, edition.TeamChange{Kind: edition.ModelRemoved, TeamID: admin.TeamID, UserID: userID, ActorID: userID, ConfigID: configID})
	}
	return nil
}

// modelID is the id a model takes in its team (ADR 0080): want, when the
// admin named one, refused while another model of the team holds it; else
// the upstream model's own (FreeModelID). except is the model being edited.
func modelID(ctx context.Context, db *ent.Client, teamID, except, want, upstream string) (string, error) {
	if want == "" {
		return FreeModelID(ctx, db, teamID, upstream)
	}
	q := db.TeamConfig.Query().Where(teamconfig.TeamID(teamID), teamconfig.ModelID(want))
	if except != "" {
		q = q.Where(teamconfig.IDNEQ(except))
	}
	taken, err := q.Exist(ctx)
	if err != nil {
		return "", err
	}
	if taken {
		return "", wire.E(http.StatusConflict, wire.ModelIDTaken)
	}
	return want, nil
}

// FreeModelID is the id upstream gives a new model of the team (ADR 0080):
// wire.ModelIDOf, or with -2, -3… after it while another model holds it.
func FreeModelID(ctx context.Context, db *ent.Client, teamID, upstream string) (string, error) {
	base := wire.ModelIDOf(upstream)
	for n := 1; ; n++ {
		id := base
		if n > 1 {
			suffix := "-" + strconv.Itoa(n)
			id = base[:min(len(base), 64-len(suffix))] + suffix
		}
		taken, err := db.TeamConfig.Query().Where(teamconfig.TeamID(teamID), teamconfig.ModelID(id)).Exist(ctx)
		if err != nil || !taken {
			return id, err
		}
	}
}

// AssignModelIDs gives every model still without a model_id the one its
// upstream model gives it, oldest first (ADR 0080): the models from before
// the column, and any row written past this package. It runs at every start;
// processes starting together each write only a row still without one, and
// one that loses a name to another tries again.
func (s *Service) AssignModelIDs(ctx context.Context) (int, error) {
	rows, err := s.DB.TeamConfig.Query().Where(teamconfig.KindEQ(teamconfig.KindModel), teamconfig.ModelIDIsNil()).
		Order(ent.Asc(teamconfig.FieldCreatedAt), ent.Asc(teamconfig.FieldID)).All(ctx)
	if err != nil {
		return 0, err
	}
	assigned := 0
	for _, c := range rows {
		var route struct {
			Model string `json:"model"`
		}
		_ = json.Unmarshal(c.Data, &route)
		for attempt := 1; ; attempt++ {
			id, err := FreeModelID(ctx, s.DB, c.TeamID, route.Model)
			if err != nil {
				return assigned, err
			}
			n, err := s.DB.TeamConfig.Update().Where(teamconfig.ID(c.ID), teamconfig.ModelIDIsNil()).SetModelID(id).Save(ctx)
			if ent.IsConstraintError(err) && attempt < 5 {
				continue
			}
			if err != nil {
				return assigned, err
			}
			assigned += n
			break
		}
	}
	return assigned, nil
}
