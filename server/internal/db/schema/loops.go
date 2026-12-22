package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// loopStates are a loop's states and a responder's own
// (docs/tech/loops.md, "Terms").
var loopStates = []string{"pending", "in_progress", "awaiting", "done", "declined"}

// PageLocation is a version and optional selection. Unlike a loop's text,
// this reference is readable only while the reader can open the page.
type PageLocation struct {
	Version int    `json:"version"`
	Anchor  string `json:"anchor,omitempty"`
	Quote   string `json:"quote,omitempty"`
}

// Loop is one request that needs an answer: an owner, its responders and its
// events (ADR 0093). A loop to everyone asks every member of the team, those
// who join later too, so its responders are rows only once they act.
type Loop struct{ ent.Schema }

func (Loop) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (Loop) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("owner_id").MaxLen(32).Immutable(),
		field.Enum("kind").Values("ask", "do", "review", "handoff").Immutable(),
		field.String("title").MaxLen(runes(120)).Immutable(),
		field.Enum("audience").Values("members", "everyone").Immutable(),
		field.Enum("state").Values(loopStates...).Default("pending"),
		// subject_type and subject_id are what it was opened beside, or empty.
		field.Enum("subject_type").Values("none", "document", "artifact").Default("none").Immutable(),
		field.String("subject_id").MaxLen(32).Default("").Immutable(),
		field.JSON("subject_location", &PageLocation{}).Optional().Immutable(),
		field.Time("closed_at").SchemaType(mysqlTime).Optional().Nillable(),
		field.Time("archived_at").SchemaType(mysqlTime).Optional().Nillable(),
		// due_at is when its owner needs it by, if they said.
		field.Time("due_at").SchemaType(mysqlTime).Optional().Nillable(),
		// brief and digest are written by the platform's model (internal/assist),
		// null while it is off or has not answered: one line saying what is
		// asked, and for its owner what the replies came to so far.
		field.String("brief").MaxLen(runes(200)).Optional().Nillable(),
		field.Text("digest").Optional().Nillable(),
	}
	return append(fields, origin("", true)...)
}
func (Loop) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "state", "updated_at"), index.Fields("owner_id", "state")}
}

// LoopParticipant is one member of a loop and their role; a responder's
// state is their own, which a loop to everyone counts.
type LoopParticipant struct{ ent.Schema }

func (LoopParticipant) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (LoopParticipant) Fields() []ent.Field {
	return []ent.Field{
		field.String("loop_id").MaxLen(32).Immutable(),
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("user_id").MaxLen(32).Immutable(),
		field.Enum("role").Values("owner", "responder", "watcher"),
		field.Enum("state").Values(loopStates...).Default("pending"),
		// snoozed_until keeps the loop out of this member's way until then.
		field.Time("snoozed_until").SchemaType(mysqlTime).Optional().Nillable(),
	}
}
func (LoopParticipant) Indexes() []ent.Index {
	return []ent.Index{index.Fields("loop_id", "user_id").Unique(), index.Fields("user_id", "state")}
}

// LoopEvent is one step of a loop, sent by a person and never changed: its
// history and its audit.
type LoopEvent struct{ ent.Schema }

func (LoopEvent) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (LoopEvent) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("loop_id").MaxLen(32).Immutable(),
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("user_id").MaxLen(32).Immutable(),
		field.Enum("type").Values("opened", "claimed", "replied", "followed_up", "forwarded", "declined", "completed").Immutable(),
		field.Text("body").Immutable(),
		// to_user_id is whom a forward went to.
		field.String("to_user_id").MaxLen(32).Default("").Immutable(),
		// refs are the documents and artifacts the body links, "document:id"
		// or "artifact:id".
		field.Strings("refs").Optional().Immutable(),
	}
	return append(fields, origin("", true)...)
}
func (LoopEvent) Indexes() []ent.Index {
	return []ent.Index{index.Fields("loop_id", "created_at"), index.Fields("team_id")}
}

// LoopDraft is a loop or a reply a member has yet to send, seen only by them:
// what their agent drafts, or what they started themselves (ADR 0094). It is
// sent as its member, keeping where it was drafted as the event's origin.
type LoopDraft struct{ ent.Schema }

func (LoopDraft) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (LoopDraft) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("user_id").MaxLen(32).Immutable(),
		// loop_id is the loop a reply answers, empty for a loop to open.
		field.String("loop_id").MaxLen(32).Default("").Immutable(),
		field.Enum("kind").Values("ask", "do", "review", "handoff").Default("ask"),
		field.String("title").MaxLen(runes(120)).Default(""),
		field.Text("body"),
		field.Strings("to").Optional(),
		field.Bool("everyone").Default(false),
		field.Enum("subject_type").Values("none", "document", "artifact").Default("none"),
		field.String("subject_id").MaxLen(32).Default(""),
		field.JSON("subject_location", &PageLocation{}).Optional(),
		field.Strings("refs").Optional(),
		field.Time("due_at").SchemaType(mysqlTime).Optional().Nillable(),
	}
	return append(fields, origin("", true)...)
}
func (LoopDraft) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "team_id")}
}
