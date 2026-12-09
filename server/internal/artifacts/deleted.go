package artifacts

import (
	"context"
	"fmt"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
	"strconv"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/activity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactfile"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactmember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
)

// record writes a change to p that leaves no row of its own (ADR 0090), in
// db, the change's transaction.
func (s *Service) record(ctx context.Context, db *ent.Client, c Caller, p *ent.Artifact, action teamactivity.Action, before, after string) error {
	return activity.Record(ctx, db, p.TeamID, c.UserID, c.Origin, s.now(), activity.Entry{Subject: teamactivity.SubjectArtifact,
		SubjectID: p.ID, Title: p.Title, Action: action, Before: before, After: after})
}

// reach is an artifact's sharing in short, for a record of its change.
func (s *Service) reach(ctx context.Context, p *ent.Artifact) (string, error) {
	if p.Sharing != artifact.SharingMembers {
		return string(p.Sharing), nil
	}
	n, err := s.DB.ArtifactMember.Query().Where(artifactmember.ArtifactID(p.ID)).Count(ctx)
	return "members: " + strconv.Itoa(n), err
}

// ArchiveListSize is the most archived artifacts a list returns, the newest first.
const ArchiveListSize = 200

// revision names the state a member saw before confirming a permanent
// deletion; any change since makes the deletion resource_changed.
func revision(p *ent.Artifact) string {
	return wire.Revision(p.ID, p.Title, string(p.Sharing), strconv.Itoa(p.CurrentVersion), p.UpdatedAt.UTC().String(), fmt.Sprint(p.DeletedAt))
}

// Deleted is an archived artifact.
type Deleted struct {
	Revision  string    `json:"revision"`
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Kind      string    `json:"kind"`
	Owner     Person    `json:"owner"`
	DeletedBy Person    `json:"deletedBy"`
	DeletedAt time.Time `json:"deletedAt"`
}

// DeletedList is the archived artifacts the caller may restore: those of
// teamID they own, or every one for the team's admin, the newest first.
type DeletedList struct {
	Artifacts []Deleted `json:"artifacts"`
}

// Deleted lists the archived artifacts of teamID that deleted() lets the
// caller act on.
func (s *Service) Deleted(ctx context.Context, c Caller, teamID string) (DeletedList, error) {
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return DeletedList{}, err
	}
	whose := artifact.OwnerID(c.UserID)
	if m.Role == membership.RoleAdmin {
		whose = artifact.TeamID(teamID)
	}
	rows, err := s.DB.Artifact.Query().Where(artifact.TeamID(teamID), artifact.DeletedAtNotNil(), whose).
		Order(ent.Desc(artifact.FieldDeletedAt)).Limit(ArchiveListSize).All(ctx)
	if err != nil {
		return DeletedList{}, err
	}
	out := DeletedList{Artifacts: []Deleted{}}
	people, err := s.people(ctx, func(add func(string)) {
		for _, p := range rows {
			add(p.OwnerID)
			add(p.DeletedBy)
		}
	})
	if err != nil {
		return DeletedList{}, err
	}
	for _, p := range rows {
		at := p.DeletedAt.UTC()
		out.Artifacts = append(out.Artifacts, Deleted{Revision: revision(p), ID: p.ID, Title: p.Title, Kind: string(p.Kind), Owner: people(p.OwnerID),
			DeletedBy: people(p.DeletedBy), DeletedAt: at})
	}
	return out, nil
}

// deleted is an archived artifact of teamID that the caller may restore or
// delete for good: its owner's, or any for the team's admin.
func (s *Service) deleted(ctx context.Context, c Caller, teamID, artifactID string) (*ent.Artifact, error) {
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return nil, err
	}
	p, err := s.DB.Artifact.Query().Where(artifact.ID(artifactID), artifact.TeamID(teamID), artifact.DeletedAtNotNil()).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, notFound()
	}
	if err != nil {
		return nil, err
	}
	if p.OwnerID != c.UserID && m.Role != membership.RoleAdmin {
		return nil, notFound()
	}
	return p, nil
}

// Undelete brings an artifact back from the archive as it was.
func (s *Service) Undelete(ctx context.Context, c Caller, teamID, artifactID string) error {
	p, err := s.deleted(ctx, c, teamID, artifactID)
	if err != nil {
		return err
	}
	return withTx(ctx, s.DB, func(tx *ent.Tx) error {
		n, err := tx.Artifact.Update().Where(artifact.ID(p.ID), artifact.DeletedAtNotNil()).ClearDeletedAt().SetDeletedBy("").Save(ctx)
		if err != nil {
			return err
		}
		if n == 0 {
			return notFound()
		}
		return s.record(ctx, tx.Client(), c, p, teamactivity.ActionRestored, "", "")
	})
}

// Purge deletes an archived artifact for good.
func (s *Service) Purge(ctx context.Context, c Caller, teamID, artifactID string, expected string) error {
	p, err := s.deleted(ctx, c, teamID, artifactID)
	if err != nil {
		return err
	}
	return s.purgeOne(ctx, c, teamID, p, expected)
}

// DeletePermanent deletes a live artifact for good without archiving it
// first; its owner's or an admin's.
func (s *Service) DeletePermanent(ctx context.Context, c Caller, teamID, id string, expected string) error {
	p, role, err := s.governed(ctx, c, teamID, id)
	if err != nil {
		return err
	}
	if role == other {
		return notOwner()
	}
	return s.purgeOne(ctx, c, teamID, p, expected)
}

// purgeOne deletes p, its versions, files and members in one transaction
// that also queues its unnamed objects for release (objectstore.QueueCleanup).
func (s *Service) purgeOne(ctx context.Context, c Caller, teamID string, p *ent.Artifact, expected string) error {
	// Deleting for good names the state the person confirmed: none is refused, an older one is stale.
	if expected == "" {
		return invalid("Name the revision you confirmed", "revision")
	}
	if expected != revision(p) {
		return wire.E(409, "resource_changed")
	}
	var job *ent.ObjectCleanup
	if err := withTx(ctx, s.DB, func(tx *ent.Tx) error {
		guard := tx.Artifact.Update().Where(artifact.ID(p.ID), artifact.UpdatedAtEQ(p.UpdatedAt)).SetUpdatedAt(s.now())
		if p.DeletedAt == nil {
			guard.Where(artifact.DeletedAtIsNil())
		} else {
			guard.Where(artifact.DeletedAtEQ(*p.DeletedAt))
		}
		n, err := guard.Save(ctx)
		if err != nil {
			return err
		}
		if n != 1 {
			return notFound()
		}

		digests, err := purge(ctx, tx.Client(), []string{p.ID})
		if err != nil {
			return err
		}
		job, err = objectstore.QueueCleanup(ctx, tx, teamID, objectKind, digests)
		if err != nil {
			return err
		}
		return s.record(ctx, tx.Client(), c, p, teamactivity.ActionPurged, "", "")
	}); err != nil {
		return err
	}
	objectstore.TryRelease(ctx, s.DB, s.Store, job)
	return nil
}

// purge removes artifacts with their members, versions and files, in a
// caller's transaction, and returns the digests their files named, whose
// objects the caller forgets once it commits.
func purge(ctx context.Context, db *ent.Client, artifactIDs []string) ([]string, error) {
	versions, err := db.ArtifactVersion.Query().Where(artifactversion.ArtifactIDIn(artifactIDs...)).IDs(ctx)
	if err != nil {
		return nil, err
	}
	var digests []string
	if err := db.ArtifactFile.Query().Where(artifactfile.VersionIDIn(versions...)).Unique(true).Select(artifactfile.FieldDigest).Scan(ctx, &digests); err != nil {
		return nil, err
	}
	if _, err := db.ArtifactMember.Delete().Where(artifactmember.ArtifactIDIn(artifactIDs...)).Exec(ctx); err != nil {
		return nil, err
	}
	if _, err := db.ArtifactFile.Delete().Where(artifactfile.VersionIDIn(versions...)).Exec(ctx); err != nil {
		return nil, err
	}
	if _, err := db.ArtifactVersion.Delete().Where(artifactversion.ArtifactIDIn(artifactIDs...)).Exec(ctx); err != nil {
		return nil, err
	}
	_, err = db.Artifact.Delete().Where(artifact.IDIn(artifactIDs...)).Exec(ctx)
	return digests, err
}

// ActivityEntry is one change to an artifact, with the person whose change,
// or whose agent's, it was.
type ActivityEntry struct {
	activity.View
	By Person `json:"by"`
}

// Activity is an artifact's changes that leave no row of their own, for
// whoever reads it.
type Activity struct {
	Entries []ActivityEntry `json:"entries"`
}

// Activity lists an artifact's activity, the newest first.
func (s *Service) Activity(ctx context.Context, c Caller, teamID, artifactID string) (Activity, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return Activity{}, err
	}
	p, err := s.readable(ctx, c.UserID, teamID, artifactID, true)
	if err != nil {
		return Activity{}, err
	}
	rows, err := activity.List(ctx, s.DB, teamID, s.now(), teamactivity.SubjectEQ(teamactivity.SubjectArtifact), teamactivity.SubjectID(p.ID))
	if err != nil {
		return Activity{}, err
	}
	people, err := s.people(ctx, func(add func(string)) {
		for _, r := range rows {
			add(r.By)
		}
	})
	if err != nil {
		return Activity{}, err
	}
	out := Activity{Entries: make([]ActivityEntry, len(rows))}
	for i, r := range rows {
		out.Entries[i] = ActivityEntry{View: r, By: people(r.By)}
	}
	return out, nil
}
