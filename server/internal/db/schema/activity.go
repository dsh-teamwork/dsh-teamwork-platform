package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// TeamActivity is one change to a team's knowledge or artifacts that leaves
// no row of its own: a rename, a move, a deletion and its undoing, a change of
// a space's access or settings, of an artifact's sharing, and a proposal's
// decision (ADR 0090). It records who made it and from where, and is kept 180
// days. space_id is a knowledge change's space, which decides who reads it;
// title is the subject's at the time, and before and after are short values
// where a change has them (a title, a folder, a mode).
type TeamActivity struct{ ent.Schema }

func (TeamActivity) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (TeamActivity) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("user_id").MaxLen(32).Immutable(),
		field.Enum("subject").Values("space", "folder", "document", "artifact", "proposal").Immutable(),
		field.String("subject_id").MaxLen(32).Immutable(),
		field.String("space_id").MaxLen(32).Default("").Immutable(),
		field.String("title").MaxLen(runes(120)).Default("").Immutable(),
		field.Enum("action").Values("renamed", "moved", "deleted", "restored", "purged", "access", "settings", "sharing", "accepted", "declined").Immutable(),
		field.String("before").MaxLen(runes(200)).Default("").Immutable(),
		field.String("after").MaxLen(runes(200)).Default("").Immutable(),
	}
	return append(fields, origin("", true)...)
}
func (TeamActivity) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "created_at"), index.Fields("subject_id", "created_at")}
}
