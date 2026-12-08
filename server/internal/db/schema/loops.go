package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// loopStates are a loop's states and a responder's own
// (docs/tech/loops.md, "Terms").
var loopStates = []string{"pending", "in_progress", "awaiting", "done", "declined"}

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
		field.Time("closed_at").SchemaType(mysqlTime).Optional().Nillable(),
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
