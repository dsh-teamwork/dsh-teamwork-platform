// Package loops holds every rule about a team's loops (docs/tech/loops.md):
// requests that need an answer, with an owner, responders and an append-only
// list of events, each sent by a person (ADR 0093). An agent only drafts a
// loop or a reply, which its member sends (ADR 0094).
// internal/httpapi maps routes to it.
package loops

import (
	"cmp"
	"context"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/artifacts"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loop"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopdraft"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopevent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopparticipant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/predicate"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/ratewindow"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/schema"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/pageselection"
)

// The limits a loop is held to (docs/tech/loops.md, "Architecture").
const (
	MaxTitle      = 120
	MaxBody       = 20000
	MaxRefs       = 10
	MaxResponders = 50
	// MaxDrafts is how many drafts one member keeps in a team.
	MaxDrafts = 50
	// OpensPerHour is how many loops one member opens in an hour.
	OpensPerHour = 50
	// AssistsPerDay is how often one member's steps call the platform's model
	// in a day: guidance or a sentence read into a loop.
	AssistsPerDay = 200
	// MaxSnooze is how far ahead a loop may be put off, and MaxDue how far
	// ahead it may be due.
	MaxSnooze = 30 * 24 * time.Hour
	MaxDue    = 366 * 24 * time.Hour
	listSize  = 100
)

// Assistant is the platform's model (internal/assist): one question, one
// answer, a JSON object where asJSON asks for one.
type Assistant interface {
	Complete(ctx context.Context, system, user string, asJSON bool) (string, error)
}

// Service is the loops' rules over the database. Knowledge and Artifacts
// answer whether a responder may read what a loop links; either may be nil,
// and a link to what it would answer for is then refused.
type Service struct {
	DB        *ent.Client
	Team      *team.Service
	Knowledge *knowledge.Service
	Artifacts *artifacts.Service
	// Assist is the platform's model, nil while none is configured.
	Assist Assistant
	Now    func() time.Time
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now().UTC()
	}
	return time.Now().UTC()
}

// Caller is who asks: a member (UserID). TeamID, when set, is the one team a
// computer token reaches. Origin is where the request came from, recorded on
// every event (ADR 0090).
type Caller struct {
	UserID string
	TeamID string
	Origin origin.Origin
}

func notFound() error    { return wire.E(http.StatusNotFound, "loop_not_found") }
func changed() error     { return wire.E(http.StatusConflict, "loop_state_changed") }
func needsPerson() error { return wire.E(http.StatusForbidden, "loop_needs_person") }
func notYours() error    { return wire.E(http.StatusForbidden, "loop_not_participant") }
func tooMany() error     { return wire.E(http.StatusTooManyRequests, "loop_rate_limited") }
func draftGone() error   { return wire.E(http.StatusNotFound, "loop_draft_not_found") }
func invalid(message string, at ...any) error {
	var is wire.Issues
	is.Add(message, at...)
	return is.Err()
}

// member re-reads the caller's membership of teamID: a team they are not in
// is a 404, and a token for one team reaches no other.
func (s *Service) member(ctx context.Context, c Caller, teamID string) (*ent.Membership, error) {
	if c.TeamID != "" && c.TeamID != teamID {
		return nil, wire.E(http.StatusNotFound, wire.TeamNotFound)
	}
	return s.Team.RequireMembership(ctx, c.UserID, teamID, false)
}

// Person is a participant, by name and handle, never by email (ADR 0088).
type Person struct {
	ID     string  `json:"id"`
	Name   *string `json:"name"`
	Handle string  `json:"handle"`
	Image  *string `json:"image"`
}

// Subject is what a loop was opened beside.
type Subject struct {
	Type string `json:"type"`
	ID   string `json:"id"`
	*schema.PageLocation
}

// A range is relative to one published version, never to the latest version.
func (s *Service) checkLocation(ctx context.Context, subject Subject) error {
	loc := subject.PageLocation
	if loc == nil {
		return nil
	}
	if loc.Version < 1 {
		return invalid("A page version is required for a location", "subject", "version")
	}
	selected := loc.Anchor != "" || loc.Quote != ""
	if subject.Type == "document" {
		q := s.DB.KnowledgeVersion.Query().Where(knowledgeversion.DocumentID(subject.ID), knowledgeversion.Number(loc.Version))
		if !selected {
			q.Select(knowledgeversion.FieldID)
		}
		version, err := q.Only(ctx)
		if ent.IsNotFound(err) {
			return invalid("An existing document version", "subject", "version")
		}
		if err != nil || !selected {
			return err
		}
		anchor, ok := pageselection.CheckDocument(version.Text, loc.Quote, loc.Anchor)
		if !ok {
			return invalid("A passage of up to 500 characters from this document version", "subject")
		}
		loc.Anchor = anchor
		return nil
	}
	if selected {
		anchor, ok := pageselection.Check(loc.Quote, loc.Anchor)
		if !ok {
			return invalid("A selection requires start and end offsets and up to 500 characters of text", "subject")
		}
		loc.Anchor = anchor
	}
	ok, err := s.DB.ArtifactVersion.Query().Where(artifactversion.ArtifactID(subject.ID), artifactversion.Number(loc.Version)).Exist(ctx)
	if err != nil {
		return err
	}
	if !ok {
		return invalid("An existing page version", "subject", "version")
	}
	return nil
}

// Progress is how many responders replied out of how many were asked; a
// loop to everyone asks the team's members now, but for its owner.
type Progress struct {
	Replied int `json:"replied"`
	Total   int `json:"total"`
}

// Summary is a loop as a list shows it.
type Summary struct {
	Revision string   `json:"revision"`
	Archived bool     `json:"archived"`
	ID       string   `json:"id"`
	Kind     string   `json:"kind"`
	Title    string   `json:"title"`
	Audience string   `json:"audience"`
	State    string   `json:"state"`
	Owner    Person   `json:"owner"`
	Subject  *Subject `json:"subject"`
	// Role and MyState are the caller's: null for an admin or a member of a
	// loop to everyone who has not acted on it yet.
	Role    *string `json:"role"`
	MyState *string `json:"myState"`
	// SnoozedUntil is when the caller put it off until, null if they did not
	// or that time has passed.
	SnoozedUntil *string `json:"snoozedUntil"`
	DueAt        *string `json:"dueAt"`
	// Brief is retired and always null.
	Brief     *string  `json:"brief"`
	Progress  Progress `json:"progress"`
	CreatedAt string   `json:"createdAt"`
	UpdatedAt string   `json:"updatedAt"`
	ClosedAt  *string  `json:"closedAt"`
}

// Participant is one member of a loop.
type Participant struct {
	Person Person `json:"person"`
	Role   string `json:"role"`
	State  string `json:"state"`
}

// Event is one step of a loop.
type Event struct {
	ID   string   `json:"id"`
	Type string   `json:"type"`
	By   Person   `json:"by"`
	Body string   `json:"body"`
	To   *Person  `json:"to"`
	Refs []string `json:"refs"`
	origin.Origin
	CreatedAt string `json:"createdAt"`
}

// Unreadable is one linked document or artifact some responders may not read;
// the loop grants them nothing, so it says so.
type Unreadable struct {
	Ref    string   `json:"ref"`
	People []Person `json:"people"`
}

// Detail is a loop with everything in it, visible to everyone who sees it.
type Detail struct {
	Assist bool `json:"assist"`
	Summary
	Participants []Participant `json:"participants"`
	Events       []Event       `json:"events"`
	// Digest is retired and always null.
	Digest *string `json:"digest"`
	// Unreadable is null in the answer to a step that added no links.
	Unreadable *[]Unreadable `json:"unreadable"`
}

// List is GET .../loops's answer.
type List struct {
	Counts map[string]int `json:"counts"`
	Loops  []Summary      `json:"loops"`
	// Assist says whether the platform's model is on: a sentence may be read
	// into a loop.
	Assist bool `json:"assist"`
}

// Input opens a loop: to named members (To) or to everyone in the team.
type Input struct {
	Kind     string   `json:"kind"`
	Title    string   `json:"title"`
	Body     string   `json:"body"`
	To       []string `json:"to"`
	Everyone bool     `json:"everyone"`
	Subject  *Subject `json:"subject"`
	Refs     []string `json:"refs"`
	// DueAt is when it is needed by, RFC 3339, or null.
	DueAt *string `json:"dueAt"`
}

// Step is what an action on a loop carries: a body for a reply, a follow-up
// and a decline, the member a forward goes to, a reply's links, and the time
// a snooze lasts until (null to end one).
type Step struct {
	Body  string   `json:"body"`
	To    string   `json:"to"`
	Refs  []string `json:"refs"`
	Until *string  `json:"until"`
}

// The actions on a loop, as the route names them.
const (
	Claim    = "claim"
	Reply    = "reply"
	FollowUp = "follow-up"
	Forward  = "forward"
	Decline  = "decline"
	Complete = "complete"
	Snooze   = "snooze"
)

var open = []loop.State{loop.StatePending, loop.StateInProgress, loop.StateAwaiting}

func body(v string, required bool) (string, error) {
	v = strings.TrimSpace(v)
	if (required && v == "") || utf8.RuneCountInString(v) > MaxBody || !utf8.ValidString(v) {
		return "", invalid("Text of 1 to 20000 characters", "body")
	}
	return v, nil
}

func refs(v []string, field string) ([]string, error) {
	if len(v) > MaxRefs {
		return nil, invalid("At most 10 links", field)
	}
	out := []string{}
	for i, r := range v {
		kind, id, ok := strings.Cut(r, ":")
		if !ok || (kind != "document" && kind != "artifact") || id == "" || len(id) > 32 {
			return nil, invalid("document:<id> or artifact:<id>", field, i)
		}
		if !slices.Contains(out, r) {
			out = append(out, r)
		}
	}
	return out, nil
}

// Open opens a loop and writes its first event. Anyone in the team may open
// one to everyone; named responders are members of the team other than the
// owner. An agent drafts one instead (Draft).
func (s *Service) Open(ctx context.Context, c Caller, teamID string, in Input) (Detail, error) {
	if c.Origin.IsAgent() {
		return Detail{}, needsPerson()
	}
	return s.open(ctx, c, teamID, in, "", true)
}

// OpenFor opens a loop as ownerID from the console on an edition's behalf
// (edition.Host.OpenLoop): its provisioning, not the owner's click, so it
// spends none of the owner's OpensPerHour. Every other rule holds: the owner
// and every responder must be members of the team.
func (s *Service) OpenFor(ctx context.Context, ownerID, teamID string, in Input) (string, error) {
	d, err := s.open(ctx, Caller{UserID: ownerID, Origin: origin.FromConsole()}, teamID, in, "", false)
	return d.ID, err
}

// opening is an Input read and checked.
type opening struct {
	kind     loop.Kind
	title    string
	text     string
	links    []string
	subject  Subject
	audience loop.Audience
	to       []string
	due      *time.Time
}

// check reads in as the caller would open it; a draft is held to the same.
func (s *Service) check(ctx context.Context, c Caller, teamID string, in Input) (opening, error) {
	o := opening{kind: loop.Kind(in.Kind), subject: Subject{Type: "none"}, audience: loop.AudienceMembers}
	if loop.KindValidator(o.kind) != nil {
		return o, invalid("ask, do, review or handoff", "kind")
	}
	o.title = strings.TrimSpace(in.Title)
	if o.title == "" || utf8.RuneCountInString(o.title) > MaxTitle || strings.ContainsAny(o.title, "\r\n") {
		return o, invalid("A title of 1 to 120 characters on one line", "title")
	}
	var err error
	if o.text, err = body(in.Body, true); err != nil {
		return o, err
	}
	if o.links, err = refs(in.Refs, "refs"); err != nil {
		return o, err
	}
	if o.due, err = s.ahead(in.DueAt, MaxDue, "dueAt"); err != nil {
		return o, err
	}
	if in.Subject != nil {
		o.subject = *in.Subject
		if o.subject.Type != "document" && o.subject.Type != "artifact" || o.subject.ID == "" || len(o.subject.ID) > 32 {
			return o, invalid("A document or an artifact", "subject")
		}
		if ok, err := s.readable(ctx, c.UserID, teamID, o.subject.Type+":"+o.subject.ID); err != nil || !ok {
			if err != nil {
				return o, err
			}
			return o, invalid("A document or an artifact you read", "subject")
		}
		if err := s.checkLocation(ctx, o.subject); err != nil {
			return o, err
		}
		if ref := o.subject.Type + ":" + o.subject.ID; !slices.Contains(o.links, ref) && len(o.links) < MaxRefs {
			o.links = append([]string{ref}, o.links...)
		}
	}
	if in.Everyone {
		if len(in.To) > 0 {
			return o, invalid("Either everyone or named members", "to")
		}
		o.audience = loop.AudienceEveryone
		return o, nil
	}
	for _, id := range in.To {
		if id != c.UserID && !slices.Contains(o.to, id) {
			o.to = append(o.to, id)
		}
	}
	if len(o.to) == 0 || len(o.to) > MaxResponders {
		return o, invalid("1 to 50 members other than you", "to")
	}
	n, err := s.DB.Membership.Query().Where(membership.TeamID(teamID), membership.UserIDIn(o.to...)).Count(ctx)
	if err != nil {
		return o, err
	}
	if n != len(o.to) {
		return o, invalid("Members of this team", "to")
	}
	return o, nil
}

// ahead reads an RFC 3339 time no further ahead than limit, and not past; null
// or empty is none.
func (s *Service) ahead(v *string, limit time.Duration, field string) (*time.Time, error) {
	if v == nil || strings.TrimSpace(*v) == "" {
		return nil, nil
	}
	t, err := time.Parse(time.RFC3339, strings.TrimSpace(*v))
	now := s.now()
	// A minute's grace, for a clock a little behind the server's.
	if err != nil || t.Before(now.Add(-time.Minute)) || t.After(now.Add(limit)) {
		return nil, invalid("A time to come, in RFC 3339", field)
	}
	t = t.UTC()
	return &t, nil
}

// open is Open for a person or for the draft they send, which it deletes in
// the same transaction, so a draft sent twice at once opens one loop. limited
// counts the opening against the caller's OpensPerHour.
func (s *Service) open(ctx context.Context, c Caller, teamID string, in Input, draft string, limited bool) (Detail, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return Detail{}, err
	}
	o, err := s.check(ctx, c, teamID, in)
	if err != nil {
		return Detail{}, err
	}
	now := s.now()
	var id string
	err = s.tx(ctx, func(tx *ent.Tx) error {
		if err := spendDraft(ctx, tx, c, teamID, draft); err != nil {
			return err
		}
		// Counted in the same transaction, so an opening that fails spends nothing.
		if limited {
			if ok, err := s.spend(ctx, tx.Client(), "loop:"+c.UserID, OpensPerHour, time.Hour); err != nil || !ok {
				if err != nil {
					return err
				}
				return tooMany()
			}
		}
		row, err := tx.Loop.Create().SetTeamID(teamID).SetOwnerID(c.UserID).SetKind(o.kind).SetTitle(o.title).
			SetAudience(o.audience).SetSubjectType(loop.SubjectType(o.subject.Type)).SetSubjectID(o.subject.ID).
			SetSubjectLocation(o.subject.PageLocation).SetNillableDueAt(o.due).
			SetActor(loop.Actor(c.Origin.Actor)).SetClient(loop.Client(c.Origin.Client)).
			SetComputer(c.Origin.Computer).SetSessionID(c.Origin.Session).
			SetCreatedAt(now).SetUpdatedAt(now).Save(ctx)
		if err != nil {
			return err
		}
		id = row.ID
		parts := []*ent.LoopParticipantCreate{tx.LoopParticipant.Create().SetLoopID(id).SetTeamID(teamID).
			SetUserID(c.UserID).SetRole(loopparticipant.RoleOwner).SetCreatedAt(now).SetUpdatedAt(now)}
		for _, u := range o.to {
			parts = append(parts, tx.LoopParticipant.Create().SetLoopID(id).SetTeamID(teamID).SetUserID(u).
				SetRole(loopparticipant.RoleResponder).SetCreatedAt(now).SetUpdatedAt(now))
		}
		if err := tx.LoopParticipant.CreateBulk(parts...).Exec(ctx); err != nil {
			return err
		}
		return event(ctx, tx, id, teamID, c, loopevent.TypeOpened, o.text, "", o.links, now)
	})
	if err != nil {
		return Detail{}, err
	}
	return s.detail(ctx, c, teamID, id, true)
}

// spend counts one use against key, or answers that the window's limit is
// used: openings by the hour, the model's calls by the day.
func (s *Service) spend(ctx context.Context, db *ent.Client, key string, limit int, window time.Duration) (bool, error) {
	now := s.now()
	if err := db.RateWindow.Create().SetKey(key).SetWindowStart(now).SetCount(0).
		OnConflictColumns(ratewindow.FieldKey).Ignore().Exec(ctx); err != nil {
		return false, err
	}
	fresh, err := db.RateWindow.Update().Where(ratewindow.Key(key), ratewindow.WindowStartLTE(now.Add(-window))).
		SetCount(1).SetWindowStart(now).Save(ctx)
	if err != nil || fresh > 0 {
		return fresh > 0, err
	}
	counted, err := db.RateWindow.Update().Where(ratewindow.Key(key), ratewindow.CountLT(limit)).AddCount(1).Save(ctx)
	return counted > 0, err
}

func (s *Service) tx(ctx context.Context, run func(*ent.Tx) error) error {
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	if err := run(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

// event writes one step, and brings the loop back to everyone else who put
// it off: something happened in it.
func event(ctx context.Context, tx *ent.Tx, loopID, teamID string, c Caller, t loopevent.Type, text, to string, links []string, at time.Time) error {
	if links == nil {
		links = []string{}
	}
	if err := tx.LoopParticipant.Update().Where(loopparticipant.LoopID(loopID), loopparticipant.UserIDNEQ(c.UserID),
		loopparticipant.SnoozedUntilNotNil()).ClearSnoozedUntil().Exec(ctx); err != nil {
		return err
	}
	return tx.LoopEvent.Create().SetLoopID(loopID).SetTeamID(teamID).SetUserID(c.UserID).SetType(t).
		SetBody(text).SetToUserID(to).SetRefs(links).
		SetActor(loopevent.Actor(c.Origin.Actor)).SetClient(loopevent.Client(c.Origin.Client)).
		SetComputer(c.Origin.Computer).SetSessionID(c.Origin.Session).SetCreatedAt(at).Exec(ctx)
}

// standing is how the caller stands to one loop they may see.
type standing struct {
	m    *ent.Membership
	loop *ent.Loop
	// part is the caller's participant row, nil when they have none.
	part *ent.LoopParticipant
}

func (st standing) responder() bool {
	if st.part != nil {
		return st.part.Role == loopparticipant.RoleResponder
	}
	return st.loop.Audience == loop.AudienceEveryone && st.loop.OwnerID != st.m.UserID
}

// see is the loop of teamID the caller may see, or loop_not_found: its
// participants, every member for a loop to everyone, and the team's admins.
func (s *Service) see(ctx context.Context, c Caller, teamID, loopID string) (standing, error) {
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return standing{}, err
	}
	l, err := s.DB.Loop.Query().Where(loop.ID(loopID), loop.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) {
		return standing{}, notFound()
	}
	if err != nil {
		return standing{}, err
	}
	p, err := s.DB.LoopParticipant.Query().Where(loopparticipant.LoopID(l.ID), loopparticipant.UserID(c.UserID)).Only(ctx)
	if err != nil && !ent.IsNotFound(err) {
		return standing{}, err
	}
	if p == nil && l.Audience != loop.AudienceEveryone && m.Role != membership.RoleAdmin {
		return standing{}, notFound()
	}
	return standing{m: m, loop: l, part: p}, nil
}

// Manage changes a loop's lifecycle independently of its business state.
func (s *Service) Manage(ctx context.Context, c Caller, teamID, id, action, expected string) error {
	if c.Origin.IsAgent() {
		return needsPerson()
	}
	st, err := s.see(ctx, c, teamID, id)
	if err != nil {
		return err
	}
	if st.loop.OwnerID != c.UserID && st.m.Role != membership.RoleAdmin {
		return notYours()
	}
	return s.tx(ctx, func(tx *ent.Tx) error {
		update := tx.Loop.Update().Where(loop.ID(id), loop.TeamID(teamID)).SetUpdatedAt(s.now())
		switch action {
		case "archive":
			update.Where(loop.ArchivedAtIsNil()).SetArchivedAt(s.now())
		case "restore":
			update.Where(loop.ArchivedAtNotNil()).ClearArchivedAt()
		case "delete":
			if expected == "" {
				return invalid("Name the revision you confirmed", "revision")
			}
			if expected != st.loop.UpdatedAt.UTC().Format(time.RFC3339Nano) {
				return changed()
			}
			n, err := tx.Loop.Delete().Where(loop.ID(id), loop.UpdatedAtEQ(st.loop.UpdatedAt)).Exec(ctx)
			if err == nil && n != 1 {
				return changed()
			}
			if err != nil {
				return err
			}
			if _, err := tx.LoopParticipant.Delete().Where(loopparticipant.LoopID(id)).Exec(ctx); err != nil {
				return err
			}
			if _, err := tx.LoopEvent.Delete().Where(loopevent.LoopID(id)).Exec(ctx); err != nil {
				return err
			}
			_, err = tx.LoopDraft.Delete().Where(loopdraft.LoopID(id)).Exec(ctx)
			return err
		default:
			return changed()
		}
		n, err := update.Save(ctx)
		if err != nil {
			return err
		}
		if n != 1 {
			return changed()
		}
		return nil
	})
}

// Act takes one step on a loop. Every step is its member's: an agent drafts a
// reply instead (ADR 0094). Each step moves the state it requires to the next
// in one conditional update, so of two steps at once only one wins and the
// other is loop_state_changed.
func (s *Service) Act(ctx context.Context, c Caller, teamID, loopID, action string, in Step) (Detail, error) {
	if c.Origin.IsAgent() {
		return Detail{}, needsPerson()
	}
	return s.act(ctx, c, teamID, loopID, action, in, "")
}

// act is Act for a person or for the reply draft they send, which it deletes
// in the step's transaction.
func (s *Service) act(ctx context.Context, c Caller, teamID, loopID, action string, in Step, draft string) (Detail, error) {
	st, err := s.see(ctx, c, teamID, loopID)
	if err != nil {
		return Detail{}, err
	}
	l, now := st.loop, s.now()
	if l.ArchivedAt != nil || !slices.Contains(open, l.State) {
		return Detail{}, changed()
	}
	owner := l.OwnerID == c.UserID
	var run func(*ent.Tx) error
	switch action {
	case Claim:
		if !st.responder() {
			return Detail{}, notYours()
		}
		run = func(tx *ent.Tx) error {
			if err := s.mine(ctx, tx, st, now, []loopparticipant.State{loopparticipant.StatePending, loopparticipant.StateInProgress}, loopparticipant.StateInProgress); err != nil {
				return err
			}
			if l.Audience == loop.AudienceMembers && l.State == loop.StatePending {
				if err := move(ctx, tx, l.ID, now, []loop.State{loop.StatePending}, loop.StateInProgress); err != nil {
					return err
				}
			} else if err := move(ctx, tx, l.ID, now, open, ""); err != nil {
				return err
			}
			return event(ctx, tx, l.ID, teamID, c, loopevent.TypeClaimed, "", "", nil, now)
		}
	case Reply:
		if !st.responder() {
			return Detail{}, notYours()
		}
		text, err := body(in.Body, true)
		if err != nil {
			return Detail{}, err
		}
		links, err := refs(in.Refs, "refs")
		if err != nil {
			return Detail{}, err
		}
		run = func(tx *ent.Tx) error {
			if err := s.mine(ctx, tx, st, now, []loopparticipant.State{loopparticipant.StatePending, loopparticipant.StateInProgress, loopparticipant.StateAwaiting}, loopparticipant.StateAwaiting); err != nil {
				return err
			}
			if err := move(ctx, tx, l.ID, now, open, loop.StateAwaiting); err != nil {
				return err
			}
			return event(ctx, tx, l.ID, teamID, c, loopevent.TypeReplied, text, "", links, now)
		}
	case FollowUp:
		if !owner {
			return Detail{}, notYours()
		}
		text, err := body(in.Body, true)
		if err != nil {
			return Detail{}, err
		}
		run = func(tx *ent.Tx) error {
			if err := move(ctx, tx, l.ID, now, []loop.State{loop.StateAwaiting}, loop.StatePending); err != nil {
				return err
			}
			// Everyone who replied is asked again; who declined stays out.
			if _, err := tx.LoopParticipant.Update().Where(loopparticipant.LoopID(l.ID), loopparticipant.RoleEQ(loopparticipant.RoleResponder),
				loopparticipant.StateEQ(loopparticipant.StateAwaiting)).SetState(loopparticipant.StatePending).SetUpdatedAt(now).Save(ctx); err != nil {
				return err
			}
			return event(ctx, tx, l.ID, teamID, c, loopevent.TypeFollowedUp, text, "", nil, now)
		}
	case Forward:
		if l.Audience == loop.AudienceEveryone {
			return Detail{}, invalid("A loop to everyone already asks every member", "to")
		}
		if !st.responder() || st.part == nil {
			return Detail{}, notYours()
		}
		if in.To == "" || in.To == c.UserID || in.To == l.OwnerID {
			return Detail{}, invalid("A member other than you and its owner", "to")
		}
		if _, err := s.Team.RequireMembership(ctx, in.To, teamID, false); err != nil {
			return Detail{}, invalid("A member of this team", "to")
		}
		asked, err := s.DB.LoopParticipant.Query().Where(loopparticipant.LoopID(l.ID), loopparticipant.UserID(in.To),
			loopparticipant.RoleEQ(loopparticipant.RoleResponder)).Exist(ctx)
		if err != nil {
			return Detail{}, err
		}
		if asked {
			return Detail{}, invalid("A member it does not already ask", "to")
		}
		text, err := body(in.Body, false)
		if err != nil {
			return Detail{}, err
		}
		run = func(tx *ent.Tx) error {
			n, err := tx.LoopParticipant.Update().Where(loopparticipant.ID(st.part.ID), loopparticipant.RoleEQ(loopparticipant.RoleResponder),
				loopparticipant.StateIn(loopparticipant.StatePending, loopparticipant.StateInProgress)).
				SetRole(loopparticipant.RoleWatcher).SetUpdatedAt(now).Save(ctx)
			if err != nil {
				return err
			}
			if n == 0 {
				return changed()
			}
			if err := tx.LoopParticipant.Create().SetLoopID(l.ID).SetTeamID(teamID).SetUserID(in.To).
				SetRole(loopparticipant.RoleResponder).SetState(loopparticipant.StatePending).SetCreatedAt(now).SetUpdatedAt(now).
				OnConflictColumns(loopparticipant.FieldLoopID, loopparticipant.FieldUserID).
				Update(func(u *ent.LoopParticipantUpsert) {
					// Only a watcher's row is there to take: a responder was refused above.
					u.SetRole(loopparticipant.RoleResponder).SetState(loopparticipant.StatePending).SetUpdatedAt(now)
				}).Exec(ctx); err != nil {
				return err
			}
			if err := s.settle(ctx, tx, l, now); err != nil {
				return err
			}
			return event(ctx, tx, l.ID, teamID, c, loopevent.TypeForwarded, text, in.To, nil, now)
		}
	case Decline:
		if !st.responder() {
			return Detail{}, notYours()
		}
		text, err := body(in.Body, true)
		if err != nil {
			return Detail{}, err
		}
		run = func(tx *ent.Tx) error {
			if err := s.mine(ctx, tx, st, now, []loopparticipant.State{loopparticipant.StatePending, loopparticipant.StateInProgress}, loopparticipant.StateDeclined); err != nil {
				return err
			}
			if err := s.settle(ctx, tx, l, now); err != nil {
				return err
			}
			return event(ctx, tx, l.ID, teamID, c, loopevent.TypeDeclined, text, "", nil, now)
		}
	case Complete:
		if !owner {
			return Detail{}, notYours()
		}
		text, err := body(in.Body, false)
		if err != nil {
			return Detail{}, err
		}
		run = func(tx *ent.Tx) error {
			n, err := tx.Loop.Update().Where(loop.ID(l.ID), loop.StateIn(open...)).
				SetState(loop.StateDone).SetClosedAt(now).SetUpdatedAt(now).Save(ctx)
			if err != nil {
				return err
			}
			if n == 0 {
				return changed()
			}
			return event(ctx, tx, l.ID, teamID, c, loopevent.TypeCompleted, text, "", nil, now)
		}
	case Snooze:
		// Only the caller's own list changes: no event, and the loop is not
		// marked changed for anyone else.
		if !owner && !st.responder() && st.part == nil {
			return Detail{}, notYours()
		}
		until, err := s.ahead(in.Until, MaxSnooze, "until")
		if err != nil {
			return Detail{}, err
		}
		run = func(tx *ent.Tx) error {
			if st.part == nil {
				err := tx.LoopParticipant.Create().SetLoopID(l.ID).SetTeamID(teamID).SetUserID(c.UserID).
					SetRole(loopparticipant.RoleResponder).SetState(loopparticipant.StatePending).
					SetNillableSnoozedUntil(until).SetCreatedAt(now).SetUpdatedAt(now).Exec(ctx)
				if ent.IsConstraintError(err) {
					return changed()
				}
				return err
			}
			u := tx.LoopParticipant.UpdateOneID(st.part.ID).SetUpdatedAt(now)
			if until == nil {
				u.ClearSnoozedUntil()
			} else {
				u.SetSnoozedUntil(*until)
			}
			return u.Exec(ctx)
		}
	default:
		return Detail{}, notFound()
	}
	step := run
	run = func(tx *ent.Tx) error {
		// Hold the loop's write lock until the step commits, so archive and
		// delete cannot interleave with it. The step itself updates the timestamp.
		current := loop.And(loop.ID(l.ID), loop.ArchivedAtIsNil(), loop.UpdatedAtEQ(l.UpdatedAt))
		n, err := tx.Loop.Update().Where(current).SetUpdatedAt(l.UpdatedAt).Save(ctx)
		if err != nil {
			return err
		}
		if err := spendDraft(ctx, tx, c, teamID, draft); err != nil {
			return err
		}
		if n == 0 {
			// MySQL counts changed rows. An unchanged row can still be locked.
			matched, err := tx.Loop.Query().Where(current).Exist(ctx)
			if err != nil {
				return err
			}
			if !matched {
				return changed()
			}
		}
		if err := step(tx); err != nil {
			return err
		}
		return dropDrafts(ctx, tx, l.ID, c.UserID, action)
	}
	if err := s.tx(ctx, run); err != nil {
		return Detail{}, err
	}
	// A step that adds links says who may not read them; any other leaves
	// unreadable to the next GET, since it costs a check per person and link.
	return s.detail(ctx, c, teamID, l.ID, len(in.Refs) > 0)
}

// mine moves the caller's own state from one of from to to: their row, or
// for a loop to everyone the one their first step writes.
func (s *Service) mine(ctx context.Context, tx *ent.Tx, st standing, now time.Time, from []loopparticipant.State, to loopparticipant.State) error {
	if st.part == nil {
		err := tx.LoopParticipant.Create().SetLoopID(st.loop.ID).SetTeamID(st.loop.TeamID).SetUserID(st.m.UserID).
			SetRole(loopparticipant.RoleResponder).SetState(to).SetCreatedAt(now).SetUpdatedAt(now).Exec(ctx)
		if ent.IsConstraintError(err) {
			return changed()
		}
		return err
	}
	n, err := tx.LoopParticipant.Update().Where(loopparticipant.ID(st.part.ID), loopparticipant.RoleEQ(loopparticipant.RoleResponder),
		loopparticipant.StateIn(from...)).SetState(to).SetUpdatedAt(now).Save(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return changed()
	}
	return nil
}

// move sets the loop's state from one of from to to, or only marks it changed
// where to is empty, or is loop_state_changed.
func move(ctx context.Context, tx *ent.Tx, loopID string, now time.Time, from []loop.State, to loop.State) error {
	u := tx.Loop.Update().Where(loop.ID(loopID), loop.ArchivedAtIsNil(), loop.StateIn(from...)).SetUpdatedAt(now)
	if to != "" {
		u.SetState(to)
	}
	n, err := u.Save(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return changed()
	}
	return nil
}

// settle sets a loop to named members after a responder left it: declined
// and closed when every responder declined, pending when the ones left have
// all yet to answer. A loop to everyone is only ever closed by its owner.
func (s *Service) settle(ctx context.Context, tx *ent.Tx, l *ent.Loop, now time.Time) error {
	if l.Audience == loop.AudienceEveryone {
		return move(ctx, tx, l.ID, now, open, "")
	}
	rows, err := tx.LoopParticipant.Query().Where(loopparticipant.LoopID(l.ID), loopparticipant.RoleEQ(loopparticipant.RoleResponder)).All(ctx)
	if err != nil {
		return err
	}
	declined, replied, working := 0, 0, 0
	for _, r := range rows {
		switch r.State {
		case loopparticipant.StateDeclined:
			declined++
		case loopparticipant.StateAwaiting:
			replied++
		case loopparticipant.StateInProgress:
			working++
		}
	}
	u := tx.Loop.Update().Where(loop.ID(l.ID), loop.StateIn(open...)).SetUpdatedAt(now)
	switch {
	case declined == len(rows):
		u.SetState(loop.StateDeclined).SetClosedAt(now)
	case replied > 0:
		u.SetState(loop.StateAwaiting)
	case working > 0:
		u.SetState(loop.StateInProgress)
	default:
		u.SetState(loop.StatePending)
	}
	n, err := u.Save(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return changed()
	}
	return nil
}

// Get is a loop the caller may see, with its participants, its events and
// what it links that a responder may not read.
func (s *Service) Get(ctx context.Context, c Caller, teamID, loopID string) (Detail, error) {
	return s.detail(ctx, c, teamID, loopID, true)
}

// detail is Get; without links, Unreadable is left null, not worked out.
func (s *Service) detail(ctx context.Context, c Caller, teamID, loopID string, links bool) (Detail, error) {
	st, err := s.see(ctx, c, teamID, loopID)
	if err != nil {
		return Detail{}, err
	}
	parts, err := s.DB.LoopParticipant.Query().Where(loopparticipant.LoopID(loopID)).Order(ent.Asc(loopparticipant.FieldCreatedAt)).All(ctx)
	if err != nil {
		return Detail{}, err
	}
	events, err := s.DB.LoopEvent.Query().Where(loopevent.LoopID(loopID)).Order(ent.Asc(loopevent.FieldCreatedAt), ent.Asc(loopevent.FieldID)).All(ctx)
	if err != nil {
		return Detail{}, err
	}
	sums, err := s.summaries(ctx, c, []*ent.Loop{st.loop})
	if err != nil {
		return Detail{}, err
	}
	ids := map[string]bool{}
	for _, p := range parts {
		ids[p.UserID] = true
	}
	for _, e := range events {
		ids[e.UserID] = true
		if e.ToUserID != "" {
			ids[e.ToUserID] = true
		}
	}
	people, err := s.people(ctx, ids)
	if err != nil {
		return Detail{}, err
	}
	out := Detail{Assist: s.Assist != nil, Summary: sums[0], Participants: []Participant{}, Events: []Event{}}
	for _, p := range parts {
		out.Participants = append(out.Participants, Participant{Person: people[p.UserID], Role: string(p.Role), State: string(p.State)})
	}
	refs := []string{}
	for _, e := range events {
		v := Event{ID: e.ID, Type: string(e.Type), By: people[e.UserID], Body: e.Body, Refs: e.Refs,
			Origin:    origin.Origin{Actor: string(e.Actor), Client: string(e.Client), Computer: e.Computer, Session: e.SessionID},
			CreatedAt: e.CreatedAt.UTC().Format(time.RFC3339Nano)}
		if v.Refs == nil {
			v.Refs = []string{}
		}
		if e.ToUserID != "" {
			to := people[e.ToUserID]
			v.To = &to
		}
		out.Events = append(out.Events, v)
		for _, r := range e.Refs {
			if !slices.Contains(refs, r) {
				refs = append(refs, r)
			}
		}
	}
	if links {
		who, err := s.audience(ctx, st.loop, parts)
		if err != nil {
			return Detail{}, err
		}
		un, err := s.unreadable(ctx, st.loop.TeamID, who, refs)
		if err != nil {
			return Detail{}, err
		}
		out.Unreadable = &un
	}
	return out, nil
}

// audience is a loop's people: its participants, or for a loop to everyone
// the team's members now.
func (s *Service) audience(ctx context.Context, l *ent.Loop, parts []*ent.LoopParticipant) ([]string, error) {
	if l.Audience == loop.AudienceEveryone {
		return s.DB.Membership.Query().Where(membership.TeamID(l.TeamID)).Select(membership.FieldUserID).Strings(ctx)
	}
	who := []string{}
	for _, p := range parts {
		who = append(who, p.UserID)
	}
	return who, nil
}

// unreadable is, per link, who of who may not read it.
func (s *Service) unreadable(ctx context.Context, teamID string, who, links []string) ([]Unreadable, error) {
	out := []Unreadable{}
	for _, ref := range links {
		missing := map[string]bool{}
		for _, u := range who {
			ok, err := s.readable(ctx, u, teamID, ref)
			if err != nil {
				return nil, err
			}
			if !ok {
				missing[u] = true
			}
		}
		if len(missing) == 0 {
			continue
		}
		people, err := s.people(ctx, missing)
		if err != nil {
			return nil, err
		}
		u := Unreadable{Ref: ref, People: []Person{}}
		for _, id := range who {
			if missing[id] {
				u.People = append(u.People, people[id])
			}
		}
		out = append(out, u)
	}
	return out, nil
}

// readable says whether userID may read ref, "document:id" or "artifact:id".
func (s *Service) readable(ctx context.Context, userID, teamID, ref string) (bool, error) {
	kind, id, _ := strings.Cut(ref, ":")
	switch {
	case kind == "document" && s.Knowledge != nil:
		return s.Knowledge.Readable(ctx, userID, teamID, id)
	case kind == "artifact" && s.Artifacts != nil:
		return s.Artifacts.Readable(ctx, userID, teamID, id)
	}
	return false, nil
}

// The lists GET .../loops answers.
const (
	BoxWaiting = "waiting"
	BoxMine    = "mine"
	BoxDone    = "done"
)

// box is the query for one of the caller's lists. The list and its tab total
// use it alike; totals are never limited to the first page or computed from
// another member's visibility.
func (s *Service) box(ctx context.Context, c Caller, teamID, box string) (*ent.LoopQuery, error) {
	mineIDs := func(where ...predicate.LoopParticipant) ([]string, error) {
		return s.DB.LoopParticipant.Query().Where(append(where, loopparticipant.UserID(c.UserID), loopparticipant.TeamID(teamID))...).
			Select(loopparticipant.FieldLoopID).Strings(ctx)
	}
	q := s.DB.Loop.Query().Where(loop.TeamID(teamID))
	if box == "archived" {
		return q.Where(loop.OwnerID(c.UserID), loop.ArchivedAtNotNil()), nil
	}
	q = q.Where(loop.ArchivedAtIsNil())
	switch box {
	case BoxWaiting, "":
		asked, err := mineIDs(loopparticipant.RoleEQ(loopparticipant.RoleResponder),
			loopparticipant.StateIn(loopparticipant.StatePending, loopparticipant.StateInProgress))
		if err != nil {
			return nil, err
		}
		// A loop to everyone waits for each member until they reply or
		// decline: those they answered are the ones left out.
		answered, err := mineIDs(loopparticipant.StateIn(loopparticipant.StateAwaiting, loopparticipant.StateDeclined))
		if err != nil {
			return nil, err
		}
		q = q.Where(loop.StateIn(open...), loop.Or(
			loop.IDIn(asked...),
			loop.And(loop.AudienceEQ(loop.AudienceEveryone), loop.OwnerIDNEQ(c.UserID), loop.IDNotIn(answered...)),
			loop.And(loop.OwnerID(c.UserID), loop.StateEQ(loop.StateAwaiting)),
		))
	case "involved":
		ids, err := mineIDs()
		if err != nil {
			return nil, err
		}
		q = q.Where(loop.Or(loop.IDIn(ids...), loop.AudienceEQ(loop.AudienceEveryone)))
	case BoxMine:
		q = q.Where(loop.OwnerID(c.UserID), loop.StateIn(open...))
	case BoxDone:
		ids, err := mineIDs()
		if err != nil {
			return nil, err
		}
		q = q.Where(loop.StateIn(loop.StateDone, loop.StateDeclined), loop.IDIn(ids...))
	default:
		return nil, invalid("waiting, mine, done, involved or archived", "box")
	}
	return q, nil
}

// Waiting is how many things wait on the caller in teamID as their nav's dot
// counts them (docs/tech/architecture.md, "Attention"): the Waiting list
// without the loops they put off for now. A draft is not a second request.
func (s *Service) Waiting(ctx context.Context, c Caller, teamID string) (int, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return 0, err
	}
	q, err := s.box(ctx, c, teamID, BoxWaiting)
	if err != nil {
		return 0, err
	}
	snoozed, err := s.DB.LoopParticipant.Query().Where(loopparticipant.UserID(c.UserID), loopparticipant.TeamID(teamID),
		loopparticipant.SnoozedUntilGT(s.now())).Select(loopparticipant.FieldLoopID).Strings(ctx)
	if err != nil {
		return 0, err
	}
	return q.Where(loop.IDNotIn(snoozed...)).Count(ctx)
}

var pageSubject = regexp.MustCompile(`^(artifact|document):[a-zA-Z0-9_-]{1,32}$`)

// List is one of the caller's lists, most recently changed first: what waits
// for them (to answer, or as its owner to close), what they opened that is
// still open, what is closed that they took part in, and what they archived.
// An admin's lists are a member's too (ADR 0106).
func (s *Service) List(ctx context.Context, c Caller, teamID, box, title, subject string, offset int) (List, error) {
	if _, err := s.member(ctx, c, teamID); err != nil {
		return List{}, err
	}
	if subject != "" {
		if !pageSubject.MatchString(subject) {
			return List{}, invalid("An artifact:<id> or document:<id> reference", "subject")
		}
		ok, err := s.readable(ctx, c.UserID, teamID, subject)
		if err != nil {
			return List{}, err
		}
		if !ok {
			return List{}, notFound()
		}
		if box == "" {
			box = "involved"
		}
	}
	query := func(box string) (*ent.LoopQuery, error) { return s.box(ctx, c, teamID, box) }
	q, err := query(box)
	if err != nil {
		return List{}, err
	}
	counts := map[string]int{}
	for _, key := range []string{BoxWaiting, BoxMine, BoxDone} {
		countQuery, err := query(key)
		if err != nil {
			return List{}, err
		}
		n, err := countQuery.Count(ctx)
		if err != nil {
			return List{}, err
		}
		counts[key] = n
	}
	// Drafts are visible items in Waiting, and private to their author.
	drafts, err := s.visibleDrafts(c, teamID).Count(ctx)
	if err != nil {
		return List{}, err
	}
	counts[BoxWaiting] += drafts

	// Only the rows are filtered. The counters remain the member's tab totals.
	if subject != "" {
		kind, id, _ := strings.Cut(subject, ":")
		q = q.Where(loop.SubjectTypeEQ(loop.SubjectType(kind)), loop.SubjectID(id))
	}
	if title = strings.TrimSpace(title); title != "" {
		q = q.Where(loop.TitleContainsFold(title))
	}
	rows, err := q.Offset(offset).Limit(listSize).Order(ent.Desc(loop.FieldUpdatedAt), ent.Desc(loop.FieldID)).All(ctx)
	if err != nil {
		return List{}, err
	}
	sums, err := s.summaries(ctx, c, rows)
	if err != nil {
		return List{}, err
	}
	if box == BoxWaiting || box == "" {
		urgent(sums)
	}
	return List{Counts: counts, Loops: sums, Assist: s.Assist != nil}, nil
}

// urgent orders what waits for a member: what they put off last, and before
// it what is due, soonest first, then the rest as they were, most recently
// changed first.
func urgent(sums []Summary) {
	at := func(v string) time.Time { t, _ := time.Parse(time.RFC3339Nano, v); return t }
	rank := func(v Summary) int {
		switch {
		case v.SnoozedUntil != nil:
			return 2
		case v.DueAt != nil:
			return 0
		}
		return 1
	}
	slices.SortStableFunc(sums, func(a, b Summary) int {
		if r := cmp.Compare(rank(a), rank(b)); r != 0 || rank(a) != 0 {
			return r
		}
		return at(*a.DueAt).Compare(at(*b.DueAt))
	})
}

// summaries are rows as a list shows them, with the caller's own role and
// state and each loop's progress.
func (s *Service) summaries(ctx context.Context, c Caller, rows []*ent.Loop) ([]Summary, error) {
	out := []Summary{}
	if len(rows) == 0 {
		return out, nil
	}
	ids, owners := make([]string, 0, len(rows)), map[string]bool{}
	for _, l := range rows {
		ids = append(ids, l.ID)
		owners[l.OwnerID] = true
	}
	parts, err := s.DB.LoopParticipant.Query().Where(loopparticipant.LoopIDIn(ids...)).All(ctx)
	if err != nil {
		return nil, err
	}
	now := s.now()
	people, err := s.people(ctx, owners)
	if err != nil {
		return nil, err
	}
	// members is, per team with a loop to everyone, who is in it now: the
	// ones such a loop asks, and the only replies it counts.
	members := map[string][]string{}
	for _, l := range rows {
		if _, seen := members[l.TeamID]; l.Audience == loop.AudienceEveryone && !seen {
			ids, err := s.DB.Membership.Query().Where(membership.TeamID(l.TeamID)).Select(membership.FieldUserID).Strings(ctx)
			if err != nil {
				return nil, err
			}
			members[l.TeamID] = ids
		}
	}
	readablePages := map[string]bool{}
	for _, l := range rows {
		v := Summary{Revision: l.UpdatedAt.UTC().Format(time.RFC3339Nano), Archived: l.ArchivedAt != nil, ID: l.ID, Kind: string(l.Kind), Title: l.Title, Audience: string(l.Audience), State: string(l.State),
			Owner: people[l.OwnerID], CreatedAt: l.CreatedAt.UTC().Format(time.RFC3339Nano), UpdatedAt: l.UpdatedAt.UTC().Format(time.RFC3339Nano)}
		if l.SubjectType != loop.SubjectTypeNone {
			v.Subject = &Subject{Type: string(l.SubjectType), ID: l.SubjectID}
		}
		v.ClosedAt, v.DueAt = stamp(l.ClosedAt), stamp(l.DueAt)
		responders := 0
		for _, p := range parts {
			if p.LoopID != l.ID {
				continue
			}
			if p.UserID == c.UserID {
				role, state := string(p.Role), string(p.State)
				v.Role, v.MyState = &role, &state
				if p.SnoozedUntil != nil && p.SnoozedUntil.After(now) {
					v.SnoozedUntil = stamp(p.SnoozedUntil)
				}
			}
			if p.Role == loopparticipant.RoleResponder {
				if l.Audience == loop.AudienceEveryone && !slices.Contains(members[l.TeamID], p.UserID) {
					continue
				}
				responders++
				if p.State == loopparticipant.StateAwaiting {
					v.Progress.Replied++
				}
			}
		}
		// Governance access to a loop alone does not grant its quoted text.
		if l.SubjectLocation != nil && (v.Role != nil || l.Audience == loop.AudienceEveryone) {
			ref := string(l.SubjectType) + ":" + l.SubjectID
			ok, checked := readablePages[ref]
			if !checked {
				ok, err = s.readable(ctx, c.UserID, l.TeamID, ref)
				if err != nil {
					return nil, err
				}
				readablePages[ref] = ok
			}
			if ok {
				v.Subject.PageLocation = l.SubjectLocation
			}
		}
		v.Progress.Total = responders
		if l.Audience == loop.AudienceEveryone {
			v.Progress.Total = len(members[l.TeamID])
			if slices.Contains(members[l.TeamID], l.OwnerID) {
				v.Progress.Total--
			}
		}
		out = append(out, v)
	}
	return out, nil
}

// stamp is a time as the API writes it, or null.
func stamp(t *time.Time) *string {
	if t == nil {
		return nil
	}
	v := t.UTC().Format(time.RFC3339Nano)
	return &v
}

func (s *Service) people(ctx context.Context, ids map[string]bool) (map[string]Person, error) {
	list := make([]string, 0, len(ids))
	out := map[string]Person{}
	for id := range ids {
		list = append(list, id)
		out[id] = Person{ID: id}
	}
	users, err := s.DB.User.Query().Where(user.IDIn(list...)).All(ctx)
	if err != nil {
		return nil, err
	}
	for _, u := range users {
		p := Person{ID: u.ID, Name: u.Name, Image: u.Image}
		if u.Handle != nil {
			p.Handle = *u.Handle
		}
		out[u.ID] = p
	}
	return out, nil
}
