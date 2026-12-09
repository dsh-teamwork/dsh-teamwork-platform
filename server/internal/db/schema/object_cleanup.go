package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
)

// ObjectCleanup survives a crash between deleting metadata and releasing its objects.
type ObjectCleanup struct{ ent.Schema }

func (ObjectCleanup) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (ObjectCleanup) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("kind").MaxLen(32).Immutable(),
		field.Strings("digests").Immutable(),
	}
}
