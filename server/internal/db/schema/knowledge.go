package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// KnowledgeSpace is a top-level folder of a team's knowledge, the one thing
// that carries access (docs/tech/knowledge.md, "Terms").
type KnowledgeSpace struct{ ent.Schema }

func (KnowledgeSpace) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeSpace) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("name").MaxLen(runes(80)),
		// reading is who reads it: every member of the team, or the members
		// knowledge_space_members names.
		field.Enum("reading").Values("team", "members").Default("team"),
		field.String("created_by").MaxLen(32).Immutable(),
		// templates_folder_id is the folder of the space whose documents a
		// new document may start from, or empty for none.
		field.String("templates_folder_id").MaxLen(32).Default(""),
		// owner_id is the member who answers for the space and is told of
		// each change an editor's agent writes straight in: its creator
		// until an editor names another (ADR 0081).
		field.String("owner_id").MaxLen(32).Default(""),
		// edits is how an editor's agent's change lands: as a version at
		// once ("direct"), or as a proposal an editor accepts ("review").
		// A reader's change, or their agent's, is a proposal either way.
		field.Enum("edits").Values("direct", "review").Default("direct"),
	}
}
func (KnowledgeSpace) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "name").Unique()}
}

// KnowledgeSpaceMember is one member a space names: an editor always, a
// reader only while the space's reading is "members".
type KnowledgeSpaceMember struct{ ent.Schema }

func (KnowledgeSpaceMember) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeSpaceMember) Fields() []ent.Field {
	return []ent.Field{
		field.String("space_id").MaxLen(32).Immutable(),
		field.String("user_id").MaxLen(32).Immutable(),
		field.Enum("role").Values("reader", "editor"),
	}
}
func (KnowledgeSpaceMember) Indexes() []ent.Index {
	return []ent.Index{index.Fields("space_id", "user_id").Unique(), index.Fields("user_id")}
}

// KnowledgeFolder is a folder inside a space, for order only.
type KnowledgeFolder struct{ ent.Schema }

func (KnowledgeFolder) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeFolder) Fields() []ent.Field {
	return []ent.Field{
		field.String("space_id").MaxLen(32).Immutable(),
		// parent_id is empty at the space's root.
		field.String("parent_id").MaxLen(32).Default(""),
		field.String("name").MaxLen(runes(80)),
	}
}
func (KnowledgeFolder) Indexes() []ent.Index {
	return []ent.Index{index.Fields("space_id", "parent_id", "name").Unique()}
}

// KnowledgeDocument is one Markdown document of a space.
type KnowledgeDocument struct{ ent.Schema }

func (KnowledgeDocument) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeDocument) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("space_id").MaxLen(32),
		// folder_id is empty at the space's root.
		field.String("folder_id").MaxLen(32).Default(""),
		field.String("title").MaxLen(runes(120)),
		// icon is the current version's front matter `icon` (a Teamwork icon,
		// `tw:{id}`, or an emoji), kept here so the tree shows it without
		// reading every text; empty for none.
		field.String("icon").MaxLen(runes(32)).Default(""),
		// current_version moves by a conditional update, never a lock.
		field.Int("current_version"),
		field.Time("updated_at").SchemaType(mysqlTime).Default(now),
		// deleted_at is when it was archived, and nil while it is live; it is
		// kept with its versions, proposals, comments and attachments until
		// restored or deleted for good (ADR 0102). deleted_by is who archived
		// it; deleted_id is its own id once archived and empty while live, so
		// its title is free for a new document meanwhile.
		field.Time("deleted_at").SchemaType(mysqlTime).Optional().Nillable(),
		field.String("deleted_by").MaxLen(32).Default(""),
		field.String("deleted_id").MaxLen(32).Default(""),
	}
}
func (KnowledgeDocument) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("space_id", "folder_id", "title", "deleted_id").Unique(),
		index.Fields("team_id", "updated_at"),
		index.Fields("deleted_at"),
	}
}

// KnowledgeMention records one uninterrupted mention in the current version.
// Its creation time stays put through edits and moves only on a new mention.
type KnowledgeMention struct{ ent.Schema }

func (KnowledgeMention) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeMention) Fields() []ent.Field {
	return []ent.Field{
		field.String("document_id").MaxLen(32).Immutable(),
		field.String("user_id").MaxLen(32).Immutable(),
		field.Bool("seen").Default(false),
	}
}
func (KnowledgeMention) Edges() []ent.Edge {
	return []ent.Edge{
		edge.To("document", KnowledgeDocument.Type).Field("document_id").Unique().Required().Immutable().Annotations(cascade),
		edge.To("user", User.Type).Field("user_id").Unique().Required().Immutable().Annotations(cascade),
	}
}
func (KnowledgeMention) Indexes() []ent.Index {
	return []ent.Index{index.Fields("document_id", "user_id").Unique(), index.Fields("user_id", "created_at")}
}

// KnowledgeVersion is one immutable text of a document.
type KnowledgeVersion struct{ ent.Schema }

func (KnowledgeVersion) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeVersion) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("document_id").MaxLen(32).Immutable(),
		field.Int("number").Immutable(),
		field.String("author_id").MaxLen(32).Immutable(),
		field.String("note").MaxLen(runes(200)).Default("").Immutable(),
		field.Text("text").Immutable(),
	}
	// Where its text came from: an accepted proposal's is its author's.
	return append(fields, origin("", true)...)
}
func (KnowledgeVersion) Indexes() []ent.Index {
	return []ent.Index{index.Fields("document_id", "number").Unique()}
}

// KnowledgeProposal is a change to a document not yet in it: a reader's save,
// or any agent's (docs/tech/knowledge.md, "Rules"); or a document not yet
// made (ADR 0092).
type KnowledgeProposal struct{ ent.Schema }

func (KnowledgeProposal) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeProposal) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		// document_id is empty on a new document's proposal until its
		// acceptance makes the document.
		field.String("document_id").MaxLen(32),
		// space_id, folder_id and title are where a new document's proposal
		// would make it, and its title; empty on a change to a document.
		field.String("space_id").MaxLen(32).Default("").Immutable(),
		field.String("folder_id").MaxLen(32).Default("").Immutable(),
		field.String("title").MaxLen(runes(120)).Default("").Immutable(),
		// base_version is 0 on a new document's proposal.
		field.Int("base_version").Immutable(),
		field.String("author_id").MaxLen(32).Immutable(),
		field.String("note").MaxLen(runes(200)).Default("").Immutable(),
		field.Text("text").Immutable(),
		// state moves once, from pending, by a conditional update.
		field.Enum("state").Values("pending", "accepted", "declined", "withdrawn").Default("pending"),
		field.String("decided_by").MaxLen(32).Default(""),
		field.Time("decided_at").SchemaType(mysqlTime).Optional().Nillable(),
		field.String("reason").MaxLen(runes(500)).Default(""),
		// version is the number an acceptance made.
		field.Int("version").Default(0),
	}
	// Where it was proposed from, and where it was decided from.
	return append(append(fields, origin("", true)...), origin("decided_", false)...)
}
func (KnowledgeProposal) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "state", "created_at"), index.Fields("document_id", "state")}
}

// KnowledgeAttachment is a file a document names by its name, `![[name]]` or
// `[[name]]` (docs/tech/knowledge.md, "Format"). A name, once uploaded, keeps
// its bytes for the document's life, so every version that names it shows
// the same file; the bytes are an object of the team, by digest.
type KnowledgeAttachment struct{ ent.Schema }

func (KnowledgeAttachment) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeAttachment) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("document_id").MaxLen(32).Immutable(),
		field.String("name").MaxLen(runes(120)).Immutable(),
		field.String("content_type").MaxLen(100).Immutable(),
		field.Int64("size").Immutable(),
		field.String("digest").MaxLen(32).Immutable(),
		field.String("created_by").MaxLen(32).Immutable(),
	}
	return append(fields, origin("", true)...)
}
func (KnowledgeAttachment) Indexes() []ent.Index {
	return []ent.Index{index.Fields("document_id", "name").Unique(), index.Fields("team_id", "digest")}
}

// KnowledgeComment is a comment on a document, kept beside its versions
// rather than in its text (docs/tech/knowledge.md, "Format"): a thread opens
// on the words it quotes in the version it was written on, and its replies
// name it as their parent.
type KnowledgeComment struct{ ent.Schema }

func (KnowledgeComment) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (KnowledgeComment) Fields() []ent.Field {
	fields := []ent.Field{
		field.String("team_id").MaxLen(32).Immutable(),
		field.String("document_id").MaxLen(32).Immutable(),
		// parent_id is empty for a thread's first comment.
		field.String("parent_id").MaxLen(32).Default("").Immutable(),
		field.String("author_id").MaxLen(32).Immutable(),
		// version, quote and anchor place a thread: the version it was
		// written on, the words it is about, and the heading above them.
		field.Int("version").Immutable(),
		field.String("quote").MaxLen(runes(500)).Default("").Immutable(),
		field.String("anchor").MaxLen(runes(200)).Default("").Immutable(),
		field.Text("body").Immutable(),
		field.String("resolved_by").MaxLen(32).Default(""),
		field.Time("resolved_at").SchemaType(mysqlTime).Optional().Nillable(),
	}
	return append(fields, origin("", true)...)
}
func (KnowledgeComment) Indexes() []ent.Index {
	return []ent.Index{index.Fields("document_id", "created_at"), index.Fields("author_id")}
}
