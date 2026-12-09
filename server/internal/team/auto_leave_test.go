package team

import (
	"context"
	"fmt"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

func TestAutoLeaveTrialTeamOnCreateAndJoin(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		s := &Service{DB: d.Client, AutoLeaveTeam: "demo"}
		demo, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "System", Name: "Demo", Locale: "en"})
		if err != nil {
			t.Fatal(err)
		}
		user := d.Client.User.Create().SetEmail("member@example.test").SaveX(ctx)
		if _, err := s.JoinMember(ctx, user.ID, demo.ID); err != nil {
			t.Fatal(err)
		}
		assertMembership(t, ctx, d.Client, user.ID, demo.ID, true, "joining the demo itself must not auto-leave")

		created, err := s.CreateTeam(ctx, user.ID, wire.CreateTeam{Name: "Own team"}, "en")
		if err != nil {
			t.Fatal(err)
		}
		assertMembership(t, ctx, d.Client, user.ID, demo.ID, false, "creating another team must leave the demo")
		assertMembership(t, ctx, d.Client, user.ID, created.ID, true, "the new team must remain")

		if _, err := s.JoinMember(ctx, user.ID, demo.ID); code(err) != wire.TrialFormalMember {
			t.Fatalf("a formal team member rejoined the trial: %v", err)
		}
		invite, err := s.CreateInvite(ctx, user.ID, created.ID)
		if err != nil {
			t.Fatal(err)
		}
		other := d.Client.User.Create().SetEmail("invitee@example.test").SaveX(ctx)
		if _, err := s.JoinMember(ctx, other.ID, demo.ID); err != nil {
			t.Fatal(err)
		}
		applied, err := s.RedeemInvite(ctx, other.ID, wire.RedeemInvite{Token: invite.Token})
		if err != nil {
			t.Fatal(err)
		}
		assertMembership(t, ctx, d.Client, other.ID, demo.ID, true, "waiting for approval must not auto-leave")
		assertMembership(t, ctx, d.Client, other.ID, created.ID, false, "an application grants no membership")
		if err := s.DecideJoinRequest(ctx, user.ID, created.ID, applied.RequestID, "approve"); err != nil {
			t.Fatal(err)
		}
		assertMembership(t, ctx, d.Client, other.ID, demo.ID, false, "accepting an invitation must leave the demo")
		assertMembership(t, ctx, d.Client, other.ID, created.ID, true, "the invitee joined the ordinary team")

		m, err := d.Client.Membership.Query().Where(membership.TeamID(demo.ID), membership.UserID(demo.OwnerID)).Only(ctx)
		if err != nil || m.Role != membership.RoleAdmin {
			t.Fatalf("system owner membership: %#v, %v", m, err)
		}
	})
}

// An operator (ADMIN_EMAILS, verified) keeps the trial beside their own teams
// and may join it while in one; an address on the list it has not verified
// does not.
func TestAnOperatorKeepsTheTrialTeam(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		var retained []bool
		s := &Service{DB: d.Client, AutoLeaveTeam: "demo",
			ProtectedAccount: func(email string) bool { return email == "ops@example.test" || email == "pending@example.test" },
			Changed: func(_ context.Context, _ *ent.Client, change edition.TeamChange) error {
				if change.TeamID != "demo" && !change.System {
					retained = append(retained, change.TrialAccessRetained)
				}
				return nil
			}}
		demo, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "System", Name: "Demo", Locale: "en"})
		if err != nil {
			t.Fatal(err)
		}
		operator := d.Client.User.Create().SetEmail("ops@example.test").SetVerifiedEmail("ops@example.test").SaveX(ctx)
		own, err := s.CreateTeam(ctx, operator.ID, wire.CreateTeam{Name: "Operations"}, "en")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := s.JoinMember(ctx, operator.ID, demo.ID); err != nil {
			t.Fatalf("an operator in a team could not join the trial: %v", err)
		}
		if _, err := s.CreateTeam(ctx, operator.ID, wire.CreateTeam{Name: "Second"}, "en"); err != nil {
			t.Fatal(err)
		}
		assertMembership(t, ctx, d.Client, operator.ID, demo.ID, true, "an operator keeps the trial")
		assertMembership(t, ctx, d.Client, operator.ID, own.ID, true, "and their own team")
		if len(retained) != 2 || !retained[0] || !retained[1] {
			t.Fatalf("operator changes were not marked as keeping the trial: %v", retained)
		}

		unverified := d.Client.User.Create().SetEmail("pending@example.test").SaveX(ctx)
		if _, err := s.CreateTeam(ctx, unverified.ID, wire.CreateTeam{Name: "Claimed"}, "en"); err != nil {
			t.Fatal(err)
		}
		if _, err := s.JoinMember(ctx, unverified.ID, demo.ID); code(err) != wire.TrialFormalMember {
			t.Fatalf("an unverified address joined as an operator: %v", err)
		}
	})
}

func TestAutoLeaveRunsInsideTheCreationTransaction(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		var subscribed bool
		s := &Service{DB: d.Client, AutoLeaveTeam: "demo", Changed: func(ctx context.Context, db *ent.Client, change edition.TeamChange) error {
			if change.Kind == edition.TeamCreated && !change.System {
				subscribed = true
				n, err := db.Membership.Query().Where(membership.TeamID("demo"), membership.UserID(change.UserID)).Count(ctx)
				if err != nil {
					return err
				}
				if n != 0 {
					return fmt.Errorf("demo membership survived the creation transaction")
				}
			}
			return nil
		}}
		if _, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "System", Name: "Demo", Locale: "en"}); err != nil {
			t.Fatal(err)
		}
		user := d.Client.User.Create().SetEmail("member@example.test").SaveX(ctx)
		if _, err := s.JoinMember(ctx, user.ID, "demo"); err != nil {
			t.Fatal(err)
		}
		if _, err := s.CreateTeam(ctx, user.ID, wire.CreateTeam{Name: "Own team"}, "en"); err != nil {
			t.Fatal(err)
		}
		if !subscribed {
			t.Fatal("creation event was not observed")
		}
	})
}

func assertMembership(t *testing.T, ctx context.Context, client *ent.Client, userID, teamID string, want bool, why string) {
	t.Helper()
	exists, err := client.Membership.Query().Where(membership.UserID(userID), membership.TeamID(teamID)).Exist(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if exists != want {
		t.Fatalf("membership %s/%s = %v, want %v: %s", userID, teamID, exists, want, why)
	}
}
