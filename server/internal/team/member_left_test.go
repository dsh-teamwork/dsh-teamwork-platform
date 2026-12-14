package team

import (
	"context"
	"errors"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// An edition hears every way a membership ends, inside the transaction, with
// who ended it; refusing it keeps the membership.
func TestAnEditionHearsAMemberLeave(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		var left []edition.TeamChange
		var refuse bool
		s := &Service{DB: d.Client, AutoLeaveTeam: "demo", Changed: func(ctx context.Context, db *ent.Client, change edition.TeamChange) error {
			if change.Kind != edition.MemberLeft {
				return nil
			}
			if n, err := db.Membership.Query().Where(membership.TeamID(change.TeamID), membership.UserID(change.UserID)).Count(ctx); err != nil || n != 0 {
				t.Errorf("the membership was still there when MemberLeft ran: %d %v", n, err)
			}
			if refuse {
				return errors.New("refused")
			}
			left = append(left, change)
			return nil
		}}
		admin := d.Client.User.Create().SetEmail("admin@example.test").SaveX(ctx)
		ada := d.Client.User.Create().SetEmail("ada@example.test").SaveX(ctx)
		bob := d.Client.User.Create().SetEmail("bob@example.test").SaveX(ctx)
		team, err := s.CreateTeam(ctx, admin.ID, wire.CreateTeam{Name: "Team"}, "en")
		if err != nil {
			t.Fatal(err)
		}
		for _, id := range []string{ada.ID, bob.ID} {
			if _, err := s.JoinMember(ctx, id, team.ID); err != nil {
				t.Fatal(err)
			}
		}

		refuse = true
		if err := s.LeaveTeam(ctx, ada.ID, team.ID); err == nil {
			t.Fatal("a refused MemberLeft did not fail the leave")
		}
		assertMembership(t, ctx, d.Client, ada.ID, team.ID, true, "a refused leave keeps the membership")
		refuse = false

		if err := s.LeaveTeam(ctx, ada.ID, team.ID); err != nil {
			t.Fatal(err)
		}
		if err := s.RemoveMember(ctx, admin.ID, team.ID, bob.ID); err != nil {
			t.Fatal(err)
		}
		want := []edition.TeamChange{
			{Kind: edition.MemberLeft, TeamID: team.ID, UserID: ada.ID, ActorID: ada.ID},
			{Kind: edition.MemberLeft, TeamID: team.ID, UserID: bob.ID, ActorID: admin.ID},
		}
		if len(left) != 2 || left[0] != want[0] || left[1] != want[1] {
			t.Fatalf("heard %+v, want %+v", left, want)
		}

		// Leaving the trial team on creating another is a leave too.
		if _, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "System", Name: "Demo", Locale: "en"}); err != nil {
			t.Fatal(err)
		}
		carol := d.Client.User.Create().SetEmail("carol@example.test").SaveX(ctx)
		if _, err := s.JoinMember(ctx, carol.ID, "demo"); err != nil {
			t.Fatal(err)
		}
		if _, err := s.CreateTeam(ctx, carol.ID, wire.CreateTeam{Name: "Own"}, "en"); err != nil {
			t.Fatal(err)
		}
		if last := left[len(left)-1]; len(left) != 3 || last != (edition.TeamChange{Kind: edition.MemberLeft, TeamID: "demo", UserID: carol.ID, ActorID: carol.ID}) {
			t.Fatalf("leaving the trial team: %+v", left)
		}
	})
}
