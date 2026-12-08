package team

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/assetinstall"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/configrevision"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Installs are per computer (docs/adr/0098-installs-are-per-computer.md): a
// preset or plugin reaches a member's computer only once it is installed
// there, from that computer's DSH panel or its settings page, which asks the
// plugin over the relay. The team's models and the team assistant are the two
// things on every member's DSH without asking.

// InstallInput is how one computer keeps an item: following its latest
// version, or pinned to one.
type InstallInput struct {
	Mode    string `json:"mode"`
	Version int    `json:"version,omitempty"`
}

// Install is one item on one of the caller's computers.
type Install struct {
	ConfigID string `json:"configId"`
	HostID   string `json:"hostId"`
	Mode     string `json:"mode"`
	Version  int    `json:"version,omitempty"`
}

// installable is a preset or plugin of the team that a member installs; the
// team assistant is already on every DSH.
func (s *Service) installable(ctx context.Context, teamID, configID string) (*ent.TeamConfig, error) {
	config, err := s.DB.TeamConfig.Query().Where(teamconfig.TeamID(teamID), teamconfig.ID(configID), teamconfig.KindIn(teamconfig.KindPreset, teamconfig.KindPlugin, teamconfig.KindSkill, teamconfig.KindMcp)).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, wire.E(http.StatusNotFound, "config_not_found")
	}
	if err != nil {
		return nil, err
	}
	if builtinName(config.Builtin) != "" {
		return nil, wire.E(http.StatusBadRequest, "invalid_request")
	}
	return config, nil
}

// InstallOn installs one preset or plugin on the calling computer (host, the
// relay host of the caller's plugin sign-in), or changes how it keeps it.
func (s *Service) InstallOn(ctx context.Context, userID, teamID, configID, host string, in InstallInput) error {
	mode := assetinstall.Mode(in.Mode)
	if mode == assetinstall.ModeLatest && in.Version != 0 || mode == assetinstall.ModePinned && in.Version < 1 ||
		mode != assetinstall.ModeLatest && mode != assetinstall.ModePinned {
		return wire.E(http.StatusBadRequest, "invalid_request")
	}
	if host == "" {
		return wire.E(http.StatusConflict, "host_unknown")
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	local := *s
	local.DB = tx.Client()
	if _, err := local.RequireMembership(ctx, userID, teamID, false); err != nil {
		return err
	}
	config, err := local.installable(ctx, teamID, configID)
	if err != nil {
		return err
	}
	current, err := local.DB.AssetInstall.Query().Where(assetinstall.TeamID(teamID), assetinstall.UserID(userID), assetinstall.ConfigID(configID), assetinstall.HostID(host)).Only(ctx)
	if err != nil && !ent.IsNotFound(err) {
		return err
	}
	if current != nil && current.Mode == mode && current.Version == in.Version {
		return nil
	}
	// A withdrawn item stays where it is installed, as it is, and goes nowhere new.
	if config.AssetArchived {
		return wire.E(http.StatusConflict, "config_conflict")
	}
	if mode == assetinstall.ModePinned {
		if err := local.checkRevision(ctx, teamID, configID, in.Version); err != nil {
			return err
		}
	}
	if err := local.saveInstall(ctx, teamID, userID, configID, host, mode, in.Version); err != nil {
		return err
	}
	if config.Kind == teamconfig.KindPreset {
		if err := local.installReferences(ctx, teamID, userID, config, host, mode, in.Version); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// installReferences installs on the computer the skills and MCP servers a
// preset brings that it does not have yet, each pinned at the version the
// preset names; what the computer already has stays as it is.
func (s *Service) installReferences(ctx context.Context, teamID, userID string, preset *ent.TeamConfig, host string, mode assetinstall.Mode, version int) error {
	data := preset.Data
	if mode == assetinstall.ModePinned {
		revision, err := s.DB.ConfigRevision.Query().Where(configrevision.TeamID(teamID), configrevision.ConfigID(preset.ID), configrevision.Version(version)).Only(ctx)
		if err != nil {
			return err
		}
		data = revision.Data
	}
	var p wire.PresetData
	if err := json.Unmarshal(data, &p); err != nil {
		return err
	}
	for _, ref := range append(append([]wire.AssetRef{}, p.Skills...), p.McpServers...) {
		has, err := s.DB.AssetInstall.Query().Where(assetinstall.TeamID(teamID), assetinstall.UserID(userID), assetinstall.ConfigID(ref.ConfigID), assetinstall.HostID(host)).Exist(ctx)
		if err != nil {
			return err
		}
		if has {
			continue // The member's own choice for that item stands.
		}
		item, err := s.DB.TeamConfig.Query().Where(teamconfig.TeamID(teamID), teamconfig.ID(ref.ConfigID)).Only(ctx)
		if ent.IsNotFound(err) || err == nil && item.AssetArchived {
			continue // Gone or withdrawn: it goes nowhere new, and the preset says what it misses.
		}
		if err != nil {
			return err
		}
		if err := s.saveInstall(ctx, teamID, userID, ref.ConfigID, host, assetinstall.ModePinned, ref.Version); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) saveInstall(ctx context.Context, teamID, userID, configID, host string, mode assetinstall.Mode, version int) error {
	return s.DB.AssetInstall.Create().SetTeamID(teamID).SetUserID(userID).SetConfigID(configID).SetHostID(host).
		SetMode(mode).SetVersion(version).
		OnConflictColumns(assetinstall.FieldTeamID, assetinstall.FieldUserID, assetinstall.FieldConfigID, assetinstall.FieldHostID).
		UpdateNewValues().Exec(ctx)
}

// Uninstall takes one item off the calling computer; its other computers keep it.
func (s *Service) Uninstall(ctx context.Context, userID, teamID, configID, host string) error {
	if host == "" {
		return wire.E(http.StatusConflict, "host_unknown")
	}
	if _, err := s.RequireMembership(ctx, userID, teamID, false); err != nil {
		return err
	}
	if _, err := s.installable(ctx, teamID, configID); err != nil {
		return err
	}
	_, err := s.DB.AssetInstall.Delete().Where(assetinstall.TeamID(teamID), assetinstall.UserID(userID), assetinstall.ConfigID(configID), assetinstall.HostID(host)).Exec(ctx)
	return err
}

// HostOfGrant is the computer (relay host) that last connected with a plugin
// sign-in, or "" for one that has not connected yet, which then receives the
// team's models and the assistant alone.
func (s *Service) HostOfGrant(ctx context.Context, userID, grant string) (string, error) {
	if grant == "" {
		return "", nil
	}
	host, err := s.DB.RelayHost.Query().Where(relayhost.UserID(userID), relayhost.GrantID(grant)).Order(ent.Desc(relayhost.FieldLastSeenAt)).First(ctx)
	if ent.IsNotFound(err) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return host.ID, nil
}

// Recommend labels a preset or plugin as the team's recommendation at one
// version, or clears it with version 0. It installs nothing anywhere.
func (s *Service) Recommend(ctx context.Context, userID, teamID, configID string, version int) error {
	if version < 0 {
		return wire.E(http.StatusBadRequest, "invalid_request")
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	local := *s
	local.DB = tx.Client()
	if _, err := local.RequireMembership(ctx, userID, teamID, true); err != nil {
		return err
	}
	config, err := local.installable(ctx, teamID, configID)
	if err != nil {
		return err
	}
	if config.RecommendedVersion == version {
		return nil
	}
	if version != 0 {
		if config.AssetArchived {
			return wire.E(http.StatusConflict, "config_conflict")
		}
		if err := local.checkRevision(ctx, teamID, configID, version); err != nil {
			return err
		}
	}
	// A label, not an edit: the item's own update time stays.
	if err := local.DB.TeamConfig.UpdateOneID(configID).SetRecommendedVersion(version).SetUpdatedAt(config.UpdatedAt).Exec(ctx); err != nil {
		return err
	}
	return tx.Commit()
}

// checkRevision holds a pinned version to what publishing it would require
// today: a member preset routes through a team model and its references exist.
func (s *Service) checkRevision(ctx context.Context, teamID, configID string, version int) error {
	revision, err := s.DB.ConfigRevision.Query().Where(configrevision.TeamID(teamID), configrevision.ConfigID(configID), configrevision.Version(version)).Only(ctx)
	if ent.IsNotFound(err) {
		return wire.E(http.StatusNotFound, "revision_not_found")
	}
	if err != nil {
		return err
	}
	in := wire.ConfigInput{Kind: string(revision.Kind), Name: revision.Name, Data: revision.Data}
	if err := in.Validate(); err != nil {
		return err
	}
	return s.checkReferences(ctx, teamID, "", &in)
}

// Catalogue is what the catalogue pages need beside the configurations: how
// many members have each item on a computer, where the caller has each, and
// the withdrawn items the caller still sees.
type Catalogue struct {
	// Host is the calling computer, when the caller is a plugin the relay
	// has seen; its installs are those with this host.
	Host     string         `json:"host,omitempty"`
	Users    map[string]int `json:"users"`
	Installs []Install      `json:"installs"`
	Archived []ConfigView   `json:"archived"`
}

func (s *Service) Catalogue(ctx context.Context, userID, teamID, host string) (Catalogue, error) {
	member, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return Catalogue{}, err
	}
	result := Catalogue{Host: host, Users: map[string]int{}, Installs: []Install{}, Archived: []ConfigView{}}
	rows, err := s.DB.AssetInstall.Query().Where(assetinstall.TeamID(teamID)).All(ctx)
	if err != nil {
		return result, err
	}
	members := map[string]map[string]bool{}
	var ids []string
	for _, row := range rows {
		if members[row.ConfigID] == nil {
			members[row.ConfigID] = map[string]bool{}
		}
		members[row.ConfigID][row.UserID] = true
		if row.UserID == userID {
			result.Installs = append(result.Installs, Install{ConfigID: row.ConfigID, HostID: row.HostID, Mode: string(row.Mode), Version: row.Version})
			ids = append(ids, row.ConfigID)
		}
	}
	for id, users := range members {
		result.Users[id] = len(users)
	}
	archived := s.DB.TeamConfig.Query().Where(teamconfig.TeamID(teamID), teamconfig.AssetArchived(true))
	if member.Role != membership.RoleAdmin {
		// An administrator sees everything withdrawn; a member, what they own or have.
		archived.Where(teamconfig.Or(teamconfig.AssetOwnerID(userID), teamconfig.IDIn(ids...)))
	}
	configs, err := archived.All(ctx)
	if err != nil {
		return result, err
	}
	sortConfigs(configs)
	for _, config := range configs {
		result.Archived = append(result.Archived, configView(config))
	}
	return result, nil
}

// effectiveConfigs is what one member's computer syncs: the team's models and
// the assistant, and what is installed on that computer (host, "" for one not
// yet known, which has nothing installed).
func (s *Service) effectiveConfigs(ctx context.Context, team *ent.Team, userID, host string) ([]*ent.TeamConfig, error) {
	installs := map[string]*ent.AssetInstall{}
	if host != "" {
		rows, err := s.DB.AssetInstall.Query().Where(assetinstall.TeamID(team.ID), assetinstall.UserID(userID), assetinstall.HostID(host)).All(ctx)
		if err != nil {
			return nil, err
		}
		for _, row := range rows {
			installs[row.ConfigID] = row
		}
	}
	configs := make([]*ent.TeamConfig, 0, len(team.Edges.Configs))
	for _, config := range team.Edges.Configs {
		if config.Kind == teamconfig.KindModel || builtinName(config.Builtin) != "" {
			configs = append(configs, config)
			continue
		}
		install := installs[config.ID]
		if install == nil {
			continue
		}
		if install.Mode == assetinstall.ModeLatest || install.Version == config.Version {
			configs = append(configs, config)
			continue
		}
		row, err := s.DB.ConfigRevision.Query().Where(configrevision.TeamID(config.TeamID), configrevision.ConfigID(config.ID), configrevision.Version(install.Version)).Only(ctx)
		if ent.IsNotFound(err) {
			// A pin whose version is gone delivers nothing rather than failing every team's sync.
			continue
		}
		if err != nil {
			return nil, err
		}
		pinned := *config
		pinned.Data, pinned.Name, pinned.Version, pinned.UpdatedAt = row.Data, row.Name, row.Version, row.CreatedAt
		configs = append(configs, &pinned)
	}
	return configs, nil
}

// pinnedPresetData includes old revisions a computer still pins, which may
// pin a team plugin the catalogue head no longer names.
func (s *Service) pinnedPresetData(ctx context.Context, teamID string) ([]json.RawMessage, error) {
	pins, err := s.DB.AssetInstall.Query().Where(assetinstall.TeamID(teamID), assetinstall.ModeEQ(assetinstall.ModePinned)).All(ctx)
	if err != nil || len(pins) == 0 {
		return nil, err
	}
	versions := make(map[string]map[int]bool)
	for _, pin := range pins {
		if versions[pin.ConfigID] == nil {
			versions[pin.ConfigID] = map[int]bool{}
		}
		versions[pin.ConfigID][pin.Version] = true
	}
	ids := make([]string, 0, len(versions))
	for id := range versions {
		ids = append(ids, id)
	}
	rows, err := s.DB.ConfigRevision.Query().Where(configrevision.TeamID(teamID), configrevision.KindEQ(configrevision.KindPreset), configrevision.ConfigIDIn(ids...)).All(ctx)
	if err != nil {
		return nil, err
	}
	var data []json.RawMessage
	for _, row := range rows {
		if versions[row.ConfigID][row.Version] {
			data = append(data, row.Data)
		}
	}
	return data, nil
}
