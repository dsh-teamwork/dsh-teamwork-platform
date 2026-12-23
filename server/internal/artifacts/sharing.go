package artifacts

import (
	"context"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactfile"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactmember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Sharing is an artifact's sharing as PUT …/sharing takes it.
type Sharing struct {
	Mode    string   `json:"mode"`
	Members []string `json:"members"`
}

// role is how the caller stands to an artifact of their team: its owner, the
// team's admin, or neither. Only an owner widens an artifact's sharing; an admin
// reads and governs every artifact (docs/tech/artifacts.md, "Terms").
type role int

const (
	other role = iota
	admin
	owner
)

// governed is an artifact of the team and the caller's role over it; an artifact they
// can neither read nor govern is artifact_not_found, so its existence is not told.
func (s *Service) governed(ctx context.Context, c Caller, teamID, artifactID string) (*ent.Artifact, role, error) {
	return s.governedAccess(ctx, c, teamID, artifactID, false)
}

func (s *Service) governedAccess(ctx context.Context, c Caller, teamID, artifactID string, includeArchived bool) (*ent.Artifact, role, error) {
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return nil, other, err
	}
	query := s.DB.Artifact.Query().Where(artifact.ID(artifactID), artifact.TeamID(teamID))
	if !includeArchived {
		query.Where(artifact.DeletedAtIsNil())
	}
	p, err := query.Only(ctx)
	if ent.IsNotFound(err) {
		return nil, other, notFound()
	}
	if err != nil {
		return nil, other, err
	}
	switch {
	case p.OwnerID == c.UserID:
		return p, owner, nil
	case m.Role == membership.RoleAdmin:
		return p, admin, nil
	}
	ok, err := s.reads(ctx, c.UserID, p)
	if err != nil {
		return nil, other, err
	}
	if !ok {
		return nil, other, notFound()
	}
	return p, other, nil
}

func notOwner() error { return wire.E(http.StatusForbidden, "artifact_not_owner") }

// Reserve the Unix epoch for access retained when a team share is narrowed.
// It predates every artifact, so it neither bumps the list nor signals a new grant.
var retainedAccess = time.Unix(0, 0).UTC()

// SetSharing sets an artifact's sharing: private, chosen members of its team, or
// the whole team. The owner sets any; an admin only narrows it, admitting no
// one it did not admit before: an owner's page is shown to others by its owner.
func (s *Service) SetSharing(ctx context.Context, c Caller, teamID, artifactID string, in Sharing) error {
	p, r, err := s.governed(ctx, c, teamID, artifactID)
	if err != nil {
		return err
	}
	if r == other {
		return notOwner()
	}
	chosen := map[string]bool{}
	switch in.Mode {
	case "private", "team":
		if len(in.Members) != 0 {
			return invalid("Members go with mode members alone", "members")
		}
	case "members":
		if len(in.Members) == 0 || len(in.Members) > 500 {
			return invalid("Choose at least one member", "members")
		}
		for _, id := range in.Members {
			if id == p.OwnerID || len(id) > 32 {
				return invalid("Choose members other than the owner", "members")
			}
			chosen[id] = true
		}
		ids := make([]string, 0, len(chosen))
		for id := range chosen {
			ids = append(ids, id)
		}
		n, err := s.DB.Membership.Query().Where(membership.TeamID(teamID), membership.UserIDIn(ids...)).Count(ctx)
		if err != nil {
			return err
		}
		if n != len(ids) {
			return wire.E(http.StatusBadRequest, "artifact_member_not_in_team")
		}
	default:
		return invalid("private, members or team", "mode")
	}
	if err := s.guard(ctx, edition.ArtifactShare, teamID, p.ID, c.UserID); err != nil {
		return err
	}
	after := in.Mode
	if in.Mode == "members" {
		after = "members: " + strconv.Itoa(len(chosen))
	}
	return withTx(ctx, s.DB, func(tx *ent.Tx) error {
		// Serialize edits on the artifact before checking what an admin can narrow.
		err := tx.Artifact.UpdateOneID(p.ID).Where(artifact.DeletedAtIsNil(), artifact.SharingEQ(p.Sharing)).SetSharing(artifact.Sharing(in.Mode)).Exec(ctx)
		if ent.IsNotFound(err) {
			return wire.E(http.StatusConflict, "resource_changed")
		}
		if err != nil {
			return err
		}
		current, err := tx.ArtifactMember.Query().Where(artifactmember.ArtifactID(p.ID)).All(ctx)
		if err != nil {
			return err
		}
		before := string(p.Sharing)
		if p.Sharing == artifact.SharingMembers {
			before = "members: " + strconv.Itoa(len(current))
		}
		// Keep existing grants (including their original creation time and grantor).
		var removed []string
		for _, grant := range current {
			if p.Sharing == artifact.SharingMembers && chosen[grant.UserID] {
				delete(chosen, grant.UserID)
			} else {
				removed = append(removed, grant.ID)
			}
		}
		if r == admin && p.Sharing != artifact.SharingTeam && (in.Mode == "team" || len(chosen) > 0) {
			return wire.E(http.StatusForbidden, "artifact_sharing_widened")
		}
		if len(removed) > 0 {
			if _, err := tx.ArtifactMember.Delete().Where(artifactmember.IDIn(removed...)).Exec(ctx); err != nil {
				return err
			}
		}
		if before != after {
			if err := s.record(ctx, tx.Client(), c, p, teamactivity.ActionSharing, before, after); err != nil {
				return err
			}
		}
		if err := s.changed(ctx, tx, edition.ArtifactSharingChanged, teamID, p.ID, c.UserID, 0); err != nil {
			return err
		}
		if len(chosen) == 0 {
			return nil
		}
		rows := make([]*ent.ArtifactMemberCreate, 0, len(chosen))
		at := s.now()
		if p.Sharing == artifact.SharingTeam {
			at = retainedAccess
		}
		for id := range chosen {
			rows = append(rows, tx.ArtifactMember.Create().SetArtifactID(p.ID).SetUserID(id).SetAddedBy(c.UserID).SetCreatedAt(at))
		}
		return tx.ArtifactMember.CreateBulk(rows...).Exec(ctx)
	})
}

// Rename sets an artifact's title; its owner's alone.
func (s *Service) Rename(ctx context.Context, c Caller, teamID, artifactID, title string) error {
	p, r, err := s.governed(ctx, c, teamID, artifactID)
	if err != nil {
		return err
	}
	if r != owner {
		return notOwner()
	}
	title = strings.TrimSpace(title)
	if title == "" || utf8.RuneCountInString(title) > 120 {
		return invalid("A title of at most 120 characters", "title")
	}
	if title == p.Title {
		return nil
	}
	if err := s.guard(ctx, edition.ArtifactRename, teamID, p.ID, c.UserID); err != nil {
		return err
	}
	return withTx(ctx, s.DB, func(tx *ent.Tx) error {
		if err := tx.Artifact.UpdateOneID(p.ID).Where(artifact.DeletedAtIsNil()).SetTitle(title).Exec(ctx); err != nil {
			return err
		}
		return s.record(ctx, tx.Client(), c, p, teamactivity.ActionRenamed, p.Title, title)
	})
}

// Restore adds a version copying version n's files: the owner's alone. Its
// bytes are already stored, so nothing is written but rows.
func (s *Service) Restore(ctx context.Context, c Caller, teamID, artifactID string, n int) (Published, error) {
	p, r, err := s.governed(ctx, c, teamID, artifactID)
	if err != nil {
		return Published{}, err
	}
	if r != owner {
		return Published{}, notOwner()
	}
	if err := s.guard(ctx, edition.ArtifactRestore, teamID, p.ID, c.UserID); err != nil {
		return Published{}, err
	}
	old, err := s.version(ctx, p.ID, n)
	if err != nil {
		return Published{}, err
	}
	files, err := s.DB.ArtifactFile.Query().Where(artifactfile.VersionID(old.ID)).All(ctx)
	if err != nil {
		return Published{}, err
	}
	var check func(edition.SQLExecutor) error
	if s.ManifestGuard != nil {
		var data []byte
		for _, f := range files {
			if f.Path == "artifact.json" {
				data, err = s.File(ctx, c.UserID, teamID, p.ID, n, f.Path)
				if err != nil {
					return Published{}, err
				}
				break
			}
		}
		w := edition.ArtifactWrite{Kind: edition.ArtifactRestore, TeamID: teamID, ArtifactID: p.ID, UserID: c.UserID}
		check, err = s.ManifestGuard(ctx, w, data)
		if err != nil {
			return Published{}, err
		}
	}
	next := p.CurrentVersion + 1
	at := s.now()
	err = withTx(ctx, s.DB, func(tx *ent.Tx) error {
		changed, err := tx.Artifact.Update().Where(artifact.ID(p.ID), artifact.DeletedAtIsNil(), artifact.CurrentVersion(p.CurrentVersion)).SetCurrentVersion(next).SetUpdatedAt(at).Save(ctx)
		if err == nil && changed == 0 {
			return wire.E(http.StatusConflict, "artifact_stale")
		}
		if err != nil {
			return err
		}
		if check != nil {
			if err := check(tx.Client()); err != nil {
				return err
			}
		}
		v, err := tx.ArtifactVersion.Create().SetArtifactID(p.ID).SetNumber(next).SetAuthorID(c.UserID).SetSize(old.Size).
			SetActor(artifactversion.Actor(c.Origin.Actor)).SetClient(artifactversion.Client(c.Origin.Client)).
			SetComputer(c.Origin.Computer).SetSessionID(c.Origin.Session).
			SetNote(restoredNote(n)).SetCreatedAt(at).Save(ctx)
		if err != nil {
			return err
		}
		rows := make([]*ent.ArtifactFileCreate, len(files))
		for i, f := range files {
			rows[i] = tx.ArtifactFile.Create().SetVersionID(v.ID).SetTeamID(teamID).SetPath(f.Path).SetContentType(f.ContentType).SetSize(f.Size).SetDigest(f.Digest)
		}
		if err := tx.ArtifactFile.CreateBulk(rows...).Exec(ctx); err != nil {
			return err
		}
		return s.changed(ctx, tx, edition.ArtifactVersionAdded, teamID, p.ID, c.UserID, next)
	})
	if err != nil {
		return Published{}, err
	}
	return Published{ID: p.ID, TeamID: teamID, Version: next, Title: p.Title, Kind: string(p.Kind), Sharing: string(p.Sharing)}, nil
}

func restoredNote(n int) string { return "Restored version " + strconv.Itoa(n) }

// Archive moves an artifact to the archive (ADR 0102): it leaves every list,
// takes no new version, sharing or title, and is kept with its versions and
// objects until restored or deleted for good, while those who read it still
// read it through its links; its owner's or an admin's.
func (s *Service) Archive(ctx context.Context, c Caller, teamID, artifactID string) error {
	p, r, err := s.governed(ctx, c, teamID, artifactID)
	if err != nil {
		return err
	}
	if r == other {
		return notOwner()
	}
	return withTx(ctx, s.DB, func(tx *ent.Tx) error {
		n, err := tx.Artifact.Update().Where(artifact.ID(p.ID), artifact.DeletedAtIsNil()).SetDeletedAt(s.now()).SetDeletedBy(c.UserID).Save(ctx)
		if err != nil {
			return err
		}
		if n == 0 {
			return notFound()
		}
		if err := s.changed(ctx, tx, edition.ArtifactArchived, teamID, p.ID, c.UserID, 0); err != nil {
			return err
		}
		return s.record(ctx, tx.Client(), c, p, teamactivity.ActionDeleted, "", "")
	})
}
