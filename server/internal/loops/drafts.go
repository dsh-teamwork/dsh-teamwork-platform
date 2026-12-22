package loops

import (
	"context"
	"entgo.io/ent/dialect/sql"
	"net/http"
	"slices"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loop"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopdraft"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopparticipant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// A draft is a loop or a reply its member has yet to send (ADR 0094). An
// agent writes one where it once asked to send; its member reads it, may
// change it, and sends it or throws it away. Nobody else sees it, and nothing
// in it reaches anyone until it is sent.

// DraftInput is a draft: of a reply to LoopID, which keeps only Body and
// Refs, or with no LoopID of a loop to open, held to what Open holds it to.
type DraftInput struct {
	LoopID string `json:"loopId"`
	Input
}

// Draft is one draft as its member sees it.
type Draft struct {
	ID string `json:"id"`
	// Loop is the loop a reply answers, null for a loop to open.
	Loop     *Summary `json:"loop"`
	Kind     string   `json:"kind"`
	Title    string   `json:"title"`
	Body     string   `json:"body"`
	To       []Person `json:"to"`
	Everyone bool     `json:"everyone"`
	Subject  *Subject `json:"subject"`
	Refs     []string `json:"refs"`
	DueAt    *string  `json:"dueAt"`
	// Origin is where it was drafted, which its events keep once sent.
	origin.Origin
	// Unreadable is, per link, who it would reach that may not read it.
	Unreadable []Unreadable `json:"unreadable"`
	CreatedAt  string       `json:"createdAt"`
	UpdatedAt  string       `json:"updatedAt"`
}

// Drafts is GET .../loop-drafts's answer.
type Drafts struct {
	Drafts []Draft `json:"drafts"`
}

func draftsFull() error { return wire.E(http.StatusConflict, "loop_drafts_full") }

// CreateDraft keeps a draft for the caller, as an agent or as a person.
func (s *Service) CreateDraft(ctx context.Context, c Caller, teamID string, in DraftInput) (Draft, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return Draft{}, err
	}
	// A soft limit, against an agent that drafts without end: drafts kept at
	// the same moment may each find room and pass it by a few.
	n, err := s.DB.LoopDraft.Query().Where(loopdraft.UserID(c.UserID), loopdraft.TeamID(teamID)).Count(ctx)
	if err != nil {
		return Draft{}, err
	}
	if n >= MaxDrafts {
		return Draft{}, draftsFull()
	}
	create := s.DB.LoopDraft.Create().SetTeamID(teamID).SetUserID(c.UserID).SetLoopID(in.LoopID).
		SetActor(loopdraft.Actor(c.Origin.Actor)).SetClient(loopdraft.Client(c.Origin.Client)).
		SetComputer(c.Origin.Computer).SetSessionID(c.Origin.Session)
	if err := s.fill(ctx, c, teamID, in, create.Mutation()); err != nil {
		return Draft{}, err
	}
	row, err := create.Save(ctx)
	if err != nil {
		return Draft{}, err
	}
	return s.draft(ctx, c, row)
}

// UpdateDraft replaces what a draft of the caller's says; whether it answers
// a loop, and which, stays as it was drafted.
func (s *Service) UpdateDraft(ctx context.Context, c Caller, teamID, id string, in Input) (Draft, error) {
	row, err := s.own(ctx, c, teamID, id)
	if err != nil {
		return Draft{}, err
	}
	update := s.DB.LoopDraft.UpdateOneID(row.ID).Where(loopdraft.UserID(c.UserID))
	if err := s.fill(ctx, c, teamID, DraftInput{LoopID: row.LoopID, Input: in}, update.Mutation()); err != nil {
		return Draft{}, err
	}
	if row, err = update.Save(ctx); ent.IsNotFound(err) {
		return Draft{}, draftGone()
	} else if err != nil {
		return Draft{}, err
	}
	return s.draft(ctx, c, row)
}

// DeleteDraft throws one of the caller's drafts away.
func (s *Service) DeleteDraft(ctx context.Context, c Caller, teamID, id string) error {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return err
	}
	n, err := s.DB.LoopDraft.Delete().Where(loopdraft.ID(id), loopdraft.UserID(c.UserID), loopdraft.TeamID(teamID)).Exec(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return draftGone()
	}
	return nil
}

func (s *Service) visibleDrafts(c Caller, teamID string) *ent.LoopDraftQuery {
	return s.DB.LoopDraft.Query().Where(loopdraft.UserID(c.UserID), loopdraft.TeamID(teamID), func(selector *sql.Selector) {
		table := sql.Table(loop.Table)
		selector.Where(sql.NotIn(selector.C(loopdraft.FieldLoopID), sql.Select(table.C(loop.FieldID)).From(table).Where(sql.And(sql.EQ(table.C(loop.FieldTeamID), teamID), sql.NotNull(table.C(loop.FieldArchivedAt))))))
	})
}

// ListDrafts is the caller's drafts in the team, most recently changed first.
func (s *Service) ListDrafts(ctx context.Context, c Caller, teamID string) (Drafts, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return Drafts{}, err
	}
	rows, err := s.visibleDrafts(c, teamID).
		Order(ent.Desc(loopdraft.FieldUpdatedAt), ent.Desc(loopdraft.FieldID)).All(ctx)
	if err != nil {
		return Drafts{}, err
	}
	out := Drafts{Drafts: []Draft{}}
	for _, row := range rows {
		v, err := s.draft(ctx, c, row)
		if err != nil {
			return Drafts{}, err
		}
		out.Drafts = append(out.Drafts, v)
	}
	return out, nil
}

// SendDraft sends one of the caller's drafts as them, and only a person may:
// it opens its loop or replies, with the origin it was drafted with, and is
// gone in the same transaction.
func (s *Service) SendDraft(ctx context.Context, c Caller, teamID, id string) (Detail, error) {
	if c.Origin.IsAgent() {
		return Detail{}, needsPerson()
	}
	row, err := s.own(ctx, c, teamID, id)
	if err != nil {
		return Detail{}, err
	}
	sender := Caller{UserID: c.UserID, TeamID: c.TeamID, Origin: draftOrigin(row)}
	if row.LoopID != "" {
		return s.act(ctx, sender, teamID, row.LoopID, Reply, Step{Body: row.Body, Refs: row.Refs}, row.ID)
	}
	in := Input{Kind: string(row.Kind), Title: row.Title, Body: row.Body, To: row.To, Everyone: row.Everyone,
		Refs: row.Refs, DueAt: stamp(row.DueAt)}
	if row.SubjectType != loopdraft.SubjectTypeNone {
		in.Subject = &Subject{Type: string(row.SubjectType), ID: row.SubjectID, PageLocation: row.SubjectLocation}
	}
	return s.open(ctx, sender, teamID, in, row.ID, true)
}

// own is one of the caller's drafts in the team.
func (s *Service) own(ctx context.Context, c Caller, teamID, id string) (*ent.LoopDraft, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return nil, err
	}
	row, err := s.DB.LoopDraft.Query().Where(loopdraft.ID(id), loopdraft.UserID(c.UserID), loopdraft.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, draftGone()
	}
	return row, err
}

// spendDraft deletes the draft a step sends, in the step's transaction: of a
// draft sent twice at once, one finds it and the other is loop_draft_not_found.
func spendDraft(ctx context.Context, tx *ent.Tx, c Caller, teamID, id string) error {
	if id == "" {
		return nil
	}
	n, err := tx.LoopDraft.Delete().Where(loopdraft.ID(id), loopdraft.UserID(c.UserID), loopdraft.TeamID(teamID)).Exec(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return draftGone()
	}
	return nil
}

// dropDrafts deletes, in a step's transaction, the reply drafts the step
// leaves with nothing to answer: the caller's, once they replied, declined or
// forwarded the loop, and everyone's once the loop is closed, by its owner or
// by the last responder declining.
func dropDrafts(ctx context.Context, tx *ent.Tx, loopID, userID, action string) error {
	closed, err := tx.Loop.Query().Where(loop.ID(loopID), loop.StateNotIn(open...)).Exist(ctx)
	if err != nil {
		return err
	}
	drop := tx.LoopDraft.Delete().Where(loopdraft.LoopID(loopID))
	switch {
	case closed:
	case action == Reply || action == Decline || action == Forward:
		drop.Where(loopdraft.UserID(userID))
	default:
		return nil
	}
	_, err = drop.Exec(ctx)
	return err
}

// fill checks a draft as it would be sent and writes it into m: a reply only
// by a responder of a loop still open, a loop to open as Open checks it.
func (s *Service) fill(ctx context.Context, c Caller, teamID string, in DraftInput, m *ent.LoopDraftMutation) error {
	if in.LoopID != "" {
		st, err := s.see(ctx, c, teamID, in.LoopID)
		if err != nil {
			return err
		}
		if !st.responder() {
			return notYours()
		}
		if st.loop.ArchivedAt != nil || !slices.Contains(open, st.loop.State) {
			return changed()
		}
		text, err := body(in.Body, true)
		if err != nil {
			return err
		}
		links, err := refs(in.Refs, "refs")
		if err != nil {
			return err
		}
		m.SetBody(text)
		m.SetRefs(links)
		return nil
	}
	o, err := s.check(ctx, c, teamID, in.Input)
	if err != nil {
		return err
	}
	m.SetKind(loopdraft.Kind(o.kind))
	m.SetTitle(o.title)
	m.SetBody(o.text)
	m.SetEveryone(o.audience == loop.AudienceEveryone)
	if o.to == nil {
		o.to = []string{}
	}
	m.SetTo(o.to)
	m.SetRefs(o.links)
	m.SetSubjectType(loopdraft.SubjectType(o.subject.Type))
	m.SetSubjectID(o.subject.ID)
	if o.subject.PageLocation == nil {
		m.ClearSubjectLocation()
	} else {
		m.SetSubjectLocation(o.subject.PageLocation)
	}
	if o.due != nil {
		m.SetDueAt(*o.due)
	} else {
		m.ClearDueAt()
	}
	return nil
}

func draftOrigin(row *ent.LoopDraft) origin.Origin {
	return origin.Origin{Actor: string(row.Actor), Client: string(row.Client), Computer: row.Computer, Session: row.SessionID}
}

// draft is a row as its member sees it, with who it would reach that may not
// read what it links.
func (s *Service) draft(ctx context.Context, c Caller, row *ent.LoopDraft) (Draft, error) {
	v := Draft{ID: row.ID, Kind: string(row.Kind), Title: row.Title, Body: row.Body, To: []Person{}, Everyone: row.Everyone,
		Refs: row.Refs, DueAt: stamp(row.DueAt), Origin: draftOrigin(row), Unreadable: []Unreadable{},
		CreatedAt: *stamp(&row.CreatedAt), UpdatedAt: *stamp(&row.UpdatedAt)}
	if v.Refs == nil {
		v.Refs = []string{}
	}
	if row.SubjectType != loopdraft.SubjectTypeNone {
		v.Subject = &Subject{Type: string(row.SubjectType), ID: row.SubjectID}
		if row.SubjectLocation != nil {
			ok, err := s.readable(ctx, c.UserID, row.TeamID, string(row.SubjectType)+":"+row.SubjectID)
			if err != nil {
				return Draft{}, err
			}
			if ok {
				v.Subject.PageLocation = row.SubjectLocation
			}
		}
	}
	var who []string
	if row.LoopID != "" {
		// A loop that is gone, or no longer the caller's to see, leaves the
		// draft with nothing to answer: sending it says so.
		st, err := s.see(ctx, c, row.TeamID, row.LoopID)
		if err != nil {
			return v, nil
		}
		sums, err := s.summaries(ctx, c, []*ent.Loop{st.loop})
		if err != nil {
			return Draft{}, err
		}
		v.Loop = &sums[0]
		parts, err := s.DB.LoopParticipant.Query().Where(loopparticipant.LoopID(row.LoopID)).All(ctx)
		if err != nil {
			return Draft{}, err
		}
		if who, err = s.audience(ctx, st.loop, parts); err != nil {
			return Draft{}, err
		}
	} else {
		ids := map[string]bool{}
		for _, id := range row.To {
			ids[id] = true
		}
		people, err := s.people(ctx, ids)
		if err != nil {
			return Draft{}, err
		}
		for _, id := range row.To {
			v.To = append(v.To, people[id])
		}
		who = row.To
		if row.Everyone {
			if who, err = s.DB.Membership.Query().Where(membership.TeamID(row.TeamID), membership.UserIDNEQ(c.UserID)).
				Select(membership.FieldUserID).Strings(ctx); err != nil {
				return Draft{}, err
			}
		}
	}
	un, err := s.unreadable(ctx, row.TeamID, who, v.Refs)
	if err != nil {
		return Draft{}, err
	}
	v.Unreadable = un
	return v, nil
}
