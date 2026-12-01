package team

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// An admin removes an owned model as any other, and its edition hears
// ModelRemoved with the configuration, in the same transaction; a member
// cannot remove it.
func TestAnAdminRemovesAnOwnedModelAndItsOwnerHears(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		var heard []edition.TeamChange
		s := &Service{DB: d.Client, Changed: func(_ context.Context, _ *ent.Client, change edition.TeamChange) error {
			heard = append(heard, change)
			return nil
		}}
		team := d.Client.Team.Create().SetName("Hosted").SaveX(ctx)
		admin := d.Client.User.Create().SetEmail("admin@owned.test").SaveX(ctx)
		member := d.Client.User.Create().SetEmail("member@owned.test").SaveX(ctx)
		d.Client.Membership.Create().SetTeamID(team.ID).SetUserID(admin.ID).SetRole(membership.RoleAdmin).ExecX(ctx)
		d.Client.Membership.Create().SetTeamID(team.ID).SetUserID(member.ID).SetRole(membership.RoleMember).ExecX(ctx)
		owned := func(id string) {
			d.Client.TeamConfig.Create().SetID(id).SetTeamID(team.ID).SetKind(teamconfig.KindModel).SetName(id).
				SetData([]byte(`{"provider":"hosted","model":"astra","contextWindow":1000,"maxTokens":100}`)).
				SetRouteOwner("billing").SetRouteReference("astra").ExecX(ctx)
		}
		owned("free")
		if err := s.DeleteConfig(ctx, member.ID, team.ID, "free"); code(err) != wire.AdminRequired {
			t.Fatalf("a member removed an owned model: %v", err)
		}
		if err := s.DeleteConfig(ctx, admin.ID, team.ID, "free"); err != nil {
			t.Fatal(err)
		}
		if d.Client.TeamConfig.Query().Where(teamconfig.ID("free")).ExistX(ctx) {
			t.Fatal("the owned model is still there")
		}
		want := edition.TeamChange{Kind: edition.ModelRemoved, TeamID: team.ID, UserID: admin.ID, ActorID: admin.ID, ConfigID: "free"}
		if len(heard) != 1 || heard[0] != want {
			t.Fatalf("heard %+v", heard)
		}
	})
}

func code(err error) string {
	var e *wire.Error
	if errors.As(err, &e) {
		return e.Code
	}
	return ""
}

// Models from before model_id get one at the next start, oldest first and
// each in its own team; a model that has one keeps it (ADR 0080).
func TestAssignModelIDsFillsOnlyModelsWithout(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		s := &Service{DB: d.Client}
		a := d.Client.Team.Create().SetName("A").SaveX(ctx)
		b := d.Client.Team.Create().SetName("B").SaveX(ctx)
		at := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
		model := func(id, teamID, upstream string, minute int) *ent.TeamConfigCreate {
			return d.Client.TeamConfig.Create().SetID(id).SetTeamID(teamID).SetKind(teamconfig.KindModel).SetName(id).
				SetCreatedAt(at.Add(time.Duration(minute) * time.Minute)).SetData([]byte(`{"provider":"p","model":"` + upstream + `"}`))
		}
		model("kept", a.ID, "vendor/deepseek-v4-pro", 0).SetModelID("deepseek-v4-pro").ExecX(ctx)
		model("newer", a.ID, "deepseek-v4-pro", 2).ExecX(ctx)
		model("older", a.ID, "deepseek-v4-pro", 1).ExecX(ctx)
		model("elsewhere", b.ID, "deepseek-v4-pro", 3).ExecX(ctx)
		d.Client.TeamConfig.Create().SetTeamID(a.ID).SetKind(teamconfig.KindPreset).SetName("Preset").SetData([]byte(`{}`)).ExecX(ctx)

		n, err := s.AssignModelIDs(ctx)
		if err != nil || n != 3 {
			t.Fatalf("assigned %d: %v", n, err)
		}
		want := map[string]string{"kept": "deepseek-v4-pro", "older": "deepseek-v4-pro-2", "newer": "deepseek-v4-pro-3", "elsewhere": "deepseek-v4-pro"}
		for id, modelID := range want {
			if got := d.Client.TeamConfig.GetX(ctx, id).ModelID; got == nil || *got != modelID {
				t.Errorf("%s: %v, want %s", id, got, modelID)
			}
		}
		if n, err := s.AssignModelIDs(ctx); err != nil || n != 0 {
			t.Fatalf("a second start assigned %d: %v", n, err)
		}
	})
}
