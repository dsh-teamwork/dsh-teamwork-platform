// Package edition is how a closed edition extends the server without the open
// tree knowing it (ADR 0014; docs/tech/go-server.md, phase 5). A closed
// package calls Register from its init, and the closed binary's main imports
// it for that effect; the open binary imports none, so nothing is registered
// and the server is the community edition.
//
// What an extension gets is Host: the database the server opened, the way the
// server verifies who a request or a token is, and the settings it shares.
// What it brings is its own migrations, applied after the open ones, and its
// own routes on the server's mux, which the server's security headers and
// panic recovery wrap like every other route.
package edition

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"sync"
	"time"
)

// Capabilities are installed at mount time. They report team availability,
// never permission to invoke an operation on a particular resource.
type Capabilities struct {
	Premium                                       bool
	CloudDSH, Assistant, ArtifactState, WebSearch func(ctx context.Context, userID, teamID string) (bool, error)
}

var (
	ErrAgentReadOnly = errors.New("read-only agent grant")
	ErrAgentTeam     = errors.New("team outside agent grant")
)

// Identity is who a request or a token is: the account, its email, and the
// door the session came through ("google", "email" or "password").
type Identity struct {
	// SessionID identifies one issuance and can be used to scope a grant.
	SessionID      string    `json:"-"`
	SessionIssued  time.Time `json:"-"`
	SessionExpires time.Time `json:"-"`
	// Grant is the plugin_grants row a plugin's or the app's Bearer names
	// (ADR 0060); empty for a browser session.
	Grant string `json:"-"`
	// Team is the one team a computer token acts in (ADR 0038), set only by
	// AgentBearer; empty for every other identity, which may act in any team
	// its account is in.
	Team string `json:"-"`
	// Client is what holds the credential: "console" (the browser's
	// session), "app" (the phone app's token, which acts for its person),
	// "plugin" (DSH's), "cli" (the Teamwork CLI's, on a route registered
	// with CLIRoute alone) or "computer" (a cloud computer's).
	Client string `json:"-"`
	UserID string
	Email  string
	Via    string
}

// User is an account, as an operator lists it.
type User struct {
	ID        string
	Email     string
	Name      *string
	Locale    *string
	CreatedAt time.Time
}

// Users is the account table as a closed console needs it; the open server
// implements it over its own schema, so a closed package never queries an
// open table.
type Users interface {
	// List is one page of accounts, newest first. q, when not empty, keeps
	// those whose email or name contains it, ignoring case.
	List(ctx context.Context, q string, page, size int) (users []User, total int, err error)
	// Count is how many accounts were created at or after since; the zero
	// time counts them all.
	Count(ctx context.Context, since time.Time) (int, error)
	// Rename sets an account's display name, nil clearing it; found is false
	// when no account has that id.
	Rename(ctx context.Context, id string, name *string) (found bool, err error)
	// InTeam reports whether the account is a member of any team.
	InTeam(ctx context.Context, id string) (bool, error)
}

// Host is what the server lends an extension.
type AdminRoute struct {
	Method      string                                                 `json:"method"`
	Path        string                                                 `json:"path"`
	Access      string                                                 `json:"access"`
	Description string                                                 `json:"description"`
	Query       map[string]any                                         `json:"query,omitempty"`
	Body        map[string]any                                         `json:"body,omitempty"`
	Response    map[string]any                                         `json:"response"`
	GoogleOnly  bool                                                   `json:"-"`
	Handle      func(http.ResponseWriter, *http.Request, string) error `json:"-"`
}

// AdminConsole replaces the community assets while retaining its API and guard.
//
// SetWebConsole is its counterpart for everything else a browser loads: the
// edition's web app build (premium/apps/web), laid out as apps/web's is, which
// composes the open app and adds or replaces pages; the server still decides
// which page answers which path (server/internal/web).
type AdminConsole struct {
	Files      fs.FS
	Base       string
	GoogleOnly bool
}

// AccountSecurityNotice carries a committed event, with a stable mail identifier
// for retries and a title in each supported account language.
type AccountSecurityNotice struct {
	ID         string
	OccurredAt time.Time
	Titles     map[string]string
}

type Host struct {
	// SendAccountSecurityNotice delivers to the account's verified address only.
	// Nil when SMTP is disabled. Ineligible or deleted accounts are skipped.
	SendAccountSecurityNotice func(context.Context, string, AccountSecurityNotice) error
	// AuthenticateMember issues a normal member session after an extension verifies a primary credential.
	// The host rechecks the account and request origin; operator processes refuse this door.
	AuthenticateMember func(http.ResponseWriter, *http.Request, string) error
	// OnSignOut registers cleanup for grants belonging to the closing login.
	OnSignOut       func(func(context.Context, *Identity) error)
	ServiceRole     string
	AddAdminRoutes  func([]AdminRoute)
	SetAdminConsole func(AdminConsole)
	SetWebConsole   func(fs.FS)

	// DB is the server's connection, and Dialect its kind: "sqlite3",
	// "postgres" or "mysql". The extension's own tables are there.
	DB      *sql.DB
	Dialect string
	// AppURL is the site's address, without a trailing slash.
	AppURL string
	// AuthSecret is the server's AUTH_SECRET, for an extension that keys an
	// HMAC with it as sign-in codes are.
	AuthSecret string
	// Mux is the server's router; Handle and HandleFunc add routes to it.
	Mux          *http.ServeMux
	Capabilities *Capabilities
	// Bearer opens a token the plugin or the app holds: its account, or nil
	// for a token that does not open or whose account is gone.
	Bearer func(ctx context.Context, token string) (*Identity, error)
	// AgentBearer opens what an agent's DSH holds: a plugin's token, as Bearer
	// does, or a cloud computer's token (ADR 0038), whose Identity names its
	// one team in Team. The caller re-reads that membership as it would any
	// other. Scoped grants require CLIRoute or ArtifactStateRoute. The latter
	// distinguishes ErrAgentTeam and ErrAgentReadOnly from an expired session.
	AgentBearer func(ctx context.Context, token string) (*Identity, error)
	// AppGrantActive checks a phone notification subscription without extending the grant.
	AppGrantActive func(ctx context.Context, userID, grantID string) (bool, error)
	// CLIRoute adds a route, as Mux.Handle does, that the Teamwork CLI's token
	// may open too (ADR 0110): on it, Bearer and AgentBearer open that token,
	// with Client "cli" (ADR 0097).
	// Mount-only.
	CLIRoute func(pattern string, h http.Handler)
	// ArtifactStateRoute mounts the shared data handlers for scoped CLI and MCP grants.
	ArtifactStateRoute func(pattern string, h http.Handler)
	// Session is the browser's session on r, or nil.
	Session func(r *http.Request) (*Identity, error)
	// MintComputerToken seals a token for the plugin in a cloud computer
	// (ADR 0038): one member of one team, for at most an hour, accepted only by
	// GET /api/configs and the model gateway. host names the computer or
	// session it is for. The member must be in the team.
	MintComputerToken func(ctx context.Context, userID, teamID, host string, ttl time.Duration) (string, time.Time, error)
	// SetPush gives the server a way to deliver notifications to phones
	// (docs/tech/relay.md, "Push notifications"). Mount-only, at most once.
	// Without one, as on a self-hosted server, no phone is offered
	// notifications or sent one: delivery needs the app's own credentials,
	// which only its publisher holds.
	SetPush func(SendPush) error
	// Push is what SetPush gave, nil where nothing did.
	Push func() SendPush
	// ServeSubdomains sends every request whose Host is a subdomain of domain
	// (one label or more before it) to h, ahead of the canonical-host redirect
	// and every route; the security headers still apply. Mount-only. The
	// domain is on another site than APP_URL's, and neither inside nor around
	// another registration, but may share a site with one (c.example.com and
	// d.example.com): the browser then sends a SameSite=Lax cookie on a
	// sibling's requests, so h must refuse any request its own pages did not
	// make (FromOwnPages).
	ServeSubdomains func(domain string, h http.Handler) error
	// Objects keeps an extension's bytes under a team, in the server's own
	// store; nil on a management process, which has none.
	Objects Objects
	// SameOrigin reports whether r, a write, came from this site.
	SameOrigin func(r *http.Request) bool
	Users      Users
	// Activity aggregates accounts and model calls without exposing open tables.
	Activity         func(context.Context, ActivityWindow) (any, error)
	ActivityInsights func(context.Context, ActivityWindow) (ActivityInsights, error)
	// TokenReport and DSHReport expose aggregate-only reads without lending an
	// edition the open usage or relay tables.
	TokenReport func(context.Context, ActivityWindow, TokenReportFilter) (TokenActivityReport, error)
	DSHReport   func(context.Context, ActivityWindow) (DSHActivityReport, error)
	Env         func(string) string
	// CheckAddress holds an address a person gave to the rule the model
	// gateway's providers are held to (ADR 0006): public https, or with
	// ALLOW_PRIVATE_PROVIDERS also private networks and plain http to them.
	// It resolves the host; a refusal's Error() is its code,
	// provider_address_private, provider_address_plain_http or
	// provider_address_unresolved.
	CheckAddress func(ctx context.Context, u *url.URL) error
	// OutboundClient is an HTTP client for such addresses: no proxy from the
	// environment, no redirects, and a dialer that refuses an address the rule
	// does not allow, whatever DNS answered when it was checked.
	OutboundClient func() *http.Client
	// Seal keeps one of this extension's own secrets (a supplier's key) at
	// rest under PROVIDER_KEYS_SECRET, bound to the extension and the name it
	// gives, so a sealed value stored under another name no longer opens.
	// Unseal is its inverse, provider_keys_unavailable under another secret.
	Seal   func(name, secret string) string
	Unseal func(name, sealed string) (string, error)
	// TeamRole re-reads one membership. An outsider gets the public 404 error.
	TeamRole   func(context.Context, string, string, bool) (string, error)
	TeamExists func(context.Context, string) (bool, error)
	// CreateSystemTeam provisions a team owned by an account with no sign-in
	// door. System suppresses ordinary account-acquisition rewards while still
	// letting an edition bind its team models.
	CreateSystemTeam func(context.Context, SystemTeamInput) (SystemTeam, error)
	// JoinMember adds an existing account as an ordinary member, without an
	// invitation, who edits every knowledge space of the team: a trial team's
	// visitor tries reviewing, not only reading. It is idempotent and reports
	// whether a membership was added.
	JoinMember func(context.Context, string, string) (bool, error)
	// IsPlatformAdmin reports whether the account's verified email is on the
	// instance's ADMIN_EMAILS allowlist: an operator, who may stay in the
	// auto-leave team beside their own teams.
	IsPlatformAdmin func(context.Context, string) (bool, error)
	// CanJoinTrial reports whether the account may join the auto-leave team:
	// an operator always, anyone else only while in no other team.
	// JoinMember refuses the rest with demo_formal_member.
	CanJoinTrial func(context.Context, string) (bool, error)
	// TeamSkills is a team's recommended skills at their recommended versions,
	// for one of its members (an outsider is the public 404): what an agent
	// that is no computer's offers. Its archive is read as that member through
	// GET /api/teams/{teamId}/skill-archives/{id}/download, which a computer
	// token of the team opens.
	TeamSkills func(ctx context.Context, userID, teamID string) ([]TeamSkill, error)
	// OpenLoop opens an ask in a team as its owner, a member, to the members
	// in To, from the console. It is the edition's own provisioning rather
	// than the owner's click, so it spends none of the owner's hourly
	// openings; every other rule of an opening holds. It answers the loop id.
	OpenLoop func(context.Context, string, string, LoopInput) (string, error)
	// ResetTeamContent replaces member content with the edition's seed while
	// preserving the team, its members, models, budgets and usage history;
	// every ordinary member edits the seeded spaces, as after JoinMember.
	ResetTeamContent func(context.Context, string, string, TeamSeed) (int64, error)
	// EnsureTeamBudget creates or reconciles a system team's point cap through
	// the public budget service. An unchanged policy adds no revision.
	EnsureTeamBudget func(context.Context, string, string, TeamBudgetPolicy) error
	// RegisterFunding binds protected models to this extension. Called once
	// during Mount, before serving; community code needs no participant.
	RegisterFunding func(ModelFunding) (FundingHost, error)
	// RegisterMeters adds this extension's meters to the public usage and
	// budget engine (ADR 0036). Called once during Mount, before serving.
	RegisterMeters func([]Meter, MeterFunding) (MeterHost, error)
	// Operator-only recovery. Team APIs never receive this capability.
	ResolveFundingUsage func(context.Context, string, string, string, string, string, Tokens) error
	WithTeamTx          func(context.Context, string, func(SQLExecutor) error) error
	// RegisterTeamWriteGuard installs an edition's admission guard for content
	// writes. The generation fence still applies after admission. Mount-only.
	RegisterTeamWriteGuard func(func(context.Context, string) error) error
	// RegisterAttention adds action counts by edition page path during Mount;
	// the open section key `artifacts` is counted as actions on the open
	// artifacts section beside its shares (packages/shared attention-rules.ts).
	RegisterAttention func(string, AttentionCounts) error
	// RegisterAutoLeaveTeam marks an edition's trial team: creating or joining
	// another team removes the person's membership of it in that transaction,
	// and a person in another team may not join it (CanJoinTrial). An operator
	// (IsPlatformAdmin) is exempt from both, and system provisioning is
	// excluded. Mount-only.
	RegisterAutoLeaveTeam func(string) error
	// Artifact reads one artifact for a member (docs/tech/artifacts.md, "What
	// an edition may add"), re-reading their membership and the artifact's
	// sharing as every artifact route does: an outsider or a reader it does
	// not admit gets the public artifact_not_found. An archived artifact is
	// still read, marked Archived. Nil on a process that serves no artifact.
	Artifact func(ctx context.Context, userID, teamID, artifactID string) (ArtifactView, error)
	// ArtifactFile reads one file of one version of an artifact for a member,
	// by Artifact's rule: what a page declares of itself, such as the
	// artifact.json beside its index.html. A version or file the artifact does
	// not hold is artifact_not_found too. Nil where Artifact is.
	ArtifactFile func(ctx context.Context, userID, teamID, artifactID string, version int, path string) ([]byte, error)
	// SubscribeArtifacts runs inside a change to an artifact (ArtifactChange),
	// in the change's transaction, as SubscribeTeams does, under the same
	// rules: own tables only, no network I/O, an error rolls the change back.
	// Mount-only, at most once; nil on a process that serves no artifact.
	SubscribeArtifacts func(ArtifactChangeHandler) error
	// RegisterArtifactWriteGuard installs an edition's say over a member's
	// write to an artifact they may already make (ArtifactWrite): it runs after
	// the open rules admit the write and before anything is stored. It reads
	// its own tables only, does no network I/O, and refuses with a
	// *FundingError for a code and status the caller sees. Mount-only, at
	// most once; nil on a process that serves no artifact.
	RegisterArtifactWriteGuard func(func(context.Context, ArtifactWrite) error) error
	// RegisterArtifactManifestGuard checks the proposed artifact.json (nil if absent)
	// before creating, replacing or restoring a version. Creation has no existing ID.
	// A returned check runs inside the transaction after advancing the version,
	// so it sees every page write made against the preceding version.
	RegisterArtifactManifestGuard func(ArtifactManifestGuard) error
	// CheckArtifactVersion orders a page data write against publication. Call
	// in the writer's transaction, before touching the page's data.
	CheckArtifactVersion func(ctx context.Context, tx SQLExecutor, artifactID string, version int) (bool, error)
	// SetArtifactRuntime gives eligible HTML artifact entries one script, served
	// at /_rt/{digest}.js beside /a/ and loaded before anything the page wrote
	// (ADR 0111). Mount-only, at most once; nil on a process that serves no
	// artifact. Without it a file is served as it was stored.
	SetArtifactRuntime func(js []byte, eligible func(context.Context, string) (bool, error)) error
	// SubscribeTeams runs inside a team creation, a member join, a member
	// leaving or being removed, a team's deletion, an account's, or an admin
	// removing an owned model (TeamChange). Handlers access only their own tables, perform no
	// network I/O, and return errors to roll back the change and theirs.
	// Mount-only.
	SubscribeTeams func(TeamChangeHandler) error
}

// ArtifactView is one artifact as Host.Artifact reads it. Standing is the
// member's: "owner", "admin" (the team's admin, who governs every artifact
// of the team) or "reader". Origin is where the current version came from.
type ArtifactView struct {
	ID, TeamID, OwnerID, Title, Kind, Sharing string
	CurrentVersion                            int
	Archived                                  bool
	Standing                                  string
	Origin                                    Origin
}

// ArtifactChange is a committed change to one artifact. VersionAdded is a new
// current version, Version its number: a publish, a new version or a restore
// of an older one (the first version of a new artifact included).
// SharingChanged is a new sharing, which may have taken readers away: an
// edition re-reads who may still read it through Host.Artifact. Archived and
// Restored move it to the archive and back; Purged deletes it for good, by its
// owner or an admin, or with its owner's account where it was private. A
// team's deletion is TeamDeleted alone (SubscribeTeams). ActorID is the
// account that made the change.
type ArtifactChange struct {
	Kind, TeamID, ArtifactID, ActorID string
	Version                           int
}

const (
	ArtifactVersionAdded   = "version_added"
	ArtifactSharingChanged = "sharing_changed"
	ArtifactArchived       = "archived"
	ArtifactRestored       = "restored"
	ArtifactPurged         = "purged"
)

type ArtifactChangeHandler func(context.Context, SQLExecutor, ArtifactChange) error

type ArtifactManifestGuard func(context.Context, ArtifactWrite, []byte) (func(SQLExecutor) error, error)

// ArtifactWrite is a write a member asks for: a new version of an artifact
// they may read (ArtifactAddVersion), or, as its owner or the team's admin,
// restoring an older version, changing its sharing or its title.
type ArtifactWrite struct {
	Kind, TeamID, ArtifactID, UserID string
}

const (
	ArtifactCreate     = "create"
	ArtifactAddVersion = "add_version"
	ArtifactRestore    = "restore"
	ArtifactShare      = "share"
	ArtifactRename     = "rename"
)

// Origin is a change's provenance (ADR 0090): "person" or "agent", the
// client ("console", "app", "plugin", "computer"), and for an agent the
// computer and the session it ran in.
type Origin struct {
	Actor, Client, Computer, Session string
}

// TeamSkill is one recommended skill as TeamSkills gives it: its SKILL.md
// name and description, the version recommended, and that version's archive,
// its digest and its files.
type TeamSkill struct {
	Name        string
	Description string
	Version     int
	ArchiveID   string
	SHA256      string
	Files       []string
}

// LoopInput is what OpenLoop opens: a title on one line, an opening body and
// the members asked.
type LoopInput struct {
	Title string
	Body  string
	To    []string
}

// TeamChange identifies a real committed transition, never a browser claim.
// Creation includes the creator's initial membership; it emits no separate join.
// MemberLeft is a member leaving, an admin removing them (ActorID the admin),
// or an edition's trial team left on joining another; the membership is gone
// when the handler runs, in the same transaction.
// Deleting an account emits TeamDeleted for each team it was alone in, then
// AccountDeleted with no TeamID; an admin deleting a team emits TeamDeleted
// alone, its members still in it until the transaction commits. A handler
// that returns an error refuses the deletion, and one that hears
// AccountDeleted removes what it keeps for that account. An admin removing an
// owned model (FundingHost.PublishModel) from a team emits ModelRemoved with
// its ConfigID, after the configuration is gone; its owner forgets the route,
// and publishing it again adds it back.
type TeamChange struct {
	Kind, TeamID, UserID, ActorID string
	// System marks provisioning by an edition rather than a person's own team
	// creation or an ordinary invitation join.
	System bool
	// TrialAccessRetained marks a join or creation by an operator, who keeps
	// their membership of the auto-leave team (IsPlatformAdmin).
	TrialAccessRetained bool
	// ConfigID is the removed configuration, for ModelRemoved only.
	ConfigID string
}

const (
	TeamCreated    = "created"
	MemberJoined   = "joined"
	MemberLeft     = "left"
	TeamDeleted    = "deleted"
	AccountDeleted = "account_deleted"
	ModelRemoved   = "model_removed"
)

type TeamChangeHandler func(context.Context, SQLExecutor, TeamChange) error

// PushMessage is one notification for a phone, in the shape of Expo's push
// API (https://docs.expo.dev/push-notifications/sending-notifications/). It
// names a computer and nothing of what waits there, since it passes through
// the push services.
type PushMessage struct {
	To    string            `json:"to"`
	Title string            `json:"title"`
	Body  string            `json:"body"`
	Data  map[string]string `json:"data"`
	Sound string            `json:"sound"`
}

// SendPush delivers notifications to phones (Host.SetPush).
type SendPush func(ctx context.Context, messages []PushMessage) error

// Objects is the server's object store as an extension uses it: the local
// data directory, or the bucket ARTIFACT_STORAGE_PROVIDER=s3 names, the same
// one that holds plugin archives. An object is named by its team, a kind the
// extension owns (lower-case, not "plugins") and an id of at most 32
// characters from [A-Za-z0-9_-]. The server keeps no record of them: the
// extension's own tables say what exists, and the extension deletes what it
// stored (ADR 0042).
type Objects interface {
	// Put writes size bytes of body, replacing any object of that name.
	Put(ctx context.Context, teamID, kind, id string, body io.ReadSeeker, size int64) error
	// Open reads an object; one that does not exist is fs.ErrNotExist.
	Open(ctx context.Context, teamID, kind, id string) (io.ReadCloser, error)
	// Delete removes an object; one already gone is not an error.
	Delete(ctx context.Context, teamID, kind, id string) error
}

// Extension is one closed feature.
type Extension struct {
	// Name prefixes its migrations' versions; short, lower-case, unique.
	Name string
	// Migrations holds a directory of .sql files per dialect, named sqlite,
	// postgres and mysql; nil for none. A dialect without its directory is
	// one the edition does not run on: the binary refuses to start there,
	// and editiontest skips it.
	Migrations fs.FS
	// Mount adds the extension's routes once the server is ready to serve. It
	// returns stop, called once the server has stopped taking requests and
	// before the database closes: it ends what the extension holds (sockets,
	// goroutines) and returns when they have let go. nil for nothing to stop.
	Mount func(h Host) (stop func(), err error)
}

var (
	mu         sync.Mutex
	extensions []Extension
)

// Register adds an extension. It is called from a closed package's init.
func Register(e Extension) {
	mu.Lock()
	defer mu.Unlock()
	extensions = append(extensions, e)
}

// Registered is every extension, in the order registered.
func Registered() []Extension {
	mu.Lock()
	defer mu.Unlock()
	return append([]Extension(nil), extensions...)
}

// AttentionCounts receives the signed-in member and all their team IDs once per
// request. It returns only the counts for this member, keyed by team ID.
// The last argument is true only for the web console and the phone app.
type AttentionCounts func(ctx context.Context, user string, teams []string, interactive bool) (map[string]int, error)
