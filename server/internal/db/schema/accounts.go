package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

// User is one person's profile. An account is not its email (ADR 0014): the
// ways it signs in are its identities, and a door that verifies no email
// (Feishu) leaves Email empty.
type User struct{ ent.Schema }

func (User) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (User) Fields() []ent.Field {
	return []ent.Field{
		field.String("email").Optional().Nillable().Unique(),
		// Kept separately so a provisioned address is never treated as proof of mailbox ownership.
		field.String("verified_email").Optional().Nillable().Sensitive(),
		field.String("name").Optional().Nillable().MaxLen(runes(80)),
		field.String("image").Optional().Nillable().MaxLen(2048),
		field.String("locale").Optional().Nillable().MaxLen(16),
		// Handle is the account's name for mentions, unique across the
		// instance (ADR 0083). Every account has one: db.Open's hook gives
		// a new account one and db.AssignHandles the accounts from before
		// the column, so it is empty only until the server's first start.
		field.String("handle").Optional().Nillable().Unique().MaxLen(runes(32)),
	}
}
func (User) Edges() []ent.Edge {
	return []ent.Edge{
		edge.To("identities", Identity.Type).Annotations(cascade),
		edge.To("password", Password.Type).Unique().Annotations(cascade),
		edge.To("memberships", Membership.Type).Annotations(cascade),
		edge.To("join_requests", TeamJoinRequest.Type).Annotations(cascade),
		edge.To("plugin_grants", PluginGrant.Type).Annotations(cascade),
		edge.To("seen_marks", SeenMark.Type).Annotations(cascade),
	}
}

// GatewayKey is a team's key to its model gateway, for a harness other than
// DSH, issued and revoked by the team's admins (docs/adr/0101-gateway-keys-belong-to-the-team.md).
// The secret is shown once and kept only as an HMAC; deleting the row revokes
// it. A call made with it belongs to no member: its usage row names the key,
// and it counts against the team's budgets and the key's own, never a
// member's. created_by is the admin who made it, a record that outlives them.
type GatewayKey struct{ ent.Schema }

func (GatewayKey) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (GatewayKey) Fields() []ent.Field {
	return []ent.Field{
		field.String("team_id").MaxLen(32),
		field.String("created_by").MaxLen(32),
		field.String("name").MaxLen(runes(64)),
		field.String("secret_hash").MaxLen(64).Unique(),
		field.Time("expires_at").SchemaType(mysqlTime).Optional().Nillable(),
		field.Time("used_at").SchemaType(mysqlTime).Optional().Nillable(),
	}
}
func (GatewayKey) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("team", Team.Type).Ref("gateway_keys").Field("team_id").Unique().Required(),
	}
}
func (GatewayKey) Indexes() []ent.Index {
	return []ent.Index{index.Fields("team_id")}
}

// PluginGrant is one sign-in of a DSH plugin or the phone app: its Bearer
// token names the row, and opens only while the row exists and was used within
// auth.GrantIdle (ADR 0060). Deleting the row revokes the token.
type PluginGrant struct{ ent.Schema }

func (PluginGrant) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (PluginGrant) Fields() []ent.Field {
	return []ent.Field{
		field.String("user_id").MaxLen(32),
		field.String("via").MaxLen(32),
		// Client is what signed in: auth.ClientApp for the phone app,
		// auth.ClientCLI for the Teamwork CLI, empty for the DSH plugin, as in
		// the token's claims (ADRs 0084, 0097).
		field.String("client").MaxLen(16).Default(""),
		// Device is what the client said it runs on when it signed in, the
		// phone app's model or the CLI's computer; null when it said nothing
		// (the plugin).
		field.String("device").Optional().Nillable().MaxLen(runes(64)),
		field.Time("used_at").SchemaType(mysqlTime),
	}
}
func (PluginGrant) Edges() []ent.Edge {
	return []ent.Edge{edge.From("user", User.Type).Ref("plugin_grants").Field("user_id").Unique().Required()}
}
func (PluginGrant) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id")}
}

// Identity is one way into an account: a provider and the subject it proves.
// An emailed code and a password both prove the lower-cased email, as
// provider "email"; Google proves its `sub`, Feishu its `union_id`.
type Identity struct{ ent.Schema }

func (Identity) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (Identity) Fields() []ent.Field {
	return []ent.Field{
		field.String("provider").MaxLen(32),
		field.String("subject"),
		field.String("user_id").MaxLen(32),
	}
}
func (Identity) Edges() []ent.Edge {
	return []ent.Edge{edge.From("user", User.Type).Ref("identities").Field("user_id").Unique().Required()}
}
func (Identity) Indexes() []ent.Index {
	return []ent.Index{index.Fields("provider", "subject").Unique(), index.Fields("user_id")}
}

// Password is a user's scrypt hash, where the instance sends no email
// (ADR 0006). The guesses against an address are counted in RateWindow, so
// an address with no account is limited the same way.
type Password struct{ ent.Schema }

func (Password) Mixin() []ent.Mixin { return []ent.Mixin{Base{}, Updated{}} }
func (Password) Fields() []ent.Field {
	return []ent.Field{
		field.String("user_id").MaxLen(32).Unique(),
		field.String("hash").MaxLen(512),
		field.Bool("must_change").Default(false),
	}
}
func (Password) Edges() []ent.Edge {
	return []ent.Edge{edge.From("user", User.Type).Ref("password").Field("user_id").Unique().Required()}
}

// VerificationCode is one emailed code, stored as an HMAC; its checks are
// spent by a conditional update before the comparison.
type VerificationCode struct{ ent.Schema }

func (VerificationCode) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (VerificationCode) Fields() []ent.Field {
	return []ent.Field{
		field.String("email"),
		field.String("code_hash").MaxLen(64),
		field.Int("attempts").Default(0),
		field.Time("expires_at").SchemaType(mysqlTime),
	}
}
func (VerificationCode) Indexes() []ent.Index {
	return []ent.Index{index.Fields("email", "created_at")}
}

// RateWindow counts events per key in a fixed window: the password guesses
// against one address, the codes sent to it.
type RateWindow struct{ ent.Schema }

func (RateWindow) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (RateWindow) Fields() []ent.Field {
	return []ent.Field{
		field.String("key").Unique(),
		field.Time("window_start").SchemaType(mysqlTime),
		field.Int("count").Default(0),
	}
}
