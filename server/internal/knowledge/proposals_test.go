package knowledge

import (
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestPendingListCoversEveryDecision(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx, db := t.Context(), d.Client
		s := Service{DB: db, Team: &team.Service{DB: db}}
		teamID := db.Team.Create().SetName("Team").SaveX(ctx).ID
		for _, id := range []string{"writer", "editor"} {
			db.User.Create().SetID(id).ExecX(ctx)
			db.Membership.Create().SetTeamID(teamID).SetUserID(id).SetRole("member").ExecX(ctx)
		}
		editor := Caller{UserID: "editor", Origin: origin.FromConsole()}
		edits := db.KnowledgeSpace.Create().SetTeamID(teamID).SetName("Public").SetCreatedBy("editor").SaveX(ctx)
		other := db.KnowledgeSpace.Create().SetTeamID(teamID).SetName("Other").SetCreatedBy("writer").SaveX(ctx)
		doc := db.KnowledgeDocument.Create().SetTeamID(teamID).SetSpaceID(edits.ID).SetTitle("Review").SetCurrentVersion(1).SaveX(ctx)
		now := time.Now().UTC().Truncate(time.Second)
		archived := db.KnowledgeDocument.Create().SetTeamID(teamID).SetSpaceID(edits.ID).SetTitle("Archived").SetCurrentVersion(1).SetDeletedAt(now).SaveX(ctx)
		proposal := func() *ent.KnowledgeProposalCreate {
			return db.KnowledgeProposal.Create().SetTeamID(teamID).SetAuthorID("writer").SetDocumentID("").SetTitle("Draft").SetBaseVersion(0).SetText("body").SetCreatedAt(now)
		}
		old := proposal().SetDocumentID(doc.ID).SetBaseVersion(1).SetCreatedAt(now.Add(-time.Hour)).SaveX(ctx)
		var hidden []*ent.KnowledgeProposalCreate
		for range 200 {
			hidden = append(hidden, proposal().SetSpaceID(other.ID), proposal().SetDocumentID(archived.ID))
		}
		db.KnowledgeProposal.CreateBulk(hidden...).ExecX(ctx)
		check := func(expected int) {
			t.Helper()
			a, err := s.Attention(ctx, editor, teamID, time.Time{}, time.Time{})
			if err != nil || a.ToDecide != expected {
				t.Fatalf("attention = %+v, %v", a, err)
			}
			list, err := s.Proposals(ctx, editor, teamID, "pending")
			if err != nil || len(list.Proposals) != expected || list.Proposals[expected-1].ID != old.ID {
				t.Fatalf("got %d proposals, want %d including oldest: %v", len(list.Proposals), expected, err)
			}
			for _, p := range list.Proposals {
				if !p.CanDecide || p.SpaceID != edits.ID {
					t.Fatalf("unexpected proposal %+v", p)
				}
			}
		}
		check(1)
		var waiting []*ent.KnowledgeProposalCreate
		for range 200 {
			waiting = append(waiting, proposal().SetSpaceID(edits.ID))
		}
		db.KnowledgeProposal.CreateBulk(waiting...).ExecX(ctx)
		check(201)
	})
}
