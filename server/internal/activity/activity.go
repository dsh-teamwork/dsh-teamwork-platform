// Package activity records the changes to a team's knowledge and artifacts
// that leave no row of their own (ADR 0090): renames, moves, deletions and
// their undoing, access and settings, sharing, and a proposal's decision. Each
// record says who made the change and from where. Knowledge and artifacts write
// it in their own transactions and decide who reads it; this package only
// stores, lists and collects it.
package activity

import (
	"context"
	"time"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/predicate"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
)

// Kept is how long a record is kept.
const Kept = 180 * 24 * time.Hour

// Entry is one change: what it was done to, what was done, and the short
// values before and after where it has them.
type Entry struct {
	Subject   teamactivity.Subject
	SubjectID string
	SpaceID   string
	Title     string
	Action    teamactivity.Action
	Before    string
	After     string
}

// Record writes e as done by userID from o, at at, in db, which is the
// caller's transaction where the change has one.
func Record(ctx context.Context, db *ent.Client, teamID, userID string, o origin.Origin, at time.Time, e Entry) error {
	return db.TeamActivity.Create().SetTeamID(teamID).SetUserID(userID).SetCreatedAt(at).
		SetSubject(e.Subject).SetSubjectID(e.SubjectID).SetSpaceID(e.SpaceID).SetTitle(cut(e.Title, 120)).
		SetAction(e.Action).SetBefore(cut(e.Before, 200)).SetAfter(cut(e.After, 200)).
		SetActor(teamactivity.Actor(o.Actor)).SetClient(teamactivity.Client(o.Client)).
		SetComputer(o.Computer).SetSessionID(o.Session).Exec(ctx)
}

// cut keeps a value within the column, at most n characters.
func cut(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

// View is one record as a list shows it; By is the person, by id, whose
// change it was, or whose agent's.
type View struct {
	ID        string `json:"id"`
	Subject   string `json:"subject"`
	SubjectID string `json:"subjectId"`
	SpaceID   string `json:"spaceId"`
	Title     string `json:"title"`
	Action    string `json:"action"`
	Before    string `json:"before"`
	After     string `json:"after"`
	By        string `json:"-"`
	origin.Origin
	CreatedAt time.Time `json:"createdAt"`
}

// Limit is the most records a list answers.
const Limit = 50

// List is teamID's records matching where, newest first, within Kept of now.
func List(ctx context.Context, db *ent.Client, teamID string, now time.Time, where ...predicate.TeamActivity) ([]View, error) {
	rows, err := db.TeamActivity.Query().
		Where(append(where, teamactivity.TeamID(teamID), teamactivity.CreatedAtGT(now.Add(-Kept)))...).
		Order(ent.Desc(teamactivity.FieldCreatedAt), ent.Desc(teamactivity.FieldID)).Limit(Limit).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]View, len(rows))
	for i, r := range rows {
		out[i] = View{ID: r.ID, Subject: string(r.Subject), SubjectID: r.SubjectID, SpaceID: r.SpaceID, Title: r.Title,
			Action: string(r.Action), Before: r.Before, After: r.After, By: r.UserID,
			Origin:    origin.Origin{Actor: string(r.Actor), Client: string(r.Client), Computer: r.Computer, Session: r.SessionID},
			CreatedAt: r.CreatedAt.UTC()}
	}
	return out, nil
}

// Collect deletes the records older than Kept.
func Collect(ctx context.Context, db *ent.Client, now time.Time) error {
	_, err := db.TeamActivity.Delete().Where(teamactivity.CreatedAtLT(now.Add(-Kept))).Exec(ctx)
	return err
}

// ForTeam deletes a team's records, with the team.
func ForTeam(ctx context.Context, db *ent.Client, teamID string) (int, error) {
	return db.TeamActivity.Delete().Where(teamactivity.TeamID(teamID)).Exec(ctx)
}
