package knowledge

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"entgo.io/ent/dialect/sql"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/activity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgedocument"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgefolder"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeproposal"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespace"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/predicate"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// ProposalInput is a change to a document on top of BaseVersion.
type ProposalInput struct {
	ReviewOnly  bool   `json:"reviewOnly,omitempty"`
	BaseVersion int    `json:"baseVersion"`
	Text        string `json:"text"`
	Note        string `json:"note"`
	// Computer and SessionID are what a plugin from before ADR 0090 sends
	// here rather than in headers (origin.WithBody).
	Computer  string `json:"computer"`
	SessionID string `json:"sessionId"`
}

// NewDocumentInput proposes a document in a space the caller reads, in the
// folder Folders names from the space's root (ADR 0092).
type NewDocumentInput struct {
	ReviewOnly bool     `json:"reviewOnly,omitempty"`
	SpaceID    string   `json:"spaceId"`
	Folders    []string `json:"folders"`
	Title      string   `json:"title"`
	Text       string   `json:"text"`
	Note       string   `json:"note"`
}

// Proposal is a proposal as a list shows it. Stale is worked out: its base is
// no longer the document's current version. A new document's proposal has no
// DocumentID until it is accepted, and BaseVersion 0.
type Proposal struct {
	ID            string `json:"id"`
	DocumentID    string `json:"documentId"`
	DocumentTitle string `json:"documentTitle"`
	SpaceID       string `json:"spaceId"`
	FolderID      string `json:"folderId"`
	BaseVersion   int    `json:"baseVersion"`
	Author        Person `json:"author"`
	origin.Origin
	Note      string  `json:"note"`
	State     string  `json:"state"`
	Stale     bool    `json:"stale"`
	CanDecide bool    `json:"canDecide"`
	Reason    string  `json:"reason"`
	Version   int     `json:"version"`
	CreatedAt string  `json:"createdAt"`
	DecidedAt *string `json:"decidedAt"`
}

// ProposalDetail is one proposal with its text and the text it started from,
// for the difference an editor reads.
type ProposalDetail struct {
	Proposal
	Text     string `json:"text"`
	BaseText string `json:"baseText"`
}

// ProposalList is the proposals one member sees.
type ProposalList struct {
	Proposals []Proposal `json:"proposals"`
}

// Propose records a change to a document the caller reads, on top of its
// current version, with where it came from.
func (s *Service) Propose(ctx context.Context, c Caller, teamID, documentID string, in ProposalInput) (ProposalDetail, error) {
	d, a, err := s.document(ctx, c, teamID, documentID)
	if err != nil {
		return ProposalDetail{}, err
	}
	n, err := note(in.Note)
	if err != nil {
		return ProposalDetail{}, err
	}
	if err := text(in.Text); err != nil {
		return ProposalDetail{}, err
	}
	if in.BaseVersion != d.CurrentVersion {
		return ProposalDetail{}, stale()
	}
	c.Origin = c.Origin.WithBody(in.Computer, in.SessionID)
	p, err := s.DB.KnowledgeProposal.Create().SetTeamID(teamID).SetDocumentID(d.ID).SetBaseVersion(in.BaseVersion).
		SetAuthorID(c.UserID).SetActor(knowledgeproposal.Actor(c.Origin.Actor)).SetClient(knowledgeproposal.Client(c.Origin.Client)).
		SetComputer(c.Origin.Computer).SetSessionID(c.Origin.Session).SetNote(n).SetText(in.Text).Save(ctx)
	if err != nil {
		return ProposalDetail{}, err
	}
	// An editor's agent in a space that takes its edits directly writes the
	// version now: the proposal is accepted as it is made, by its own author,
	// and the space's owner sees it among the changes (ADR 0081). A version
	// saved since the check above leaves it pending, a proposal like any
	// other, so nobody's change is written over.
	if !in.ReviewOnly && c.Origin.IsAgent() && a.editor(c) == nil {
		var lost *wire.Error
		if err := s.accept(ctx, p, c.UserID, c.Origin); err != nil && !(errors.As(err, &lost) && lost.Code == "knowledge_stale") {
			return ProposalDetail{}, err
		}
	}
	return s.GetProposal(ctx, c, teamID, p.ID)
}

// ProposeDocument records a new document for a space the caller reads, with
// where it came from (ADR 0092). Like a change, an editor's agent in a space
// that takes its changes directly makes it at once unless review is requested.
func (s *Service) ProposeDocument(ctx context.Context, c Caller, teamID string, in NewDocumentInput) (ProposalDetail, error) {
	a, err := s.space(ctx, c, teamID, in.SpaceID)
	if err != nil {
		return ProposalDetail{}, err
	}
	title, err := name(in.Title, 120, "title")
	if err != nil {
		return ProposalDetail{}, err
	}
	n, err := note(in.Note)
	if err != nil {
		return ProposalDetail{}, err
	}
	if err := text(in.Text); err != nil {
		return ProposalDetail{}, err
	}
	folderID, err := s.folderAt(ctx, in.SpaceID, in.Folders)
	if err != nil {
		return ProposalDetail{}, err
	}
	// A title its folder holds already is refused now rather than at the
	// acceptance, so the author is told while they can still choose another.
	held, err := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.SpaceID(in.SpaceID), knowledgedocument.FolderID(folderID),
		knowledgedocument.Title(title), knowledgedocument.DeletedAtIsNil()).Exist(ctx)
	if err != nil {
		return ProposalDetail{}, err
	}
	if held {
		return ProposalDetail{}, taken()
	}
	p, err := s.DB.KnowledgeProposal.Create().SetTeamID(teamID).SetDocumentID("").SetSpaceID(in.SpaceID).SetFolderID(folderID).
		SetTitle(title).SetBaseVersion(0).SetAuthorID(c.UserID).SetActor(knowledgeproposal.Actor(c.Origin.Actor)).
		SetClient(knowledgeproposal.Client(c.Origin.Client)).SetComputer(c.Origin.Computer).SetSessionID(c.Origin.Session).
		SetNote(n).SetText(in.Text).Save(ctx)
	if err != nil {
		return ProposalDetail{}, err
	}
	// A document of that title made since the check above leaves it pending,
	// as a change on a version saved meanwhile is.
	if !in.ReviewOnly && c.Origin.IsAgent() && a.editor(c) == nil {
		var lost *wire.Error
		if err := s.accept(ctx, p, c.UserID, c.Origin); err != nil && !(errors.As(err, &lost) && lost.Code == "knowledge_name_taken") {
			return ProposalDetail{}, err
		}
	}
	return s.GetProposal(ctx, c, teamID, p.ID)
}

// folderAt is the folder of spaceID that names reach from its root, or the
// root itself for none.
func (s *Service) folderAt(ctx context.Context, spaceID string, names []string) (string, error) {
	id := ""
	for i, n := range names {
		f, err := s.DB.KnowledgeFolder.Query().Where(knowledgefolder.SpaceID(spaceID), knowledgefolder.ParentID(id), knowledgefolder.Name(strings.TrimSpace(n))).Only(ctx)
		if ent.IsNotFound(err) {
			return "", invalid("No folder "+strings.Join(names[:i+1], "/")+" in this space: folders are named from its root and must exist", "folders", i)
		}
		if err != nil {
			return "", err
		}
		id = f.ID
	}
	return id, nil
}

// proposalsIn applies the same live-document and current-space rules to
// the count and the list. An unaccepted new document has only a space.
func proposalsIn(spaces []string) predicate.KnowledgeProposal {
	return knowledgeproposal.Or(
		knowledgeproposal.And(knowledgeproposal.DocumentID(""), knowledgeproposal.SpaceIDIn(spaces...)),
		func(sel *sql.Selector) {
			d := sql.Table(knowledgedocument.Table)
			docs := sql.Select(d.C(knowledgedocument.FieldID)).From(d)
			knowledgedocument.SpaceIDIn(spaces...)(docs)
			knowledgedocument.DeletedAtIsNil()(docs)
			sel.Where(sql.In(sel.C(knowledgeproposal.FieldDocumentID), docs))
		},
	)
}

// Proposals is what the caller sees of teamID's proposals: those to the
// spaces they edit, and their own, newest first; state filters them.
func (s *Service) Proposals(ctx context.Context, c Caller, teamID, state string) (ProposalList, error) {
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return ProposalList{}, err
	}
	q := s.DB.KnowledgeProposal.Query().Where(knowledgeproposal.TeamID(teamID)).Order(ent.Desc(knowledgeproposal.FieldCreatedAt), ent.Desc(knowledgeproposal.FieldID))
	if state != "" {
		if knowledgeproposal.StateValidator(knowledgeproposal.State(state)) != nil {
			return ProposalList{}, invalid("pending, accepted, declined or withdrawn", "state")
		}
		q = q.Where(knowledgeproposal.StateEQ(knowledgeproposal.State(state)))
	}
	spaces, err := s.DB.KnowledgeSpace.Query().Where(knowledgespace.TeamID(teamID)).All(ctx)
	if err != nil {
		return ProposalList{}, err
	}
	stand, err := s.standings(ctx, m, spaces)
	if err != nil {
		return ProposalList{}, err
	}
	var edit, read []string
	for id, a := range stand {
		if a.edit {
			edit = append(edit, id)
		} else if a.read {
			read = append(read, id)
		}
	}
	q.Where(knowledgeproposal.Or(proposalsIn(edit), knowledgeproposal.And(knowledgeproposal.AuthorID(c.UserID), proposalsIn(read))))
	// Only the history is bounded. The pending list must reach every
	// decision counted by Attention. Fetch the proposed text only on open.
	if state != string(knowledgeproposal.StatePending) {
		q.Limit(200)
	}
	fields := slices.DeleteFunc(slices.Clone(knowledgeproposal.Columns), func(f string) bool { return f == knowledgeproposal.FieldText })
	rows, err := q.Select(fields...).All(ctx)
	if err != nil {
		return ProposalList{}, err
	}
	out := ProposalList{Proposals: []Proposal{}}
	authors := map[string]bool{}
	var onDocs []string
	for _, p := range rows {
		authors[p.AuthorID] = true
		if p.DocumentID != "" {
			onDocs = append(onDocs, p.DocumentID)
		}
	}
	people, err := s.people(ctx, authors)
	if err != nil {
		return ProposalList{}, err
	}
	docs := map[string]*ent.KnowledgeDocument{}
	for batch := range slices.Chunk(onDocs, 500) {
		live, err := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.IDIn(batch...), knowledgedocument.DeletedAtIsNil()).All(ctx)
		if err != nil {
			return ProposalList{}, err
		}
		for _, d := range live {
			docs[d.ID] = d
		}
	}
	for _, p := range rows {
		d := docs[p.DocumentID]
		spaceID := p.SpaceID
		if p.DocumentID != "" {
			if d == nil {
				continue
			}
			spaceID = d.SpaceID
		}
		a := stand[spaceID]
		if !a.read || (!a.edit && p.AuthorID != c.UserID) {
			continue
		}
		out.Proposals = append(out.Proposals, proposalView(p, d, people[p.AuthorID], a.reviewer(c, p) == nil))
	}
	return out, nil
}

// proposalView is p as a list shows it; d is its document, nil for a new document's
// proposal not yet accepted.
func proposalView(p *ent.KnowledgeProposal, d *ent.KnowledgeDocument, author Person, canDecide bool) Proposal {
	made := origin.Origin{Actor: string(p.Actor), Client: string(p.Client), Computer: p.Computer, Session: p.SessionID}
	v := Proposal{ID: p.ID, DocumentTitle: p.Title, SpaceID: p.SpaceID, FolderID: p.FolderID, BaseVersion: p.BaseVersion,
		Author: author, Origin: made, Note: p.Note, State: string(p.State),
		CanDecide: canDecide && p.State == knowledgeproposal.StatePending, Reason: p.Reason, Version: p.Version, CreatedAt: team.Time(p.CreatedAt)}
	if d != nil {
		v.DocumentID, v.DocumentTitle, v.SpaceID, v.FolderID = d.ID, d.Title, d.SpaceID, d.FolderID
		v.Stale = p.State == knowledgeproposal.StatePending && p.BaseVersion != d.CurrentVersion
	}
	if p.DecidedAt != nil {
		t := team.Time(*p.DecidedAt)
		v.DecidedAt = &t
	}
	return v
}

// proposal is a proposal of teamID the caller may see: their own, or one to
// a space they edit; with its document, nil for a new document's proposal not
// yet accepted.
func (s *Service) proposal(ctx context.Context, c Caller, teamID, proposalID string) (*ent.KnowledgeProposal, *ent.KnowledgeDocument, access, error) {
	p, err := s.DB.KnowledgeProposal.Query().Where(knowledgeproposal.ID(proposalID), knowledgeproposal.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) {
		if _, err := s.member(ctx, c, teamID); err != nil {
			return nil, nil, access{}, err
		}
		return nil, nil, access{}, notFound()
	}
	if err != nil {
		return nil, nil, access{}, err
	}
	var d *ent.KnowledgeDocument
	var a access
	if p.DocumentID == "" {
		a, err = s.space(ctx, c, teamID, p.SpaceID)
	} else {
		d, a, err = s.document(ctx, c, teamID, p.DocumentID)
	}
	if err != nil {
		return nil, nil, access{}, err
	}
	if !a.edit && p.AuthorID != c.UserID {
		return nil, nil, access{}, notFound()
	}
	return p, d, a, nil
}

// GetProposal is one proposal with its text and its base's.
func (s *Service) GetProposal(ctx context.Context, c Caller, teamID, proposalID string) (ProposalDetail, error) {
	p, d, a, err := s.proposal(ctx, c, teamID, proposalID)
	if err != nil {
		return ProposalDetail{}, err
	}
	var base *ent.KnowledgeVersion
	if d != nil && p.BaseVersion > 0 {
		base, err = s.DB.KnowledgeVersion.Query().Where(knowledgeversion.DocumentID(d.ID), knowledgeversion.Number(p.BaseVersion)).Only(ctx)
		if err != nil && !ent.IsNotFound(err) {
			return ProposalDetail{}, err
		}
	}
	people, err := s.people(ctx, map[string]bool{p.AuthorID: true})
	if err != nil {
		return ProposalDetail{}, err
	}
	out := ProposalDetail{Proposal: proposalView(p, d, people[p.AuthorID], a.reviewer(c, p) == nil), Text: p.Text}
	if base != nil {
		out.BaseText = base.Text
	}
	return out, nil
}

// Decision is an editor's accept or decline; a decline gives a reason.
type Decision struct {
	Reason string `json:"reason"`
}

// Accept makes a pending proposal the document's next version, or the new
// document it proposes, under its author's name; an editor's, or their
// agent's where the space takes its changes. A proposal on a version that is
// no longer current is knowledge_stale and stays pending.
func (s *Service) Accept(ctx context.Context, c Caller, teamID, proposalID string) (ProposalDetail, error) {
	p, d, _, err := s.decidable(ctx, c, teamID, proposalID)
	if err != nil {
		return ProposalDetail{}, err
	}
	if d != nil && p.BaseVersion != d.CurrentVersion {
		return ProposalDetail{}, stale()
	}
	if err := s.accept(ctx, p, c.UserID, c.Origin); err != nil {
		return ProposalDetail{}, err
	}
	return s.GetProposal(ctx, c, teamID, p.ID)
}

// accept writes a pending proposal's text as the next version of its
// document, under its author's name and with where it came from, and
// closes it as accepted by `by` from `from`. A version saved meanwhile makes
// it knowledge_stale, and a proposal decided meanwhile
// knowledge_proposal_decided.
func (s *Service) accept(ctx context.Context, p *ent.KnowledgeProposal, by string, from origin.Origin) error {
	made := origin.Origin{Actor: string(p.Actor), Client: string(p.Client), Computer: p.Computer, Session: p.SessionID}
	if p.DocumentID == "" {
		return s.acceptNew(ctx, p, by, from, made)
	}
	return s.write(ctx, p.DocumentID, p.BaseVersion, p.AuthorID, made, p.Note, p.Text, func(tx *ent.Tx) error {
		n, err := decided(tx.KnowledgeProposal.Update().Where(knowledgeproposal.ID(p.ID), knowledgeproposal.StateEQ(knowledgeproposal.StatePending)), from).
			SetState(knowledgeproposal.StateAccepted).SetDecidedBy(by).SetDecidedAt(s.now()).SetVersion(p.BaseVersion + 1).Save(ctx)
		if err == nil && n == 0 {
			return wire.E(http.StatusConflict, "knowledge_proposal_decided")
		}
		if err != nil {
			return err
		}
		// The version already says who made it: a proposal its own author's agent accepted as it was made says
		// nothing more, so only a decision by someone else is recorded.
		if by == p.AuthorID {
			return nil
		}
		return decision(ctx, tx.Client(), p, by, from, s.now(), teamactivity.ActionAccepted, "")
	})
}

// acceptNew makes the document a pending new document's proposal names, as
// version 1 under its author's name with where it came from, and closes the
// proposal as accepted by `by`, naming the document. A folder deleted since
// is knowledge_not_found, a title taken since knowledge_name_taken, and both
// leave it pending.
func (s *Service) acceptNew(ctx context.Context, p *ent.KnowledgeProposal, by string, from, made origin.Origin) error {
	if err := s.inFolder(ctx, p.SpaceID, p.FolderID); err != nil {
		return err
	}
	return s.inTx(ctx, func(tx *ent.Tx) error {
		at := s.now()
		d, err := makeDocument(ctx, tx, p.TeamID, p.SpaceID, p.FolderID, p.Title, p.Text, p.Note, p.AuthorID, made, at)
		if err != nil {
			return err
		}
		n, err := decided(tx.KnowledgeProposal.Update().Where(knowledgeproposal.ID(p.ID), knowledgeproposal.StateEQ(knowledgeproposal.StatePending)), from).
			SetState(knowledgeproposal.StateAccepted).SetDecidedBy(by).SetDecidedAt(at).SetDocumentID(d.ID).SetVersion(1).Save(ctx)
		if err == nil && n == 0 {
			return wire.E(http.StatusConflict, "knowledge_proposal_decided")
		}
		if err != nil || by == p.AuthorID {
			return err
		}
		return activity.Record(ctx, tx.Client(), p.TeamID, by, from, at, activity.Entry{Subject: teamactivity.SubjectProposal, SubjectID: p.ID,
			SpaceID: d.SpaceID, Title: d.Title, Action: teamactivity.ActionAccepted})
	})
}

// decision records a proposal's acceptance or decline (ADR 0090).
func decision(ctx context.Context, db *ent.Client, p *ent.KnowledgeProposal, by string, from origin.Origin, at time.Time, action teamactivity.Action, reason string) error {
	spaceID, title := p.SpaceID, p.Title
	if p.DocumentID != "" {
		d, err := db.KnowledgeDocument.Get(ctx, p.DocumentID)
		if err != nil {
			return err
		}
		spaceID, title = d.SpaceID, d.Title
	}
	return activity.Record(ctx, db, p.TeamID, by, from, at, activity.Entry{Subject: teamactivity.SubjectProposal, SubjectID: p.ID,
		SpaceID: spaceID, Title: title, Action: action, After: reason})
}

// Decline closes a pending proposal with a reason; an editor's.
func (s *Service) Decline(ctx context.Context, c Caller, teamID, proposalID string, in Decision) (ProposalDetail, error) {
	p, _, _, err := s.decidable(ctx, c, teamID, proposalID)
	if err != nil {
		return ProposalDetail{}, err
	}
	reason := strings.TrimSpace(in.Reason)
	if reason == "" || utf8.RuneCountInString(reason) > 500 {
		return ProposalDetail{}, invalid("A reason of 1 to 500 characters", "reason")
	}
	if err := s.inTx(ctx, func(tx *ent.Tx) error {
		if err := closeProposal(ctx, tx.Client(), p.ID, knowledgeproposal.StateDeclined, c.UserID, c.Origin, s.now(), reason); err != nil {
			return err
		}
		return decision(ctx, tx.Client(), p, c.UserID, c.Origin, s.now(), teamactivity.ActionDeclined, reason)
	}); err != nil {
		return ProposalDetail{}, err
	}
	return s.GetProposal(ctx, c, teamID, p.ID)
}

// Withdraw closes the caller's own pending proposal.
func (s *Service) Withdraw(ctx context.Context, c Caller, teamID, proposalID string) (ProposalDetail, error) {
	p, _, _, err := s.proposal(ctx, c, teamID, proposalID)
	if err != nil {
		return ProposalDetail{}, err
	}
	if p.AuthorID != c.UserID {
		return ProposalDetail{}, wire.E(http.StatusForbidden, "knowledge_not_author")
	}
	if err := closeProposal(ctx, s.DB, p.ID, knowledgeproposal.StateWithdrawn, c.UserID, c.Origin, s.now(), ""); err != nil {
		return ProposalDetail{}, err
	}
	return s.GetProposal(ctx, c, teamID, p.ID)
}

// An agent cannot decide its own pending work, even if the space has
// switched to direct writes since submission. Its person can still review it.
func (a access) reviewer(c Caller, p *ent.KnowledgeProposal) error {
	if err := a.editor(c); err != nil {
		return err
	}
	if c.Origin.IsAgent() && p.AuthorID == c.UserID && p.Actor == knowledgeproposal.ActorAgent {
		return reviews()
	}
	return nil
}

func (s *Service) decidable(ctx context.Context, c Caller, teamID, proposalID string) (*ent.KnowledgeProposal, *ent.KnowledgeDocument, access, error) {
	p, d, a, err := s.proposal(ctx, c, teamID, proposalID)
	if err != nil {
		return nil, nil, access{}, err
	}
	if err := a.reviewer(c, p); err != nil {
		return nil, nil, access{}, err
	}
	if p.State != knowledgeproposal.StatePending {
		return nil, nil, access{}, wire.E(http.StatusConflict, "knowledge_proposal_decided")
	}
	return p, d, a, nil
}

// decided records where a proposal's decision came from.
func decided(u *ent.KnowledgeProposalUpdate, from origin.Origin) *ent.KnowledgeProposalUpdate {
	return u.SetDecidedActor(knowledgeproposal.DecidedActor(from.Actor)).SetDecidedClient(knowledgeproposal.DecidedClient(from.Client)).
		SetDecidedComputer(from.Computer).SetDecidedSessionID(from.Session)
}

// closeProposal moves a pending proposal to state once, by a conditional update.
func closeProposal(ctx context.Context, db *ent.Client, id string, state knowledgeproposal.State, by string, from origin.Origin, at time.Time, reason string) error {
	n, err := decided(db.KnowledgeProposal.Update().Where(knowledgeproposal.ID(id), knowledgeproposal.StateEQ(knowledgeproposal.StatePending)), from).
		SetState(state).SetDecidedBy(by).SetDecidedAt(at).SetReason(reason).Save(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return wire.E(http.StatusConflict, "knowledge_proposal_decided")
	}
	return nil
}
