package artifacts

import (
	"context"
	"io"
	"strconv"
	"strings"
	"time"

	"entgo.io/ent/dialect/sql"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactfile"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactmember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
)

// Person is someone an artifact names: its owner or a version's author.
type Person struct {
	ID   string  `json:"id"`
	Name *string `json:"name"`
	// Handle is how teammates name them; never their email, which is theirs
	// alone (ADR 0088).
	Handle string `json:"handle"`
	// Image is their picture, an uploaded avatar's address or Google's (ADR 0085), so a client draws them as the
	// account draws itself.
	Image *string `json:"image"`
}

// Summary is an artifact as a list shows it.
type Summary struct {
	ID             string    `json:"id"`
	Title          string    `json:"title"`
	Kind           string    `json:"kind"`
	Sharing        string    `json:"sharing"`
	Owner          Person    `json:"owner"`
	CurrentVersion int       `json:"currentVersion"`
	UpdatedAt      time.Time `json:"updatedAt"`
	UpdatedBy      Person    `json:"updatedBy"`
	// Via is how an artifact shared with the reader reached them: "you" by name,
	// "team" with everyone; null on their own.
	Via *string `json:"via"`
	// SharedAt is when this reader was added by name, only on their shared list.
	SharedAt *time.Time `json:"sharedAt,omitempty"`
}

// VersionView is one version as an artifact's detail lists it.
type VersionView struct {
	Number    int       `json:"number"`
	Author    Person    `json:"author"`
	CreatedAt time.Time `json:"createdAt"`
	Note      string    `json:"note"`
	origin.Origin
	Size int64 `json:"size"`
}

// Detail is one artifact: how the caller stands to it, and for a reader its
// versions, newest first. Its members are listed for those who may see them:
// its owner, its readers and the team's admins.
type Detail struct {
	Revision string `json:"revision"`
	Archived bool   `json:"archived"`
	Summary
	// Access is "owner", "reader" or "admin" (the team's admin, who reads it
	// and governs it, but is not its owner).
	Access   string        `json:"access"`
	Members  []Person      `json:"members"`
	Versions []VersionView `json:"versions"`
}

// List is an artifact of a list, where the next one starts, and how many each
// list the caller may open holds.
type List struct {
	Artifacts []Summary `json:"artifacts"`
	Next      *string   `json:"next"`
	Counts    Counts    `json:"counts"`
}

// Counts is how many artifacts each list holds.
type Counts struct {
	Mine   int `json:"mine"`
	Shared int `json:"shared"`
}

const listSize = 50

// List is a list of the team's artifacts, newest version or direct share first, 50 at a time from
// before (a previous answer's next): the member's own ("mine") or those shared
// with them by name or with the team ("shared"). An admin's lists are a member's
// too (ADR 0106).
func (s *Service) List(ctx context.Context, c Caller, teamID, which, before string) (List, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return List{}, err
	}
	if which == "" {
		which = "mine"
	}
	switch which {
	case "mine", "shared":
	default:
		return List{}, invalid("mine or shared", "list")
	}
	query := func(list string) *ent.ArtifactQuery {
		q := s.DB.Artifact.Query().Where(artifact.TeamID(teamID), artifact.DeletedAtIsNil())
		if list == "mine" {
			return q.Where(artifact.OwnerID(c.UserID))
		}
		return q.Where(artifact.OwnerIDNEQ(c.UserID), func(q *sql.Selector) {
			m := sql.Table(artifactmember.Table)
			q.LeftJoin(m).On(q.C(artifact.FieldID), m.C(artifactmember.FieldArtifactID)).OnP(sql.And(
				sql.EQ(m.C(artifactmember.FieldUserID), c.UserID), sql.EQ(q.C(artifact.FieldSharing), artifact.SharingMembers)))
			q.Where(sql.Or(sql.EQ(q.C(artifact.FieldSharing), artifact.SharingTeam), sql.NotNull(m.C(artifactmember.FieldID))))
		})
	}
	out := List{Artifacts: []Summary{}}
	var err error
	if out.Counts.Mine, err = query("mine").Count(ctx); err != nil {
		return List{}, err
	}
	if out.Counts.Shared, err = query("shared").Count(ctx); err != nil {
		return List{}, err
	}
	var at time.Time
	var id string
	if before != "" {
		at, id, err = cursor(before)
		if err != nil {
			return List{}, err
		}
	}
	var page []struct {
		ent.Artifact
		SharedAt *time.Time `sql:"shared_at"`
	}
	err = query(which).Limit(listSize+1).Where(func(q *sql.Selector) {
		// CASE works on all three databases and falls back to updated_at for a team share.
		key, rowID := q.C(artifact.FieldUpdatedAt), q.C(artifact.FieldID)
		if m, ok := q.JoinedTable(artifactmember.Table); ok {
			grant := m.C(artifactmember.FieldCreatedAt)
			q.AppendSelectAs(grant, "shared_at")
			key = "CASE WHEN " + grant + " > " + key + " THEN " + grant + " ELSE " + key + " END"
		}
		if before != "" {
			q.Where(sql.P(func(b *sql.Builder) {
				b.WriteString("(").WriteString(key).WriteString(" < ").Arg(at).WriteString(" OR (").
					WriteString(key).WriteString(" = ").Arg(at).WriteString(" AND ").Ident(rowID).WriteString(" < ").Arg(id).WriteString("))")
			}))
		}
		q.OrderExpr(sql.Raw(key + " DESC")).OrderBy(sql.Desc(rowID))
	}).Select().Scan(ctx, &page)
	if err != nil {
		return List{}, err
	}
	if len(page) > listSize {
		page = page[:listSize]
		last := page[listSize-1]
		key := last.UpdatedAt
		if last.SharedAt != nil && last.SharedAt.After(key) {
			key = *last.SharedAt
		}
		// SQLite can retain sub-microsecond grant times. Dropping the remainder
		// would skip the rest of a tie when a page ends inside it.
		next := strconv.FormatInt(key.UnixNano(), 10) + "." + last.ID
		out.Next = &next
	}
	rows := make([]*ent.Artifact, len(page))
	for i := range page {
		rows[i] = &page[i].Artifact
	}
	out.Artifacts, err = s.summaries(ctx, rows)
	if which == "shared" {
		for i := range out.Artifacts {
			via := "you"
			if out.Artifacts[i].Sharing == string(artifact.SharingTeam) {
				via = "team"
			} else if at := page[i].SharedAt; at != nil && !at.Equal(retainedAccess) {
				out.Artifacts[i].SharedAt = at
			}
			out.Artifacts[i].Via = &via
		}
	}
	return out, err
}

// shares is the reader's current, explicit grants on live artifacts in this team.
func (s *Service) shares(userID, teamID string) *ent.ArtifactMemberQuery {
	return s.DB.ArtifactMember.Query().Where(artifactmember.UserID(userID), func(q *sql.Selector) {
		a := sql.Table(artifact.Table)
		q.Join(a).On(q.C(artifactmember.FieldArtifactID), a.C(artifact.FieldID)).Where(sql.And(
			sql.EQ(a.C(artifact.FieldTeamID), teamID), sql.NEQ(a.C(artifact.FieldOwnerID), userID),
			sql.EQ(a.C(artifact.FieldSharing), artifact.SharingMembers), sql.IsNull(a.C(artifact.FieldDeletedAt))))
	})
}

// Fresh counts new grants to this reader, never retained access or version updates.
func (s *Service) Fresh(ctx context.Context, c Caller, teamID string, seen time.Time) (team.Fresh, error) {
	var out team.Fresh
	if _, err := s.member(ctx, c, teamID); err != nil {
		return out, err
	}
	shares, err := s.shares(c.UserID, teamID).Where(artifactmember.CreatedAtNEQ(retainedAccess),
		artifactmember.CreatedAtGTE(seen.Truncate(time.Millisecond).Add(time.Millisecond))).
		Select(artifactmember.FieldCreatedAt).All(ctx)
	if err != nil {
		return out, err
	}
	for _, share := range shares {
		out.Add(team.Time(share.CreatedAt), seen)
	}
	return out, nil
}

func cursor(before string) (time.Time, string, error) {
	at, id, ok := strings.Cut(before, ".")
	n, err := strconv.ParseInt(at, 10, 64)
	if !ok || err != nil || id == "" {
		return time.Time{}, "", invalid("A previous answer's next", "before")
	}
	return time.Unix(0, n).UTC(), id, nil
}

// Get is one artifact the member may read; the team's admin reads and governs
// every one.
func (s *Service) Get(ctx context.Context, c Caller, teamID, artifactID string) (Detail, error) {
	p, r, err := s.governedAccess(ctx, c, teamID, artifactID, true)
	if err != nil {
		return Detail{}, err
	}
	sums, err := s.summaries(ctx, []*ent.Artifact{p})
	if err != nil {
		return Detail{}, err
	}
	d := Detail{Summary: sums[0], Access: map[role]string{owner: "owner", admin: "admin", other: "reader"}[r], Members: []Person{}, Versions: []VersionView{}}
	d.Revision = revision(p)
	d.Archived = p.DeletedAt != nil
	named, err := s.DB.ArtifactMember.Query().Where(artifactmember.ArtifactID(p.ID)).Select(artifactmember.FieldUserID).Strings(ctx)
	if err != nil {
		return Detail{}, err
	}
	members, err := s.people(ctx, func(add func(string)) {
		for _, id := range named {
			add(id)
		}
	})
	if err != nil {
		return Detail{}, err
	}
	for _, id := range named {
		d.Members = append(d.Members, members(id))
	}
	versions, err := s.DB.ArtifactVersion.Query().Where(artifactversion.ArtifactID(p.ID)).Order(ent.Desc(artifactversion.FieldNumber)).All(ctx)
	if err != nil {
		return Detail{}, err
	}
	people, err := s.people(ctx, func(add func(string)) {
		for _, v := range versions {
			add(v.AuthorID)
		}
	})
	if err != nil {
		return Detail{}, err
	}
	d.Versions = make([]VersionView, len(versions))
	for i, v := range versions {
		d.Versions[i] = VersionView{Number: v.Number, Author: people(v.AuthorID), CreatedAt: v.CreatedAt.UTC(), Note: v.Note,
			Origin: origin.Origin{Actor: string(v.Actor), Client: string(v.Client), Computer: v.Computer, Session: v.SessionID}, Size: v.Size}
	}
	return d, nil
}

// summaries names each artifact's owner and its newest version's author.
func (s *Service) summaries(ctx context.Context, rows []*ent.Artifact) ([]Summary, error) {
	if len(rows) == 0 {
		return []Summary{}, nil
	}
	ids := make([]string, len(rows))
	for i, p := range rows {
		ids[i] = p.ID
	}
	versions, err := s.DB.ArtifactVersion.Query().Where(artifactversion.ArtifactIDIn(ids...)).All(ctx)
	if err != nil {
		return nil, err
	}
	author := map[string]string{}
	current := map[string]int{}
	for _, p := range rows {
		current[p.ID] = p.CurrentVersion
	}
	for _, v := range versions {
		if current[v.ArtifactID] == v.Number {
			author[v.ArtifactID] = v.AuthorID
		}
	}
	people, err := s.people(ctx, func(add func(string)) {
		for _, p := range rows {
			add(p.OwnerID)
			add(author[p.ID])
		}
	})
	if err != nil {
		return nil, err
	}
	out := make([]Summary, len(rows))
	for i, p := range rows {
		out[i] = Summary{ID: p.ID, Title: p.Title, Kind: string(p.Kind), Sharing: string(p.Sharing), Owner: people(p.OwnerID),
			CurrentVersion: p.CurrentVersion, UpdatedAt: p.UpdatedAt.UTC(), UpdatedBy: people(author[p.ID])}
	}
	return out, nil
}

// people loads the users collect names, once each.
func (s *Service) people(ctx context.Context, collect func(add func(string))) (func(string) Person, error) {
	set := map[string]bool{}
	collect(func(id string) {
		if id != "" {
			set[id] = true
		}
	})
	ids := make([]string, 0, len(set))
	for id := range set {
		ids = append(ids, id)
	}
	users, err := s.DB.User.Query().Where(user.IDIn(ids...)).All(ctx)
	if err != nil {
		return nil, err
	}
	byID := map[string]*ent.User{}
	for _, u := range users {
		byID[u.ID] = u
	}
	return func(id string) Person {
		if u := byID[id]; u != nil {
			return Person{ID: u.ID, Name: u.Name, Handle: deref(u.Handle), Image: u.Image}
		}
		return Person{ID: id}
	}, nil
}

// deref is a nillable column's value, or empty.
func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// Access is one artifact as an edition reads it (Host.Artifact): who owns
// it, what it is, its current version and where that came from, and how the
// caller stands to it, "owner", "admin" or "reader", by the same rule as Get.
// An archived artifact is still reached, marked so; one the caller can
// neither read nor govern is artifact_not_found.
type Access struct {
	ID             string
	TeamID         string
	OwnerID        string
	Title          string
	Kind           string
	Sharing        string
	CurrentVersion int
	Archived       bool
	Standing       string
	Origin         origin.Origin
}

// Access reads an artifact for userID in teamID, re-reading the membership.
func (s *Service) Access(ctx context.Context, userID, teamID, artifactID string) (Access, error) {
	p, r, err := s.governedAccess(ctx, Caller{UserID: userID}, teamID, artifactID, true)
	if err != nil {
		return Access{}, err
	}
	v, err := s.version(ctx, p.ID, p.CurrentVersion)
	if err != nil {
		return Access{}, err
	}
	return Access{
		ID: p.ID, TeamID: p.TeamID, OwnerID: p.OwnerID, Title: p.Title, Kind: string(p.Kind), Sharing: string(p.Sharing),
		CurrentVersion: p.CurrentVersion, Archived: p.DeletedAt != nil,
		Standing: map[role]string{owner: "owner", admin: "admin", other: "reader"}[r],
		Origin:   origin.Origin{Actor: string(v.Actor), Client: string(v.Client), Computer: v.Computer, Session: v.SessionID},
	}, nil
}

// File reads one file of version n of an artifact for userID in teamID, by
// Access's rule, so an edition can read what a page declares of itself (an
// artifact.json beside its index.html). A version or path the artifact does
// not hold is artifact_not_found, as one the member may not read.
func (s *Service) File(ctx context.Context, userID, teamID, artifactID string, n int, path string) ([]byte, error) {
	p, _, err := s.governedAccess(ctx, Caller{UserID: userID}, teamID, artifactID, true)
	if err != nil {
		return nil, err
	}
	if !validPath(path) {
		return nil, notFound()
	}
	v, err := s.version(ctx, p.ID, n)
	if err != nil {
		return nil, err
	}
	f, err := s.DB.ArtifactFile.Query().Where(artifactfile.VersionID(v.ID), artifactfile.Path(path)).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, notFound()
	}
	if err != nil {
		return nil, err
	}
	body, err := s.Store.OpenObject(ctx, f.TeamID, objectKind, f.Digest)
	if err != nil {
		return nil, err
	}
	defer body.Close()
	return io.ReadAll(io.LimitReader(body, MaxFileSize))
}
