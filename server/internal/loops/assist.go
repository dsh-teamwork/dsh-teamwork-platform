package loops

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loop"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopevent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopparticipant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// What the platform's model writes for loops (ADR 0094): a brief when one
// opens, a digest for its owner as replies come in, and the fields of a loop
// read from one sentence. Each is charged to the member whose step asked for
// it, AssistsPerDay a day, and never to their team.

const (
	maxBrief    = 200
	maxDigest   = 1000
	maxSentence = 2000
	// modelInput bounds how much of a loop the model is shown.
	modelInput = 12000
)

func assistOff() error  { return wire.E(http.StatusServiceUnavailable, "assist_off") }
func assistBusy() error { return wire.E(http.StatusTooManyRequests, "assist_rate_limited") }

// later runs job once the step that asked for it has answered, when the model
// is on and userID has calls left today. What fails is logged, and the field
// it would have written stays as it was.
func (s *Service) later(userID string, job func(context.Context) error) {
	if s.Assist == nil {
		return
	}
	s.jobs.Add(1)
	go func() {
		defer s.jobs.Done()
		ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
		defer cancel()
		ok, err := s.spend(ctx, s.DB, "assist:"+userID, AssistsPerDay, 24*time.Hour)
		if err == nil && ok {
			err = job(ctx)
		}
		if err != nil {
			slog.Warn("loops: the platform model", "err", err)
		}
	}()
}

// clip is v on one line, at most n characters.
func clip(v string, n int, oneLine bool) string {
	v = strings.TrimSpace(v)
	if oneLine {
		v = strings.Join(strings.Fields(v), " ")
	}
	if utf8.RuneCountInString(v) > n {
		v = string([]rune(v)[:n-1]) + "…"
	}
	return v
}

// name is how the model is told who someone is.
func name(p Person) string {
	switch {
	case p.Name != nil && *p.Name != "" && p.Handle != "":
		return *p.Name + " (@" + p.Handle + ")"
	case p.Name != nil && *p.Name != "":
		return *p.Name
	case p.Handle != "":
		return "@" + p.Handle
	}
	return "a member"
}

// story is a loop as the model reads it: what was asked, then every step.
func (s *Service) story(ctx context.Context, l *ent.Loop) (string, map[string]Person, error) {
	events, err := s.DB.LoopEvent.Query().Where(loopevent.LoopID(l.ID)).Order(ent.Asc(loopevent.FieldCreatedAt), ent.Asc(loopevent.FieldID)).All(ctx)
	if err != nil {
		return "", nil, err
	}
	ids := map[string]bool{l.OwnerID: true}
	for _, e := range events {
		ids[e.UserID] = true
	}
	people, err := s.people(ctx, ids)
	if err != nil {
		return "", nil, err
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Kind: %s\nTitle: %s\nFrom: %s\n", l.Kind, l.Title, name(people[l.OwnerID]))
	if l.DueAt != nil {
		fmt.Fprintf(&b, "Due: %s\n", l.DueAt.UTC().Format(time.RFC3339))
	}
	for _, e := range events {
		if e.Type == loopevent.TypeClaimed {
			continue
		}
		fmt.Fprintf(&b, "\n[%s by %s]\n%s\n", e.Type, name(people[e.UserID]), e.Body)
	}
	return clip(b.String(), modelInput, false), people, nil
}

// keep writes what the model wrote onto a loop without marking it changed,
// so it neither reorders anyone's list nor reads as a step. A step taken
// in between moves updated_at, and keep reads it again.
func (s *Service) keep(ctx context.Context, id string, set func(*ent.LoopUpdate)) error {
	for range 5 {
		l, err := s.DB.Loop.Get(ctx, id)
		if err != nil {
			return err
		}
		u := s.DB.Loop.Update().Where(loop.ID(id), loop.UpdatedAt(l.UpdatedAt)).SetUpdatedAt(l.UpdatedAt)
		set(u)
		if n, err := u.Save(ctx); err != nil || n > 0 {
			return err
		}
	}
	return fmt.Errorf("loop %s kept changing; the model's text was not written", id)
}

// answered is how many replies and declines a loop has: a digest written for
// fewer is older than one a later step asked for, and is dropped.
func (s *Service) answered(ctx context.Context, id string) (int, error) {
	return s.DB.LoopEvent.Query().Where(loopevent.LoopID(id), loopevent.TypeIn(loopevent.TypeReplied, loopevent.TypeDeclined)).Count(ctx)
}

// writeBrief writes a loop's brief: one line for whoever is asked.
func (s *Service) writeBrief(ctx context.Context, id string) error {
	l, err := s.DB.Loop.Get(ctx, id)
	if err != nil {
		return err
	}
	text, _, err := s.story(ctx, l)
	if err != nil {
		return err
	}
	brief, err := s.Assist.Complete(ctx, `You write the one-line brief a team member sees in their inbox for a request a colleague sent them.
Say what they are asked to do and anything they must know first (a deadline, a document to read), in at most 60 words.
Write in the language the request is written in. Plain text on one line: no quotes, no greeting, no markdown.`, text, false)
	if err != nil || strings.TrimSpace(brief) == "" {
		return err
	}
	brief = clip(brief, maxBrief, true)
	return s.keep(ctx, id, func(u *ent.LoopUpdate) { u.SetBrief(brief) })
}

// writeDigest writes a loop's digest for its owner: what the replies came to,
// where they differ, and who has yet to answer.
func (s *Service) writeDigest(ctx context.Context, id string) error {
	l, err := s.DB.Loop.Get(ctx, id)
	if err != nil {
		return err
	}
	seen, err := s.answered(ctx, id)
	if err != nil {
		return err
	}
	text, _, err := s.story(ctx, l)
	if err != nil {
		return err
	}
	if l.Audience == loop.AudienceMembers {
		waiting, err := s.DB.LoopParticipant.Query().Where(loopparticipant.LoopID(id), loopparticipant.RoleEQ(loopparticipant.RoleResponder),
			loopparticipant.StateIn(loopparticipant.StatePending, loopparticipant.StateInProgress)).Select(loopparticipant.FieldUserID).Strings(ctx)
		if err != nil {
			return err
		}
		ids := map[string]bool{}
		for _, u := range waiting {
			ids[u] = true
		}
		people, err := s.people(ctx, ids)
		if err != nil {
			return err
		}
		names := []string{}
		for _, u := range waiting {
			names = append(names, name(people[u]))
		}
		if len(names) > 0 {
			text += "\nYet to answer: " + strings.Join(names, ", ") + "\n"
		}
	}
	digest, err := s.Assist.Complete(ctx, `You summarise the replies to a request for the colleague who sent it, so they can close it.
In at most three short lines: the answer the replies give (with who said what where it matters), where they disagree, and who has yet to answer.
Write in the language the request is written in. Plain text: no headings, no markdown, no greeting.`, text, false)
	if err != nil || strings.TrimSpace(digest) == "" {
		return err
	}
	digest = clip(digest, maxDigest, false)
	// Two replies close together start two calls, which may answer out of
	// order: the one that read fewer answers leaves the field to the other.
	if now, err := s.answered(ctx, id); err != nil || now != seen {
		return err
	}
	return s.keep(ctx, id, func(u *ent.LoopUpdate) { u.SetDigest(digest) })
}

// Sentence is a loop described in one sentence, and where its reader is, so
// "by Friday" means their Friday.
type Sentence struct {
	Text     string `json:"text"`
	TimeZone string `json:"timeZone"`
}

// Reading is the loop a sentence describes, for its author to check before
// it is drafted or sent: To is member ids, and every field may be empty.
type Reading struct {
	Kind     string   `json:"kind"`
	Title    string   `json:"title"`
	Body     string   `json:"body"`
	To       []string `json:"to"`
	Everyone bool     `json:"everyone"`
	DueAt    *string  `json:"dueAt"`
}

// Read reads one sentence into a loop's fields with the platform's model.
// It sends nothing: what it answers is filled into a form to check.
func (s *Service) Read(ctx context.Context, c Caller, teamID string, in Sentence) (Reading, error) {
	if s.Assist == nil {
		return Reading{}, assistOff()
	}
	if _, err := s.member(ctx, c, teamID); err != nil {
		return Reading{}, err
	}
	text := strings.TrimSpace(in.Text)
	if text == "" || utf8.RuneCountInString(text) > maxSentence {
		return Reading{}, invalid("Text of 1 to 2000 characters", "text")
	}
	zone, err := time.LoadLocation(strings.TrimSpace(in.TimeZone))
	if err != nil || in.TimeZone == "" || in.TimeZone == "Local" {
		zone = time.UTC
	}
	if ok, err := s.spend(ctx, s.DB, "assist:"+c.UserID, AssistsPerDay, 24*time.Hour); err != nil || !ok {
		if err != nil {
			return Reading{}, err
		}
		return Reading{}, assistBusy()
	}
	ids, err := s.DB.Membership.Query().Where(membership.TeamID(teamID), membership.UserIDNEQ(c.UserID)).
		Select(membership.FieldUserID).Strings(ctx)
	if err != nil {
		return Reading{}, err
	}
	set := map[string]bool{}
	for _, id := range ids {
		set[id] = true
	}
	people, err := s.people(ctx, set)
	if err != nil {
		return Reading{}, err
	}
	var roster strings.Builder
	byHandle := map[string]string{}
	for _, id := range ids {
		p := people[id]
		if p.Handle == "" {
			continue
		}
		byHandle[strings.ToLower(p.Handle)] = id
		n := ""
		if p.Name != nil {
			n = *p.Name
		}
		fmt.Fprintf(&roster, "- %s: %s\n", p.Handle, n)
	}
	now := s.now().In(zone)
	answer, err := s.Assist.Complete(ctx, `You turn one sentence a team member wrote into a request to colleagues. Answer a JSON object:
{"kind": "ask" (a question to answer) | "do" (a task) | "review" (something to check) | "handoff" (work to take over),
 "title": a short title on one line, at most 60 characters, in the sentence's language,
 "body": the request as the colleagues should read it, in the sentence's language, keeping every detail it gives,
 "to": the handles of the colleagues it names, only from the list below,
 "everyone": true only when it asks the whole team,
 "due": the local time it is needed by as "YYYY-MM-DDTHH:MM", or null when it names none (a day alone means 18:00 that day)}`,
		fmt.Sprintf("Now: %s (%s)\nColleagues (handle: name):\n%s\nSentence: %s", now.Format("2006-01-02 15:04 Monday"), zone, roster.String(), text), true)
	if err != nil {
		slog.Warn("loops: the platform model", "err", err)
		return Reading{}, wire.E(http.StatusBadGateway, "assist_failed")
	}
	var got struct {
		Kind     string   `json:"kind"`
		Title    string   `json:"title"`
		Body     string   `json:"body"`
		To       []string `json:"to"`
		Everyone bool     `json:"everyone"`
		Due      *string  `json:"due"`
	}
	// Some models fence the object in a code block even when asked for JSON.
	first, last := strings.Index(answer, "{"), strings.LastIndex(answer, "}")
	if first < 0 || last < first {
		return Reading{}, wire.E(http.StatusBadGateway, "assist_failed")
	}
	if err := json.Unmarshal([]byte(answer[first:last+1]), &got); err != nil {
		return Reading{}, wire.E(http.StatusBadGateway, "assist_failed")
	}
	// What the model answered is only a suggestion: each field is held to
	// what a loop allows, and what does not fit is left for the author.
	out := Reading{Kind: "ask", Title: clip(got.Title, MaxTitle, true), Body: clip(got.Body, MaxBody, false), To: []string{}, Everyone: got.Everyone}
	if loop.KindValidator(loop.Kind(got.Kind)) == nil {
		out.Kind = got.Kind
	}
	if out.Body == "" {
		out.Body = text
	}
	for _, h := range got.To {
		if id, ok := byHandle[strings.ToLower(strings.TrimPrefix(strings.TrimSpace(h), "@"))]; ok && !slices.Contains(out.To, id) {
			out.To = append(out.To, id)
		}
	}
	if len(out.To) > 0 {
		out.Everyone = false
	}
	if got.Due != nil {
		if t, err := time.ParseInLocation("2006-01-02T15:04", strings.TrimSpace(*got.Due), zone); err == nil && t.After(s.now()) && t.Before(s.now().Add(MaxDue)) {
			out.DueAt = stamp(&t)
		}
	}
	return out, nil
}
