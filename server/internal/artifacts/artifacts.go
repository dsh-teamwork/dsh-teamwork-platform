// Package artifacts holds every rule about artifacts (docs/tech/artifacts.md): what an
// agent publishes from a session, kept as versioned files under its team,
// read only by those its sharing admits, and served under /a/ from an origin
// of its own in a sandbox. internal/httpapi maps routes to it.
package artifacts

import (
	"context"
	"net/http"
	"time"

	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/sql"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/agentops"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactmember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Limits (docs/tech/artifacts.md, "Object storage").
const (
	MaxVersionSize = agentops.MaxVersionSize
	MaxFiles       = agentops.MaxFiles
	MaxFileSize    = agentops.MaxFileSize
)

// TeamQuota is the most a team's distinct artifact files may hold; a variable so
// a test can reach it without writing 2 GiB.
var TeamQuota int64 = 2 << 30

// objectKind is the artifacts' kind in the object store: teams/{team}/pages/{digest}.
// It keeps the name artifacts had first, since the objects already stored are
// keyed by it (docs/adr/0069-pages-become-artifacts.md).
const objectKind = "pages"

// Service is the artifacts' rules over the database and the object store.
type Service struct {
	DB    *ent.Client
	Store objectstore.Store
	Team  *team.Service
	// Sealer seals and opens view addresses (auth.ArtifactView).
	Sealer *auth.Sealer
	// ContentURL is the origin /a/ is served from, without a trailing slash.
	ContentURL string
	Now        func() time.Time

	// Guard is an edition's say over a write the open rules admit
	// (Host.RegisterArtifactWriteGuard); nil admits them all.
	Guard         func(context.Context, edition.ArtifactWrite) error
	ManifestGuard edition.ArtifactManifestGuard

	// runtime is the script an edition gave SetRuntime, nil for none.
	runtime         []byte
	runtimeDigest   string
	runtimeEligible func(context.Context, string) (bool, error)
}

// CheckVersion fences a page write without touching the artifact's updated time.
// SQLite has no SELECT FOR UPDATE, so use a conditional no-op write there.
func CheckVersion(ctx context.Context, driver string, tx edition.SQLExecutor, id string, version int) (bool, error) {
	b := sql.Dialect(driver)
	where := sql.And(sql.EQ(artifact.FieldID, id), sql.EQ(artifact.FieldCurrentVersion, version), sql.IsNull(artifact.FieldDeletedAt))
	if driver == dialect.SQLite {
		q, args := b.Update(artifact.Table).Set(artifact.FieldCurrentVersion, version).Where(where).Query()
		result, err := tx.ExecContext(ctx, q, args...)
		if err != nil {
			return false, err
		}
		n, err := result.RowsAffected()
		return n == 1, err
	}
	q, args := b.Select(artifact.FieldID).From(b.Table(artifact.Table)).Where(where).ForUpdate().Query()
	rows, err := tx.QueryContext(ctx, q, args...)
	if err != nil {
		return false, err
	}
	defer rows.Close()
	return rows.Next(), rows.Err()
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now().UTC()
	}
	return time.Now().UTC()
}

// Caller is who asks: a member (UserID). TeamID, when set, is the one team a
// computer token reaches. Origin is where the request came from, recorded on
// what it changes (ADR 0090).
type Caller struct {
	UserID string
	TeamID string
	Origin origin.Origin
}

// guard asks the edition's guard, if any, about a write the open rules admit.
func (s *Service) guard(ctx context.Context, kind, teamID, artifactID, userID string) error {
	if s.Guard == nil {
		return nil
	}
	return s.Guard(ctx, edition.ArtifactWrite{Kind: kind, TeamID: teamID, ArtifactID: artifactID, UserID: userID})
}

// changed tells an edition of a change to an artifact, in its transaction
// (Host.SubscribeArtifacts).
func (s *Service) changed(ctx context.Context, tx *ent.Tx, kind, teamID, artifactID, actorID string, version int) error {
	return s.Team.ChangedArtifact(ctx, tx.Client(), edition.ArtifactChange{Kind: kind, TeamID: teamID, ArtifactID: artifactID, ActorID: actorID, Version: version})
}

func notFound() error { return wire.E(http.StatusNotFound, "artifact_not_found") }

// member re-reads the caller's membership of teamID: a team they are not in
// is a 404, as for every team route, and a token for one team reaches no
// other.
func (s *Service) member(ctx context.Context, c Caller, teamID string) (*ent.Membership, error) {
	if c.TeamID != "" && c.TeamID != teamID {
		return nil, wire.E(http.StatusNotFound, wire.TeamNotFound)
	}
	return s.Team.RequireMembership(ctx, c.UserID, teamID, false)
}

// readable is the artifact of teamID the member may read, or artifact_not_found:
// its owner, everyone in the team when shared with it, or a member it names.
// With admins, the team's admins read every artifact of the team too (ADR
// 0082); adding a version asks without it, so that stays with whom the sharing
// admits.
func (s *Service) readable(ctx context.Context, userID, teamID, artifactID string, admins bool) (*ent.Artifact, error) {
	// Reading reaches an archived artifact too, through the links it had;
	// adding a version (without admins) does not.
	query := s.DB.Artifact.Query().Where(artifact.ID(artifactID), artifact.TeamID(teamID))
	if !admins {
		query.Where(artifact.DeletedAtIsNil())
	}
	p, err := query.Only(ctx)
	if ent.IsNotFound(err) {
		return nil, notFound()
	}
	if err != nil {
		return nil, err
	}
	ok, err := s.reads(ctx, userID, p)
	if err != nil {
		return nil, err
	}
	if !ok && admins {
		ok, err = s.DB.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(userID), membership.RoleEQ(membership.RoleAdmin)).Exist(ctx)
		if err != nil {
			return nil, err
		}
	}
	if !ok {
		return nil, notFound()
	}
	return p, nil
}

func (s *Service) reads(ctx context.Context, userID string, p *ent.Artifact) (bool, error) {
	switch {
	case p.OwnerID == userID, p.Sharing == artifact.SharingTeam:
		return true, nil
	case p.Sharing == artifact.SharingMembers:
		return s.DB.ArtifactMember.Query().Where(artifactmember.ArtifactID(p.ID), artifactmember.UserID(userID)).Exist(ctx)
	}
	return false, nil
}

// Readable says whether userID may read the artifact artifactID of teamID, a
// team admin included (ADR 0082); a loop that links one warns of those who may
// not (docs/tech/loops.md).
func (s *Service) Readable(ctx context.Context, userID, teamID, artifactID string) (bool, error) {
	_, err := s.readable(ctx, userID, teamID, artifactID, true)
	if e, ok := err.(*wire.Error); ok && e.Status == http.StatusNotFound {
		return false, nil
	}
	return err == nil, err
}
