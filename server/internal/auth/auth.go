// Package auth signs people in and says who a request is from: a browser's
// session cookie or the DSH plugin's Bearer token, both sealed under
// AUTH_SECRET. It stores and checks; who may set whose password is the team's
// rule (internal/team).
//
// Phase 1 of docs/tech/go-server.md: passwords, the first account's setup
// link, and the plugin's PKCE hand-off (docs/adr/0001-plugin-sign-in.md).
package auth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"slices"
	"sync"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/grantteam"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/password"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/plugingrant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/ratewindow"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Guesses: ten passwords per address per fifteen minutes, each spent before
// the comparison, so a burst of concurrent guesses gets no more.
const (
	MaxFailures   = 10
	FailureWindow = 15 * time.Minute
)

// EmailProvider is the identity both email doors prove: the lower-cased
// address. An emailed code and a password for one address are one account.
const EmailProvider = "email"

// Service is sign-in over one database.
type Service struct {
	DB     *ent.Client
	Sealer *Sealer
	Secret string
	Now    func() time.Time
	// ReviewEmail is sent no code: ReviewCode is the one it is issued
	// (REVIEW_SIGN_IN, internal/config).
	ReviewEmail, ReviewCode string

	decoyOnce sync.Once
	decoy     string
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now().UTC()
	}
	return time.Now().UTC()
}

// Refusal is a sign-in that did not work, named by a wire.* auth code.
type Refusal struct{ Code string }

func (r *Refusal) Error() string { return r.Code }

func refuse(code string) error { return &Refusal{Code: code} }

// UserByEmail is the account an address signs in to through an email door,
// with its password, or nil.
func (s *Service) UserByEmail(ctx context.Context, email string) (*ent.User, error) {
	u, err := s.DB.User.Query().Where(user.Email(wire.NormalizeEmail(email))).WithPassword().Only(ctx)
	if ent.IsNotFound(err) {
		return nil, nil
	}
	return u, err
}

// CheckPassword is the account an email and password sign in to. A guess is
// spent before the comparison, against the address whether or not it has an
// account, so the limit says nothing about which accounts exist.
func (s *Service) CheckPassword(ctx context.Context, email, pw string) (*ent.User, error) {
	email = wire.NormalizeEmail(email)
	ok, err := s.claimGuess(ctx, email)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, refuse(wire.TooManyAttempts)
	}
	user, err := s.UserByEmail(ctx, email)
	if err != nil {
		return nil, err
	}
	if user == nil || user.Edges.Password == nil {
		// An unknown address costs what a known one does.
		s.decoyOnce.Do(func() { s.decoy, _ = HashPassword(GeneratePassword()) })
		VerifyPassword(s.decoy, pw)
		return nil, refuse(wire.InvalidCredentials)
	}
	if !VerifyPassword(user.Edges.Password.Hash, pw) {
		return nil, refuse(wire.InvalidCredentials)
	}
	return user, s.clearGuesses(ctx, email)
}

func guessKey(email string) string { return "password:" + email }

// claimGuess spends one of the address's guesses, or answers that they are
// used up: open a new window if the last one has passed, otherwise count into
// it while under the limit. Each is one conditional update, atomic on every
// dialect.
func (s *Service) claimGuess(ctx context.Context, email string) (bool, error) {
	return s.claim(ctx, guessKey(email), MaxFailures, FailureWindow)
}

// Handle changes an account may try in a window (ADR 0083): enough to find a
// free one, too few to list the instance's handles by trying them.
const (
	MaxHandleTries  = 20
	HandleTryWindow = time.Hour
)

// ClaimHandleTry spends one of the account's tries at a new handle, or
// answers that they are used up.
func (s *Service) ClaimHandleTry(ctx context.Context, userID string) (bool, error) {
	return s.claim(ctx, "handle:"+userID, MaxHandleTries, HandleTryWindow)
}

// claim counts one event against key, or answers that max were counted in
// the window already.
func (s *Service) claim(ctx context.Context, key string, max int, window time.Duration) (bool, error) {
	now := s.now()
	if err := s.DB.RateWindow.Create().SetKey(key).SetWindowStart(now).SetCount(0).
		OnConflictColumns(ratewindow.FieldKey).Ignore().Exec(ctx); err != nil {
		return false, err
	}
	fresh, err := s.DB.RateWindow.Update().
		Where(ratewindow.Key(key), ratewindow.WindowStartLTE(now.Add(-window))).
		SetCount(1).SetWindowStart(now).Save(ctx)
	if err != nil || fresh > 0 {
		return fresh > 0, err
	}
	counted, err := s.DB.RateWindow.Update().
		Where(ratewindow.Key(key), ratewindow.CountLT(max)).
		AddCount(1).Save(ctx)
	return counted > 0, err
}

func (s *Service) clearGuesses(ctx context.Context, email string) error {
	_, err := s.DB.RateWindow.Delete().Where(ratewindow.Key(guessKey(email))).Exec(ctx)
	return err
}

// SetPassword sets or replaces a user's password and clears the guesses
// counted against their address.
func (s *Service) SetPassword(ctx context.Context, userID, pw string, mustChange bool) error {
	hash, err := HashPassword(pw)
	if err != nil {
		return err
	}
	err = s.DB.Password.Create().SetUserID(userID).SetHash(hash).SetMustChange(mustChange).
		OnConflictColumns(password.FieldUserID).
		Update(func(u *ent.PasswordUpsert) { u.SetHash(hash).SetMustChange(mustChange).UpdateUpdatedAt() }).
		Exec(ctx)
	if err != nil {
		return err
	}
	u, err := s.DB.User.Get(ctx, userID)
	if err != nil || u.Email == nil {
		return err
	}
	return s.clearGuesses(ctx, *u.Email)
}

// ChangePassword replaces the signed-in person's password, checking the
// current one first, which counts as a guess. It clears an admin's
// must-change mark. With proven (FirstPasswordProven) the current one may be
// left empty: the session already signed in with it.
func (s *Service) ChangePassword(ctx context.Context, user *ent.User, current, next string, proven bool) error {
	if !wire.ValidPassword(next) {
		return refuse(wire.WeakPassword)
	}
	if user.Email == nil {
		return refuse(wire.NotAllowed)
	}
	if current == "" && proven {
		return s.SetPassword(ctx, user.ID, next, false)
	}
	checked, err := s.CheckPassword(ctx, *user.Email, current)
	if err != nil {
		return err
	}
	if checked.ID != user.ID {
		return refuse(wire.InvalidCredentials)
	}
	return s.SetPassword(ctx, user.ID, next, false)
}

// SetupOpen is whether the first account is still to be claimed.
func (s *Service) SetupOpen(ctx context.Context) (bool, error) {
	claimed, err := s.DB.RateWindow.Query().Where(ratewindow.Key(firstAccountKey)).Exist(ctx)
	if err != nil || claimed {
		return false, err
	}
	n, err := s.DB.Password.Query().Count(ctx)
	return n == 0, err
}

const firstAccountKey = "setup:first-account"

// ClaimFirstAccount creates the instance's first account for whoever asks
// first: no token, as the sign-in page offers setup to anyone while no
// password exists (ADR 0070). The claim is a unique row written in the same
// transaction as the account, so two people racing get one account between
// them, on every dialect, and setup is closed once used.
func (s *Service) ClaimFirstAccount(ctx context.Context, email, pw, locale string) (*ent.User, error) {
	addr, ok := wire.Email(email)
	if !ok {
		return nil, refuse(wire.InvalidEmail)
	}
	if !wire.ValidPassword(pw) {
		return nil, refuse(wire.WeakPassword)
	}
	hash, err := HashPassword(pw)
	if err != nil {
		return nil, err
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if err := tx.RateWindow.Create().SetKey(firstAccountKey).SetWindowStart(s.now()).SetCount(1).Exec(ctx); err != nil {
		if ent.IsConstraintError(err) {
			return nil, refuse(wire.SetupClosed)
		}
		return nil, err
	}
	if n, err := tx.Password.Query().Count(ctx); err != nil || n > 0 {
		if err == nil {
			err = refuse(wire.SetupClosed)
		}
		return nil, err
	}
	proof := EmailProof(addr)
	proof.RegistrationLocale = locale
	user, _, err := AccountInTx(ctx, tx, proof)
	if err != nil {
		if ent.IsConstraintError(err) {
			return nil, refuse(wire.SetupClosed)
		}
		return nil, err
	}
	if err := tx.Password.Create().SetUserID(user.ID).SetHash(hash).Exec(ctx); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		if ent.IsConstraintError(err) {
			return nil, refuse(wire.SetupClosed)
		}
		return nil, err
	}
	return user, nil
}

// EnsureEmailUser is the account an address proves, made when it has none,
// inside the caller's transaction; created says whether it was just made.
func EnsureEmailUser(ctx context.Context, tx *ent.Tx, email string) (*ent.User, bool, error) {
	return AccountInTx(ctx, tx, EmailProof(email))
}

// FirstPasswordProven is whether a browser session signed in with the
// admin-set password its account still has: the password is marked
// must-change, the session came through the password door, and it was issued
// after that password was set (to the second, strictly). Such a session may
// replace the password without typing it again. A session from before an
// admin reset is not: a reset is often the answer to a stolen session.
func (s *Service) FirstPasswordProven(ctx context.Context, userID, via string, issued time.Time) (bool, error) {
	if via != "password" {
		return false, nil
	}
	p, err := s.DB.Password.Query().Where(password.UserID(userID)).Only(ctx)
	if ent.IsNotFound(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return p.MustChange && issued.Unix() > p.UpdatedAt.Unix(), nil
}

// MustChange is whether an admin-set password is still unchanged.
func (s *Service) MustChange(ctx context.Context, userID string) (bool, error) {
	p, err := s.DB.Password.Query().Where(password.UserID(userID)).Only(ctx)
	if ent.IsNotFound(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return p.MustChange, nil
}

// ChallengeOf is RFC 7636 S256: base64url(sha256(verifier)).
func ChallengeOf(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

// ClientApp marks a hand-off code, and the Bearer it is traded for, as the
// phone app's rather than the plugin's (ADR 0084): the app acts for its
// person, the plugin's token for an agent.
const ClientApp = "app"

// ClientCLI marks a hand-off code, and the Bearer it is traded for, as the
// Teamwork CLI's (ADR 0097): an agent's token that opens an allow-list of
// routes and never the gateway or an edition's.
const ClientCLI = "cli"

// ClientMCP marks a grant, and the access token it issues, as an MCP
// client's (ADR 0108): an agent's token, held to the same allow-list as the
// CLI's, issued through OAuth rather than the plugin's hand-off.
const ClientMCP = "mcp"

// Agent reports whether client's grant is an agent's that opens the agent
// allow-list alone and carries a Scope: the CLI's or an MCP client's.
func Agent(client string) bool { return client == ClientCLI || client == ClientMCP }

// Access levels of an agent's grant (ADR 0108).
const (
	AccessRead  = "read"
	AccessWrite = "write"
)

// Scope is what an agent's grant reaches (ADR 0108): Access, read or write,
// and the account's teams, every one when Listed is false, or Teams alone.
// The plugin's and the app's grants reach everything: FullScope.
type Scope struct {
	Access string   `json:"access"`
	Listed bool     `json:"listed,omitempty"`
	Teams  []string `json:"teams,omitempty"`
}

// FullScope is every team, read and write.
var FullScope = Scope{Access: AccessWrite}

// Valid reports whether the scope names a known access, and teams only when
// it lists them: at least one, at most maxScopeTeams, none twice.
func (sc Scope) Valid() bool {
	if sc.Access != AccessRead && sc.Access != AccessWrite {
		return false
	}
	if !sc.Listed {
		return len(sc.Teams) == 0
	}
	if len(sc.Teams) == 0 || len(sc.Teams) > maxScopeTeams {
		return false
	}
	seen := map[string]bool{}
	for _, t := range sc.Teams {
		if t == "" || len(t) > 32 || seen[t] {
			return false
		}
		seen[t] = true
	}
	return true
}

// Reaches reports whether the scope reaches the team.
func (sc Scope) Reaches(teamID string) bool {
	return !sc.Listed || slices.Contains(sc.Teams, teamID)
}

// maxScopeTeams is the most teams one grant may list.
const maxScopeTeams = 100

// MintHandoff is a two-minute code for the user, bound to the plugin's
// challenge, and to client: ClientApp for the app, ClientCLI for the CLI, empty
// for the plugin; scope is the CLI's, and FullScope for any other. Not
// while an admin-set password is unchanged: its owner has not yet proved they
// hold it alone.
func (s *Service) MintHandoff(ctx context.Context, user *ent.User, via, challenge, client string, scope Scope) (string, error) {
	if !wire.PluginChallenge.MatchString(challenge) {
		return "", refuse(wire.InvalidCode)
	}
	must, err := s.MustChange(ctx, user.ID)
	if err != nil {
		return "", err
	}
	if must {
		return "", refuse(wire.PasswordChangeRequired)
	}
	if client != ClientCLI {
		scope = FullScope
	}
	if !scope.Valid() {
		return "", refuse(wire.InvalidScope)
	}
	code, _, err := s.Sealer.Seal(PluginHandoff, Claims{Sub: user.ID, Via: via, Challenge: challenge, Client: client, Scope: &scope}, HandoffTTL)
	return code, err
}

// ErrInvalidCode is a hand-off code that is wrong, expired, or not bound to
// the verifier given.
var ErrInvalidCode = errors.New("invalid_code")

// RedeemHandoff trades a code and the verifier it was bound to for a Bearer
// token naming a new grant (ADR 0060). The time returned is when it lapses
// unless it is used.
func (s *Service) RedeemHandoff(ctx context.Context, code, verifier, device string) (string, time.Time, error) {
	c, err := s.Sealer.Open(PluginHandoff, code)
	if err != nil || !wire.ValidVerifier(verifier) ||
		subtle.ConstantTimeCompare([]byte(c.Challenge), []byte(ChallengeOf(verifier))) != 1 {
		return "", time.Time{}, ErrInvalidCode
	}
	if exists, err := s.DB.User.Query().Where(user.ID(c.Sub)).Exist(ctx); err != nil || !exists {
		return "", time.Time{}, ErrInvalidCode
	}
	scope := FullScope
	if c.Scope != nil {
		scope = *c.Scope
	}
	return s.IssueBearer(ctx, c.Sub, c.Via, c.Client, device, scope)
}

// IssueBearer records a new grant for an existing account, signed in through
// door via on device (empty when the client named none), reaching scope, and
// seals the token that names it for client (ClientApp, or empty for the plugin).
func (s *Service) IssueBearer(ctx context.Context, userID, via, client, device string, scope Scope) (string, time.Time, error) {
	g, err := s.createGrant(ctx, userID, via, client, device, nil, scope)
	if err != nil {
		return "", time.Time{}, err
	}
	now := s.now()
	token, sealedUntil, err := s.Sealer.Seal(PluginBearer, Claims{Sub: userID, Via: via, Grant: g.ID, Client: client}, GrantMaxTTL)
	if err != nil {
		return "", time.Time{}, err
	}
	return token, earlier(now.Add(GrantIdle), sealedUntil), nil
}

// createGrant records a grant reaching scope, and its listed teams with it;
// oauthClient names an MCP client's. The account's lapsed grants go here, so
// abandoned sign-ins do not pile up.
func (s *Service) createGrant(ctx context.Context, userID, via, client, device string, oauthClient *string, scope Scope) (*ent.PluginGrant, error) {
	if !Agent(client) {
		scope = FullScope
	}
	if !scope.Valid() {
		return nil, refuse(wire.InvalidScope)
	}
	now := s.now()
	if _, err := s.DB.PluginGrant.Delete().Where(plugingrant.UserID(userID), plugingrant.UsedAtLTE(now.Add(-GrantIdle))).Exec(ctx); err != nil {
		return nil, err
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return nil, err
	}
	teamScope := plugingrant.TeamScopeAll
	if scope.Listed {
		teamScope = plugingrant.TeamScopeListed
	}
	g, err := tx.PluginGrant.Create().SetUserID(userID).SetVia(via).SetClient(client).SetNillableDevice(nonEmpty(device)).
		SetAccess(plugingrant.Access(scope.Access)).SetTeamScope(teamScope).SetNillableOauthClient(oauthClient).
		SetCreatedAt(now).SetUsedAt(now).Save(ctx)
	if err == nil && scope.Listed {
		rows := make([]*ent.GrantTeamCreate, len(scope.Teams))
		for i, t := range scope.Teams {
			rows[i] = tx.GrantTeam.Create().SetGrantID(g.ID).SetTeamID(t)
		}
		err = tx.GrantTeam.CreateBulk(rows...).Exec(ctx)
	}
	if err != nil {
		_ = tx.Rollback()
		return nil, err
	}
	return g, tx.Commit()
}

// scopeOf is what a grant reaches.
func (s *Service) scopeOf(ctx context.Context, g *ent.PluginGrant) (Scope, error) {
	sc := Scope{Access: string(g.Access), Listed: g.TeamScope == plugingrant.TeamScopeListed}
	if !sc.Listed {
		return sc, nil
	}
	rows, err := s.DB.GrantTeam.Query().Where(grantteam.GrantID(g.ID)).Order(ent.Asc(grantteam.FieldTeamID)).All(ctx)
	if err != nil {
		return Scope{}, err
	}
	sc.Teams = make([]string, len(rows))
	for i, r := range rows {
		sc.Teams[i] = r.TeamID
	}
	return sc, nil
}

// ErrInvalidToken is a Bearer token that is malformed, expired, or whose
// grant was revoked or lapsed.
var ErrInvalidToken = errors.New("invalid_token")

// Opened is an open Bearer token: its claims, when it lapses unless used
// again, and what its grant reaches.
type Opened struct {
	Claims Claims
	Lapses time.Time
	Scope  Scope
}

// OpenBearer opens a plugin's, the app's, the CLI's or an MCP client's token,
// and returns its claims, when it lapses unless used again and its grant's
// scope. A use moves the grant's used_at on, at most once per grantTouch, by a
// conditional update rather than a lock.
func (s *Service) OpenBearer(ctx context.Context, token string) (Opened, error) {
	c, err := s.Sealer.Open(PluginBearer, token)
	if err != nil || c.Grant == "" {
		return Opened{}, ErrInvalidToken
	}
	g, err := s.DB.PluginGrant.Query().Where(plugingrant.ID(c.Grant), plugingrant.UserID(c.Sub)).Only(ctx)
	if ent.IsNotFound(err) {
		return Opened{}, ErrInvalidToken
	}
	if err != nil {
		return Opened{}, err
	}
	now, usedAt := s.now(), g.UsedAt
	if !now.Before(usedAt.Add(GrantIdle)) || !now.Before(g.CreatedAt.Add(GrantMaxTTL)) || g.Client != c.Client {
		return Opened{}, ErrInvalidToken
	}
	if now.Sub(usedAt) >= grantTouch {
		if err := s.DB.PluginGrant.Update().
			Where(plugingrant.ID(g.ID), plugingrant.UsedAtLT(now.Add(-grantTouch))).
			SetUsedAt(now).Exec(ctx); err != nil {
			return Opened{}, err
		}
		usedAt = now
	}
	scope, err := s.scopeOf(ctx, g)
	if err != nil {
		return Opened{}, err
	}
	return Opened{Claims: c, Lapses: earlier(usedAt.Add(GrantIdle), time.Unix(c.Exp, 0)), Scope: scope}, nil
}

// RevokeBearer deletes the grant a token names: that token, and only it,
// opens nothing from the next request on. A token that already opens nothing
// is no error.
func (s *Service) RevokeBearer(ctx context.Context, token string) error {
	c, err := s.Sealer.Open(PluginBearer, token)
	if err != nil || c.Grant == "" {
		return nil
	}
	_, err = s.DB.PluginGrant.Delete().Where(plugingrant.ID(c.Grant), plugingrant.UserID(c.Sub)).Exec(ctx)
	return err
}

// Grant is one sign-in of the DSH plugin or the phone app, as its person
// sees it on the account's devices page.
type Grant struct {
	ID     string
	Client string // ClientApp, ClientCLI, ClientMCP, or empty for the plugin
	Via    string // the door it signed in through
	Device string // what the client said it runs on; empty when it said nothing
	// Computer is the name of the DSH the relay last saw connect with this
	// sign-in, empty for one that never connected (the app, or a plugin
	// whose DSH has not reached the relay).
	Computer  string
	CreatedAt time.Time
	UsedAt    time.Time
	// LapsesAt is when it stops opening unless it is used again: GrantIdle
	// after its last use, and never past GrantMaxTTL after it was issued.
	LapsesAt time.Time
	// Access and Listed are what it reaches (ADR 0108); Teams, the listed
	// teams that still exist, when Listed.
	Access string
	Listed bool
	Teams  []GrantTeamRef
}

// GrantTeamRef is a team a grant lists.
type GrantTeamRef struct{ ID, Name string }

// AppGrantActive checks a subscription without treating delivery as user activity.
func (s *Service) AppGrantActive(ctx context.Context, userID, grantID string) (bool, error) {
	return s.activeGrants(userID).Where(plugingrant.ID(grantID), plugingrant.Client(ClientApp)).Exist(ctx)
}

func (s *Service) activeGrants(userID string) *ent.PluginGrantQuery {
	now := s.now()
	return s.DB.PluginGrant.Query().Where(plugingrant.UserID(userID), plugingrant.UsedAtGT(now.Add(-GrantIdle)), plugingrant.CreatedAtGT(now.Add(-GrantMaxTTL)))
}

// Grants is every sign-in of the account that still opens, the most
// recently used first.
func (s *Service) Grants(ctx context.Context, userID string) ([]Grant, error) {
	// An MCP client's grant whose code was never redeemed opens nothing and
	// is no sign-in yet.
	rows, err := s.activeGrants(userID).
		Where(plugingrant.Not(plugingrant.And(plugingrant.Client(ClientMCP), plugingrant.RefreshHashIsNil()))).
		Order(ent.Desc(plugingrant.FieldUsedAt), ent.Desc(plugingrant.FieldID)).WithTeams(func(q *ent.GrantTeamQuery) { q.WithTeam() }).All(ctx)
	if err != nil {
		return nil, err
	}
	ids := make([]string, len(rows))
	for i, g := range rows {
		ids[i] = g.ID
	}
	// Each sign-in a computer last connected with is named by that computer,
	// the most recently seen one where two share it.
	hosts, err := s.DB.RelayHost.Query().
		Where(relayhost.UserID(userID), relayhost.GrantIDIn(ids...)).
		Order(ent.Asc(relayhost.FieldLastSeenAt)).All(ctx)
	if err != nil {
		return nil, err
	}
	computers := map[string]string{}
	for _, h := range hosts {
		computers[*h.GrantID] = h.Name
	}
	out := make([]Grant, len(rows))
	for i, g := range rows {
		out[i] = Grant{ID: g.ID, Client: g.Client, Via: g.Via, CreatedAt: g.CreatedAt, UsedAt: g.UsedAt,
			LapsesAt: earlier(g.UsedAt.Add(GrantIdle), g.CreatedAt.Add(GrantMaxTTL)), Computer: computers[g.ID],
			Access: string(g.Access), Listed: g.TeamScope == plugingrant.TeamScopeListed}
		for _, t := range g.Edges.Teams {
			if t.Edges.Team != nil {
				out[i].Teams = append(out[i].Teams, GrantTeamRef{ID: t.TeamID, Name: t.Edges.Team.Name})
			}
		}
		if g.Device != nil {
			out[i].Device = *g.Device
		}
	}
	return out, nil
}

// GrantComputer is the name of the DSH the relay last saw connect with a
// sign-in, or "" for one that never connected.
func (s *Service) GrantComputer(ctx context.Context, userID, grantID string) (string, error) {
	h, err := s.DB.RelayHost.Query().Where(relayhost.UserID(userID), relayhost.GrantID(grantID)).
		Order(ent.Desc(relayhost.FieldLastSeenAt)).First(ctx)
	if ent.IsNotFound(err) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return h.Name, nil
}

// RevokeGrant deletes one of the account's sign-ins; its token opens nothing
// from the next request on. It answers whether the account had it.
func (s *Service) RevokeGrant(ctx context.Context, userID, id string) (bool, error) {
	n, err := s.DB.PluginGrant.Delete().Where(plugingrant.ID(id), plugingrant.UserID(userID)).Exec(ctx)
	return n > 0, err
}

// RevokeGrants deletes every sign-in of the account: each plugin and phone
// app it was signed in to has to sign in again.
func (s *Service) RevokeGrants(ctx context.Context, userID string) error {
	_, err := s.DB.PluginGrant.Delete().Where(plugingrant.UserID(userID)).Exec(ctx)
	return err
}

func earlier(a, b time.Time) time.Time {
	if b.Before(a) {
		return b
	}
	return a
}

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
