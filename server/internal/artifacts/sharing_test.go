package artifacts

import (
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// A share is new to the person added, not to every reader of a new version.
func TestExplicitShares(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx, db := t.Context(), d.Client
		now := time.Date(2026, 12, 1, 12, 0, 0, 123456000, time.UTC)
		s := Service{DB: db, Team: &team.Service{DB: db}, Now: func() time.Time { return now }}
		id := db.Team.Create().SetName("Team").SaveX(ctx).ID
		member := func(name string, role membership.Role) Caller {
			u := db.User.Create().SetEmail(name + "@example.test").SaveX(ctx)
			db.Membership.Create().SetTeamID(id).SetUserID(u.ID).SetRole(role).ExecX(ctx)
			return Caller{UserID: u.ID, Origin: origin.FromConsole()}
		}
		writer, alice := member("writer", membership.RoleMember), member("alice", membership.RoleMember)
		bob, manager := member("bob", membership.RoleMember), member("manager", membership.RoleAdmin)
		p := db.Artifact.Create().SetTeamID(id).SetOwnerID(writer.UserID).SetTitle("Report").SetKind("html").
			SetCurrentVersion(1).SetUpdatedAt(now.Add(-time.Hour)).SaveX(ctx)
		share := func(c Caller, mode string, users ...string) {
			t.Helper()
			if err := s.SetSharing(ctx, c, id, p.ID, Sharing{Mode: mode, Members: users}); err != nil {
				t.Fatal(err)
			}
		}
		check := func(c Caller, seen, through time.Time) {
			t.Helper()
			f, err := s.Fresh(ctx, c, id, seen)
			if err != nil {
				t.Fatal(err)
			}
			if through.IsZero() {
				if f.Count != 0 || f.Through != nil {
					t.Fatalf("unexpected fresh share: %+v", f)
				}
			} else if f.Count != 1 || f.Through == nil || *f.Through != team.Time(through) {
				t.Fatalf("expected a share at %s, got %+v", through, f)
			}
		}
		list := func(c Caller, which string) Summary {
			t.Helper()
			got, err := s.List(ctx, c, id, which, "")
			if err != nil || len(got.Artifacts) != 1 {
				t.Fatalf("list %s: %+v, %v", which, got, err)
			}
			return got.Artifacts[0]
		}
		zero := time.Time{}
		share(writer, "team")
		check(alice, zero, zero)
		if list(alice, "shared").SharedAt != nil || list(writer, "mine").SharedAt != nil {
			t.Fatal("a team share or owned artifact has a personal grant time")
		}
		share(writer, "members", alice.UserID)
		first := now
		check(alice, first.Add(-time.Minute), first)
		now = now.Add(time.Minute)
		share(writer, "members", bob.UserID, alice.UserID)
		check(bob, first, now)
		now = now.Add(time.Minute)
		share(writer, "members", alice.UserID, bob.UserID)
		db.Artifact.UpdateOneID(p.ID).SetCurrentVersion(2).SetUpdatedAt(now).ExecX(ctx)
		share(manager, "members", alice.UserID)
		err := s.SetSharing(ctx, manager, id, p.ID, Sharing{Mode: "members", Members: []string{bob.UserID}})
		if e, ok := err.(*wire.Error); !ok || e.Code != "artifact_sharing_widened" {
			t.Fatalf("admin widened sharing: %v", err)
		}
		if a := list(alice, "shared"); a.SharedAt == nil || !a.SharedAt.Equal(first) || a.Via == nil || *a.Via != "you" {
			t.Fatalf("lost original grant: %+v", a)
		}
		check(alice, first.Truncate(time.Millisecond), zero)
		check(bob, zero, zero)
		share(writer, "private")
		check(alice, zero, zero)
		share(writer, "members", alice.UserID)
		check(alice, first, now)
		db.Artifact.UpdateOneID(p.ID).SetDeletedAt(now).ExecX(ctx)
		check(alice, zero, zero)
	})
}
