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

// PluginGrant is one sign-in of a DSH plugin, the phone app, the Teamwork CLI
// or an MCP client: its Bearer token names the row, and opens only while the
// row exists and was used within auth.GrantIdle (ADR 0060). Deleting the row
// revokes the token. What an agent's grant (the CLI's or an MCP client's) may
// reach is the row's too (ADR 0108): its access and the teams it names.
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
		// Access is what an agent's grant may do (ADR 0108): read, or read
		// and write. The plugin's and the app's are always write.
		field.Enum("access").Values("read", "write").Default("write"),
		// TeamScope is all of the account's teams, those it joins later
		// included, or listed: only the grant_teams rows, so a grant whose
		// listed teams were all deleted reaches none rather than every one.
		field.Enum("team_scope").Values("all", "listed").Default("all"),
		// OAuthClient is the MCP client that holds it (client "mcp"): a
		// registered client's id or a client metadata document's URL.
		field.String("oauth_client").Optional().Nillable().MaxLen(255),
		// RefreshHash is the SHA-256 of an MCP client's current refresh
		// token, replaced on every refresh. Null until the authorization
		// code is redeemed, so a code opens once.
		field.String("refresh_hash").Optional().Nillable().MaxLen(64).Unique(),
	}
}
func (PluginGrant) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("user", User.Type).Ref("plugin_grants").Field("user_id").Unique().Required(),
		edge.To("teams", GrantTeam.Type).Annotations(cascade),
	}
}
func (PluginGrant) Indexes() []ent.Index {
	return []ent.Index{index.Fields("user_id")}
}

// GrantTeam is one team a grant whose team_scope is listed reaches (ADR
// 0108). It goes with the grant, and with the team.
type GrantTeam struct{ ent.Schema }

func (GrantTeam) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }

func (GrantTeam) Fields() []ent.Field {
	return []ent.Field{
		field.String("grant_id").MaxLen(32).Immutable(),
		field.String("team_id").MaxLen(32).Immutable(),
	}
}
func (GrantTeam) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("grant", PluginGrant.Type).Ref("teams").Field("grant_id").Unique().Required().Immutable(),
		edge.From("team", Team.Type).Ref("grant_teams").Field("team_id").Unique().Required().Immutable(),
	}
}
func (GrantTeam) Indexes() []ent.Index {
	return []ent.Index{index.Fields("grant_id", "team_id").Unique(), index.Fields("team_id")}
}

// OAuthClient is an MCP client registered by dynamic client registration
// (RFC 7591, ADR 0108): a public client, its name as it gave it and the
// addresses a code may be sent back to. A client that identifies itself by a
// metadata document's URL is never stored.
type OAuthClient struct{ ent.Schema }

func (OAuthClient) Mixin() []ent.Mixin { return []ent.Mixin{Base{}} }
func (OAuthClient) Fields() []ent.Field {
	return []ent.Field{
		field.String("name").MaxLen(runes(100)),
		field.JSON("redirect_uris", []string{}),
	}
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
