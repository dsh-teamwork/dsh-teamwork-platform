package schema

import (
	"encoding/json"

	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// Team is a name; everything else hangs off it.
type Team struct{ ent.Schema }

func (Team) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (Team) Fields() []ent.Field {
	return []ent.Field{
		field.String("name").MaxLen(runes(100)),
		// icon is the team's icon (docs/adr/0086-a-team-has-an-icon.md):
		// `tw:{id}` for a background its admin chose, an uploaded picture's
		// address (team.AvatarPath and its id), or nil for the background
		// picked from the team's id.
		field.String("icon").Optional().Nillable().MaxLen(2048),
		// content_generation fences a reset against a write admitted before it.
		field.Int64("content_generation").NonNegative().Default(0),
	}
}
func (Team) Edges() []ent.Edge {
	return []ent.Edge{
		edge.To("memberships", Membership.Type).Annotations(cascade),
		edge.To("grant_teams", GrantTeam.Type).Annotations(cascade),
		edge.To("configs", TeamConfig.Type).Annotations(cascade),
		edge.To("providers", TeamProvider.Type).Annotations(cascade),
		edge.To("invites", Invite.Type).Annotations(cascade),
		edge.To("gateway_keys", GatewayKey.Type).Annotations(cascade),
		edge.To("join_requests", TeamJoinRequest.Type).Annotations(cascade),
		edge.To("seen_marks", SeenMark.Type).Annotations(cascade),
	}
}

// Membership is one person in one team (ADR 0013): the pair is the key.
type Membership struct{ ent.Schema }

func (Membership) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (Membership) Fields() []ent.Field {
	return []ent.Field{
		field.String("user_id").MaxLen(32),
		field.String("team_id").MaxLen(32),
		field.Enum("role").Values("admin", "member"),
	}
}
func (Membership) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("memberships").Field("user_id").Unique().Required(),
		edge.From("team", Team.Type).Ref("memberships").Field("team_id").Unique().Required(),
	}
}
func (Membership) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "team_id").Unique(), index.Fields("team_id")}
}

// TeamConfig is a model, preset, plugin or skill a team publishes. Data is the
// kind's shape, validated on every write and stored as the JSON it was given.
type TeamConfig struct{ ent.Schema }

func (TeamConfig) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (TeamConfig) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32),
		field.Enum("kind").Values("model", "preset", "plugin", "skill"),
		field.String("name").MaxLen(runes(120)),
		// A model's id in DSH and on the gateway's wire, unique in its team (ADR 0080).
		field.String("model_id").MaxLen(runes(64)).Optional().Nillable(),
		field.String("builtin").MaxLen(40).Optional().Nillable().Immutable(),
		field.JSON("data", json.RawMessage{}),
		field.String("route_owner").MaxLen(40).Default("").Immutable(),
		field.String("route_reference").MaxLen(100).Default("").Immutable(),
		field.Int("version").Default(1),
		field.String("asset_owner_id").MaxLen(32).Default("").Immutable(),
		field.Bool("asset_archived").Default(false),
		field.Bool("asset_owner_withdrawn").Default(false),
		// The version an admin recommends, 0 for none: a label and a place in
		// the catalogue, never an install (docs/adr/0098-installs-are-per-computer.md).
		field.Int("recommended_version").Default(0),
	}
}
func (TeamConfig) Edges() []ent.Edge {
	return []ent.Edge{edge.From("team", Team.Type).Ref("configs").Field("team_id").Unique().Required()}
}
func (TeamConfig) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "kind", "asset_owner_id", "name").Unique(), index.Fields("team_id", "builtin").Unique(), index.Fields("team_id", "model_id").Unique()}
}

// TeamProvider is a team's model provider (ADR 0006): the address its admin
// entered and the key sealed under PROVIDER_KEYS_SECRET, never stored in clear.
type TeamProvider struct{ ent.Schema }

func (TeamProvider) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (TeamProvider) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32),
		field.String("name").MaxLen(runes(100)),
		field.String("base_url").MaxLen(500),
		field.Text("key_cipher"),
	}
}
func (TeamProvider) Edges() []ent.Edge {
	return []ent.Edge{edge.From("team", Team.Type).Ref("providers").Field("team_id").Unique().Required()}
}
func (TeamProvider) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "name").Unique()}
}

// Invite is a single-use invitation, stored as the SHA-256 of its token.
type Invite struct{ ent.Schema }

func (Invite) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (Invite) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32),
		field.String("token_hash").MaxLen(64).Unique(),
		// Empty for pre-migration invitations, issued by an admin.
		field.String("inviter_id").MaxLen(32).Default("").Immutable(),
		field.Time("expires_at").SchemaType(mysqlTime),
		field.Time("used_at").SchemaType(mysqlTime).Optional().Nillable(),
	}
}
func (Invite) Edges() []ent.Edge {
	return []ent.Edge{edge.From("team", Team.Type).Ref("invites").Field("team_id").Unique().Required()}
}
func (Invite) Indexes() []ent.Index { return []ent.Index{index.Fields("team_id")} }

// TeamJoinRequest is not a membership: only approval grants access to a team.
// A person has one latest application per team, which may be submitted again
// after rejection with a fresh invitation.
type TeamJoinRequest struct{ ent.Schema }

func (TeamJoinRequest) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (TeamJoinRequest) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32),
		field.String("user_id").MaxLen(32),
		field.Time("submitted_at").SchemaType(mysqlTime).Default(now),
		field.String("invite_id").MaxLen(32),
		field.String("inviter_id").MaxLen(32),
		field.Enum("status").Values("pending", "approved", "rejected").Default("pending"),
		field.String("decided_by").MaxLen(32).Default(""),
		field.Time("decided_at").SchemaType(mysqlTime).Optional().Nillable(),
	}
}
func (TeamJoinRequest) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("team", Team.Type).Ref("join_requests").Field("team_id").Unique().Required(),
		edge.From("user", User.Type).Ref("join_requests").Field("user_id").Unique().Required(),
	}
}
func (TeamJoinRequest) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id", "user_id").Unique(), index.Fields("team_id", "status"), index.Fields("user_id", "status")}
}

// SeenMark is how far one person has looked at one of a team's areas
// that shows what is new to them (docs/tech/architecture.md, "Attention"):
// what changed after seen_at is new on every client, and
// looking on one clears it on all. It only moves forward.
type SeenMark struct{ ent.Schema }

func (SeenMark) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (SeenMark) Fields() []ent.Field {
	return []ent.Field{
		field.String("user_id").MaxLen(32).Immutable(),
		field.String("team_id").MaxLen(32).Immutable(),
		field.Enum("area").Values("artifactShares", "knowledgeMentions", "knowledgeEdits").Immutable(),
		field.Time("seen_at").SchemaType(mysqlTime),
	}
}
func (SeenMark) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("team", Team.Type).Ref("seen_marks").Field("team_id").Unique().Required().Immutable(),
		edge.From("user", User.Type).Ref("seen_marks").Field("user_id").Unique().Required().Immutable(),
	}
}
func (SeenMark) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id", "team_id", "area").Unique()}
}
