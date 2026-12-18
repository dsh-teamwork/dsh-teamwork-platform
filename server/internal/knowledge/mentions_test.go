package knowledge

import (
	"errors"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestMentionLifetime(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx, db := t.Context(), d.Client
		now := time.Now().UTC().Truncate(time.Second)
		start := now
		s := Service{DB: db, Team: &team.Service{DB: db}, Now: func() time.Time { return now }}
		teamID := db.Team.Create().SetName("Team").SaveX(ctx).ID
		for _, id := range []string{"writer", "reader"} {
			db.User.Create().SetID(id).ExecX(ctx)
			db.Membership.Create().SetTeamID(teamID).SetUserID(id).SetRole("member").ExecX(ctx)
		}
		db.User.Create().SetID("later").ExecX(ctx)
		sp := db.KnowledgeSpace.Create().SetTeamID(teamID).SetName("Docs").SetCreatedBy("writer").SetOwnerID("reader").SaveX(ctx)
		reader := Caller{UserID: "reader", Origin: origin.FromConsole()}
		var doc *ent.KnowledgeDocument
		if err := s.inTx(ctx, func(tx *ent.Tx) error {
			var err error
			doc, err = makeDocument(ctx, tx, teamID, sp.ID, "", "Title", "@[A](reader) @[B](reader) @[X](unknown) @[L](later)", "", "writer", origin.FromConsole(), now)
			return err
		}); err != nil {
			t.Fatal(err)
		}
		check := func(seen time.Time, mentions, edits int, first string) {
			t.Helper()
			a, err := s.Attention(ctx, reader, teamID, seen, time.Time{})
			if err != nil || a.Mentions.Count != mentions || a.Edits.Count != edits {
				t.Fatalf("attention = %+v, %v", a, err)
			}
			rows, err := s.Mentions(ctx, reader, teamID)
			if err != nil || (first == "" && len(rows) != 0) || (first != "" && (len(rows) != 1 || rows[0].MentionedAt != first)) {
				t.Fatalf("mentions = %+v, %v", rows, err)
			}
		}
		check(time.Time{}, 1, 0, team.Time(start))
		db.Membership.Create().SetTeamID(teamID).SetUserID("later").SetRole("member").ExecX(ctx)
		later := Caller{UserID: "later", Origin: origin.FromConsole()}
		now = now.Add(time.Minute)
		agent := origin.FromConsole()
		agent.Actor = origin.Agent
		if err := s.write(ctx, doc.ID, 1, "writer", agent, "", "edited @[renamed](reader) @[L](later)", nil); err != nil {
			t.Fatal(err)
		}
		if rows, err := s.Mentions(ctx, later, teamID); err != nil || len(rows) != 0 {
			t.Fatalf("unrelated edit revived a pre-join mention: %+v, %v", rows, err)
		}
		check(start, 0, 1, team.Time(start))
		a, err := s.Attention(ctx, reader, teamID, time.Time{}, now)
		if err != nil || a.Mentions.Count != 1 || a.Edits.Count != 0 {
			t.Fatalf("independent edit mark: %+v, %v", a, err)
		}
		if err := s.ReadMention(ctx, reader, teamID, doc.ID, start); err != nil {
			t.Fatal(err)
		}
		check(time.Time{}, 0, 1, team.Time(start))
		fail := errors.New("rejected")
		if err := s.write(ctx, doc.ID, 2, "writer", origin.FromConsole(), "", "none", func(*ent.Tx) error { return fail }); !errors.Is(err, fail) {
			t.Fatal(err)
		}
		check(start, 0, 1, team.Time(start))
		if err := s.write(ctx, doc.ID, 2, "writer", origin.FromConsole(), "", "none", nil); err != nil {
			t.Fatal(err)
		}
		check(time.Time{}, 0, 1, "")
		now = now.Add(time.Minute)
		if _, err := s.Restore(ctx, Caller{UserID: "writer", Origin: origin.FromConsole()}, teamID, doc.ID, 1); err != nil {
			t.Fatal(err)
		}
		if err := s.ReadMention(ctx, reader, teamID, doc.ID, start); err != nil {
			t.Fatal(err)
		}
		check(start, 1, 1, team.Time(now))
		if rows, err := s.Mentions(ctx, later, teamID); err != nil || len(rows) != 1 || rows[0].MentionedAt != team.Time(now) {
			t.Fatalf("mention added back after joining: %+v, %v", rows, err)
		}
		db.KnowledgeSpace.UpdateOneID(sp.ID).SetReading("members").ExecX(ctx)
		if err := s.ReadMention(ctx, reader, teamID, doc.ID, now); err == nil {
			t.Fatal("a hidden document was acknowledged")
		}
		check(start, 0, 0, "")
		db.KnowledgeSpace.UpdateOneID(sp.ID).SetReading("team").ExecX(ctx)
		db.KnowledgeDocument.UpdateOneID(doc.ID).SetDeletedAt(now).ExecX(ctx)
		check(start, 0, 0, "")
		db.KnowledgeDocument.DeleteOneID(doc.ID).ExecX(ctx)
		if n := db.KnowledgeMention.Query().CountX(ctx); n != 0 {
			t.Fatalf("%d mentions after deletion", n)
		}
	})
}
