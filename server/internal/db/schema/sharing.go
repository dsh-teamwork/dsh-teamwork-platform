package schema

import (
	"encoding/json"
	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// ResourceSubmission freezes one proposal at submission; decisions never edit it.
type ResourceSubmission struct{ ent.Schema }

func (ResourceSubmission) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (ResourceSubmission) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32), field.String("author_id").MaxLen(32),
		field.String("config_id").MaxLen(32), field.Int("base_version").Default(0),
		field.JSON("proposal", json.RawMessage{}), field.String("note").MaxLen(runes(2000)).Default(""),
		field.Enum("state").Values("draft", "pending", "published", "rejected", "withdrawn").Default("draft"),
		field.Int("revision").Default(1), field.String("reviewer_id").MaxLen(32).Default(""),
		field.String("reason").MaxLen(runes(2000)).Default(""), field.Time("decided_at").SchemaType(mysqlTime).Optional().Nillable(),
	}
}
func (ResourceSubmission) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "author_id"), index.Fields("team_id", "state")}
}

// ConfigRevision is an immutable publication, retained after live config deletion.
type ConfigRevision struct{ ent.Schema }

func (ConfigRevision) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (ConfigRevision) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(), field.String("config_id").MaxLen(32).Immutable(),
		field.Int("version").Immutable(),
		field.String("builtin").MaxLen(40).Default("").Immutable(), field.Enum("kind").Values("model", "preset", "plugin", "skill", "mcp").Immutable(),
		field.String("name").MaxLen(runes(120)).Immutable(), field.JSON("data", json.RawMessage{}).Immutable(),
		field.String("author_id").MaxLen(32).Default("").Immutable(), field.String("reviewer_id").MaxLen(32).Default("").Immutable(),
		field.String("note").MaxLen(runes(2000)).Default("").Immutable(),
		field.Enum("source").Values("system", "legacy", "direct", "approved").Immutable(),
	}
}
func (ConfigRevision) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "config_id", "version").Unique(), index.Fields("team_id", "created_at")}
}

// PluginPackage describes immutable bytes stored outside the public web root.
type PluginPackage struct{ ent.Schema }

func (PluginPackage) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (PluginPackage) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(), field.String("author_id").MaxLen(32).Immutable(),
		field.String("package").MaxLen(214).Immutable(), field.String("version").MaxLen(100).Immutable(),
		field.String("sha256").MaxLen(64).Immutable(), field.Int64("size").Immutable(),
		field.JSON("files", []string{}).Immutable(), field.Bool("published").Default(false),
	}
}
func (PluginPackage) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "package", "version").Unique(), index.Fields("team_id", "author_id")}
}

// SkillArchive is a skill's folder as its author uploaded it, a gzipped tar
// inspected but never extracted by the server (docs/tech/team-catalogue.md,
// "Validation"). Its bytes live under teams/{team}/skills/{id}; a skill's
// configuration names it, and each version of the skill is a new archive.
type SkillArchive struct{ ent.Schema }

func (SkillArchive) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (SkillArchive) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(), field.String("author_id").MaxLen(32).Immutable(),
		// The SKILL.md front matter's name and description.
		field.String("name").MaxLen(64).Immutable(), field.String("description").MaxLen(runes(1024)).Immutable(),
		field.String("sha256").MaxLen(64).Immutable(), field.Int64("size").Immutable(),
		field.JSON("files", []string{}).Immutable(), field.Bool("published").Default(false),
	}
}
func (SkillArchive) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "author_id")}
}

// AssetInstall is one preset or plugin on one of a member's computers (a
// relay host), put there from that computer's DSH panel or its settings page
// (docs/adr/0098-installs-are-per-computer.md). It follows the item's latest
// version or pins one; nothing else reaches a computer but the team's models
// and the team assistant.
type AssetInstall struct{ ent.Schema }

func (AssetInstall) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (AssetInstall) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("user_id").MaxLen(32).Immutable(),
		field.String("config_id").MaxLen(32).Immutable(),
		field.String("host_id").MaxLen(32).Immutable(),
		field.Enum("mode").Values("latest", "pinned"),
		// The pinned version; 0 while following the latest.
		field.Int("version").Default(0),
	}
}
func (AssetInstall) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "user_id", "config_id", "host_id").Unique(), index.Fields("host_id"), index.Fields("team_id", "config_id")}
}
