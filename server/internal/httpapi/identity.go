package httpapi

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// caller is who a request is from.
type caller struct {
	computerMembership string
	user               *ent.User
	via                string
	bearer             bool // the plugin's or the app's token, rather than the browser's cookie
	// app is a Bearer issued to the phone app (ADR 0084), which acts for its
	// person; any other Bearer is the plugin's, whose caller is an agent.
	app bool
	// cli is a Bearer issued to the Teamwork CLI (ADR 0097) or to an MCP
	// client (ADR 0108): an agent's token, which requireUser admits only on
	// cliRoutes, and only as far as its scope reaches.
	cli    bool
	scope  auth.Scope
	issued time.Time
	// grant is a plugin token's sign-in (ADR 0060), which names its computer once it has connected to the relay.
	grant string
	// team is set for a computer token (ADR 0038): its caller reaches that
	// one team, and only through requirePlugin's routes; host is its computer.
	team string
	host string
}

// bearerToken is the token in `Authorization: Bearer …`, or "".
func bearerToken(h string) string {
	parts := strings.Fields(h)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "bearer") {
		return ""
	}
	return parts[1]
}

func (s *Server) cookieName() string {
	if s.secure() {
		return "__Secure-dsh-teamwork-session"
	}
	return "dsh-teamwork-session"
}

func (s *Server) secure() bool { return strings.HasPrefix(s.Config.AppURL, "https://") }

// identify is the caller, or nil: the plugin's Bearer token first, the
// browser's session cookie second. A Bearer that does not open is nobody,
// never a reason to read the cookie instead.
func (s *Server) identify(r *http.Request) (*caller, error) {
	purpose, token, bearer := auth.Session, "", false
	if h := r.Header.Get("Authorization"); h != "" {
		purpose, token, bearer = auth.PluginBearer, bearerToken(h), true
	} else if c, err := r.Cookie(s.cookieName()); err == nil {
		token = c.Value
	}
	if token == "" {
		return nil, nil
	}
	open, err := s.openToken(r.Context(), purpose, token)
	if err != nil || open == nil {
		return nil, err
	}
	claims := open.Claims
	user, err := s.Auth.DB.User.Get(r.Context(), claims.Sub)
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &caller{user: user, via: claims.Via, bearer: bearer, app: bearer && claims.Client == auth.ClientApp, cli: bearer && auth.Agent(claims.Client),
		scope: open.Scope, issued: time.Unix(claims.Iat, 0), grant: claims.Grant}, nil
}

// openToken is a sealed value's claims, when it stops opening and what it
// reaches, or nil when it does not open. A plugin's, the app's, the CLI's or
// an MCP client's token also needs its grant (ADR 0060), and its use moves
// that grant's lapse on.
func (s *Server) openToken(ctx context.Context, purpose auth.Purpose, token string) (*auth.Opened, error) {
	if purpose == auth.PluginBearer {
		open, err := s.Auth.OpenBearer(ctx, token)
		if errors.Is(err, auth.ErrInvalidToken) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		return &open, nil
	}
	claims, err := s.Auth.Sealer.Open(purpose, token)
	if err != nil {
		return nil, nil
	}
	return &auth.Opened{Claims: claims, Lapses: time.Unix(claims.Exp, 0), Scope: auth.FullScope}, nil
}

// cliRoutes are the only routes the Teamwork CLI's token and an MCP client's
// open (ADR 0097, ADR 0108): a read-only grant only those whose method is GET,
// by their mux pattern: the configuration, reading the team's knowledge,
// renaming a document (title only, ADR 0128), proposing a change to a document or a new one (ADR 0092), which an editor of
// a space that reviews its agents' changes decides, the member's own artifacts, the
// team's skills and the member's loop drafts.
// Never the gateway, an admin route, the account, or an edition's.
var cliRoutes = map[string]bool{
	"GET /api/configs":                                                    true,
	"GET /api/teams":                                                      true,
	"GET /api/teams/{teamId}/knowledge":                                   true,
	"GET /api/teams/{teamId}/knowledge/search":                            true,
	"GET /api/teams/{teamId}/knowledge/documents/{id}":                    true,
	"GET /api/teams/{teamId}/knowledge/documents/{id}/attachments/{name}": true,
	"PATCH /api/teams/{teamId}/knowledge/documents/{id}":                  true,
	"POST /api/teams/{teamId}/knowledge/documents/{id}/proposals":         true,
	"POST /api/teams/{teamId}/knowledge/proposals":                        true,
	"GET /api/teams/{teamId}/artifacts":                                   true,
	"GET /api/teams/{teamId}/artifacts/{id}":                              true,
	"POST /api/teams/{teamId}/artifacts":                                  true,
	"POST /api/teams/{teamId}/artifacts/{id}/versions":                    true,
	// Skills, the one kind another harness takes (ADR 0099): reading the team's
	// configurations, downloading and uploading an archive, and publishing a
	// skill, which createConfig and updateConfig hold to that kind.
	"GET /api/teams/{teamId}/configs":                      true,
	"POST /api/teams/{teamId}/configs":                     true,
	"PATCH /api/teams/{teamId}/configs/{id}":               true,
	"POST /api/teams/{teamId}/skill-archives":              true,
	"GET /api/teams/{teamId}/skill-archives/{id}/download": true,
	// Loops (docs/tech/loops.md, ADR 0094): the member's lists, one loop, and
	// their drafts, kept and changed; the team, for the handles a draft names.
	// Never a step or sending a draft, which are the person's alone.
	"GET /api/teams/{teamId}":                  true,
	"GET /api/teams/{teamId}/loops":            true,
	"GET /api/teams/{teamId}/loops/{id}":       true,
	"GET /api/teams/{teamId}/loop-drafts":      true,
	"POST /api/teams/{teamId}/loop-drafts":     true,
	"PUT /api/teams/{teamId}/loop-drafts/{id}": true,
}

// requireUser is the caller, or 401. A browser session whose admin-set
// password is still unchanged reaches nothing but sign-in until it is; an
// agent's token (the CLI's, an MCP client's) reaches cliRoutes alone, reads
// alone when its grant is read-only, and a team its grant does not list is
// one the caller is not in (ADR 0108).
func (s *Server) requireUser(r *http.Request) (*caller, error) {
	c, err := s.identify(r)
	if err != nil {
		return nil, err
	}
	if c == nil {
		return nil, errUnauthorized
	}
	if c.cli {
		if !cliRoutes[r.Pattern] || (c.scope.Access != auth.AccessWrite && !strings.HasPrefix(r.Pattern, "GET ")) {
			return nil, wire.E(http.StatusForbidden, wire.CLIForbidden)
		}
		if id := r.PathValue("teamId"); id != "" && !c.scope.Reaches(id) {
			return nil, wire.E(http.StatusNotFound, wire.TeamNotFound)
		}
	}
	if !c.bearer {
		must, err := s.Auth.MustChange(r.Context(), c.user.ID)
		if err != nil {
			return nil, err
		}
		if must {
			return nil, wire.E(http.StatusForbidden, wire.PasswordChangeRequired)
		}
	}
	return c, nil
}

// requirePlugin is requireUser for the routes a DSH plugin needs, which also
// accept a computer token (ADR 0038): the configuration it syncs, the model
// gateway, and knowledge and artifacts, where a computer's agent acts for its
// person (ADR 0090). Every other route calls requireUser, where it does not
// open.
func (s *Server) requirePlugin(r *http.Request) (*caller, error) {
	token := bearerToken(r.Header.Get("Authorization"))
	if token == "" {
		return s.requireUser(r)
	}
	if _, err := s.Auth.Sealer.Open(auth.PluginBearer, token); err == nil {
		return s.requireUser(r) // which also holds it to its grant
	}
	claims, err := s.Auth.Sealer.Open(auth.ComputerBearer, token)
	if err != nil || claims.Team == "" {
		return nil, errUnauthorized
	}
	user, err := s.Auth.DB.User.Get(r.Context(), claims.Sub)
	if ent.IsNotFound(err) {
		return nil, errUnauthorized
	}
	if err != nil {
		return nil, err
	}
	return &caller{user: user, via: claims.Via, bearer: true, team: claims.Team, host: claims.Host, computerMembership: claims.Membership}, nil
}

// requirePluginTeam is requirePlugin for a route under /api/teams/{teamId}:
// a computer token answers there for its own team alone, as a team the
// caller is not in.
func (s *Server) requirePluginTeam(r *http.Request) (*caller, error) {
	c, err := s.requirePlugin(r)
	if err != nil {
		return nil, err
	}
	if c.team != "" && c.team != r.PathValue("teamId") {
		return nil, wire.E(http.StatusNotFound, wire.TeamNotFound)
	}
	return c, nil
}

// MintComputerToken seals a computer token for a member of a team, for a host
// such as an edition's dispatcher. Membership is re-read on every request it
// makes, as for a plugin token.
func (s *Server) MintComputerToken(ctx context.Context, userID, teamID, host string, ttl time.Duration) (string, time.Time, error) {
	if userID == "" || teamID == "" || host == "" || len(host) > 64 || ttl <= 0 || ttl > auth.ComputerTTL {
		return "", time.Time{}, errors.New("invalid computer token request")
	}
	mid, err := s.Auth.DB.Membership.Query().Where(membership.UserID(userID), membership.TeamID(teamID)).OnlyID(ctx)
	if err != nil && !ent.IsNotFound(err) {
		return "", time.Time{}, err
	}
	if ent.IsNotFound(err) {
		return "", time.Time{}, errors.New("a computer token for a team its member is not in")
	}
	return s.Auth.Sealer.Seal(auth.ComputerBearer, auth.Claims{Sub: userID, Via: "computer", Team: teamID, Host: host, Membership: mid}, ttl)
}

// sameOrigin guards a write a browser could be tricked into sending: one the
// session cookie would authorize, or a sign-in. It must come from this site.
// A request carrying a Bearer token is the plugin's, which no other site can
// make a browser send.
func (s *Server) sameOrigin(r *http.Request) bool {
	if r.Header.Get("Authorization") != "" {
		return true
	}
	if o := r.Header.Get("Origin"); o != "" {
		got, err1 := url.Parse(o)
		want, err2 := url.Parse(s.Config.AppURL)
		if err1 != nil || err2 != nil || got.Scheme != want.Scheme || got.Port() != want.Port() {
			return false
		}
		// localhost, 127.0.0.1 and [::1] are one machine: a server on loopback
		// is the same site whichever name the browser used. Any other host
		// must be APP_URL's own, which DNS rebinding cannot fake.
		return got.Hostname() == want.Hostname() || (loopback(got.Hostname()) && loopback(want.Hostname()))
	}
	return r.Header.Get("Sec-Fetch-Site") == "same-origin"
}

func loopback(host string) bool {
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

// startSession sets the browser's session cookie.
func (s *Server) startSession(w http.ResponseWriter, r *http.Request, user *ent.User, via string) error {
	s.clearPending(w)
	return s.issueSession(w, user, via)
}

func (s *Server) clearPending(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: s.cookieName() + "-app", Path: "/", MaxAge: -1, HttpOnly: true, Secure: s.secure(), SameSite: http.SameSiteStrictMode})
	http.SetCookie(w, &http.Cookie{Name: s.cookieName() + "-pending", Path: "/", MaxAge: -1, HttpOnly: true, Secure: s.secure(), SameSite: http.SameSiteStrictMode})
}

// AuthenticateMember accepts an account only after an in-process extension verified its credential.
// It is not an HTTP handler: a caller cannot choose an account through a request field.
func (s *Server) AuthenticateMember(w http.ResponseWriter, r *http.Request, account string) error {
	if s.Config.ServiceRole == "manage" || r.Header.Get("Authorization") != "" || !s.sameOrigin(r) {
		return errUnauthorized
	}
	user, err := s.Auth.DB.User.Get(r.Context(), account)
	if err != nil {
		return err
	}
	s.clearPending(w)
	return s.issueSession(w, user, "passkey")
}

func (s *Server) issueSession(w http.ResponseWriter, user *ent.User, via string) error {
	token, exp, err := s.Auth.Sealer.Seal(auth.Session, auth.Claims{Sub: user.ID, Via: via}, auth.SessionTTL)
	if err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name: s.cookieName(), Value: token, Path: "/", Expires: exp, MaxAge: int(time.Until(exp).Seconds()),
		HttpOnly: true, Secure: s.secure(), SameSite: http.SameSiteLaxMode,
	})
	return nil
}

func (s *Server) endSession(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name: s.cookieName(), Value: "", Path: "/", MaxAge: -1,
		HttpOnly: true, Secure: s.secure(), SameSite: http.SameSiteLaxMode,
	})
}

// The caller as a closed edition sees it (server/edition).

// SessionIdentity is the browser's session on r, or nil; a Bearer token is
// not looked at.
//
// A session whose account still has an admin-set first password is nobody to
// an extension, as requireUser keeps it from every route but changing it.
func (s *Server) SessionIdentity(r *http.Request) (*edition.Identity, error) {
	c, err := r.Cookie(s.cookieName())
	if err != nil || c.Value == "" {
		return nil, nil
	}
	who, err := s.open(r.Context(), auth.Session, c.Value)
	if err != nil || who == nil {
		return who, err
	}
	must, err := s.Auth.MustChange(r.Context(), who.UserID)
	if err != nil || must {
		return nil, err
	}
	return who, nil
}

// cliAdmitted marks a request to a route an edition registered with
// CLIRoute, where the CLI's token opens (ADR 0110).
type cliAdmitted struct{}
type cliRouteScope struct {
	mcp  bool
	team string
	read bool
}

// CLIRoute adds an edition's route that the CLI's token may open as well.
func (s *Server) CLIRoute(pattern string, h http.Handler) {
	s.agentRoute(pattern, h, false, strings.HasPrefix(pattern, "GET "))
}

func (s *Server) agentRoute(pattern string, h http.Handler, mcp, read bool) {
	s.Mux.Handle(pattern, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), cliAdmitted{}, cliRouteScope{team: r.PathValue("teamId"), read: read, mcp: mcp})))
	}))
}

// BearerIdentity opens a token the plugin or the app holds, or is nil: the
// agent grants open only on explicitly registered routes.
func (s *Server) BearerIdentity(ctx context.Context, token string) (*edition.Identity, error) {
	if token == "" {
		return nil, nil
	}
	return s.open(ctx, auth.PluginBearer, token)
}

// AgentBearerIdentity opens a plugin's token as BearerIdentity does, or a
// computer token (ADR 0038), whose identity names its one team; the CLI's token
// opens neither.
func (s *Server) AgentBearerIdentity(ctx context.Context, token string) (*edition.Identity, error) {
	if token == "" {
		return nil, nil
	}
	if _, err := s.Auth.Sealer.Open(auth.PluginBearer, token); err == nil {
		return s.BearerIdentity(ctx, token)
	}
	claims, err := s.Auth.Sealer.Open(auth.ComputerBearer, token)
	if err != nil || claims.Team == "" {
		return nil, nil
	}
	user, err := s.Auth.DB.User.Get(ctx, claims.Sub)
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	digest := sha256.Sum256([]byte(token))
	return &edition.Identity{Client: origin.Computer, UserID: user.ID, Via: claims.Via, Team: claims.Team, SessionID: hex.EncodeToString(digest[:]), SessionExpires: time.Unix(claims.Exp, 0), SessionIssued: time.Unix(claims.Iat, 0)}, nil
}

// SameOrigin reports whether r, a write, came from this site.
func (s *Server) SameOrigin(r *http.Request) bool { return s.sameOrigin(r) }

func (s *Server) open(ctx context.Context, purpose auth.Purpose, token string) (*edition.Identity, error) {
	open, err := s.openToken(ctx, purpose, token)
	if err != nil || open == nil {
		return nil, err
	}
	claims, lapses := open.Claims, open.Lapses
	client := origin.Console
	switch {
	case purpose != auth.PluginBearer:
	case claims.Client == auth.ClientCLI || claims.Client == auth.ClientMCP:
		route, ok := ctx.Value(cliAdmitted{}).(cliRouteScope)
		if !ok || (claims.Client == auth.ClientMCP && !route.mcp) {
			return nil, nil
		}
		if !open.Scope.Reaches(route.team) {
			if route.mcp {
				return nil, edition.ErrAgentTeam
			}
			return nil, nil
		}
		if !route.read && open.Scope.Access != auth.AccessWrite {
			if route.mcp {
				return nil, edition.ErrAgentReadOnly
			}
			return nil, nil
		}
		client = claims.Client
	case claims.Client == auth.ClientApp:
		client = origin.App
	default:
		client = origin.Plugin
	}
	user, err := s.Auth.DB.User.Get(ctx, claims.Sub)
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	// Each issuance seals a fresh randomized JWE. Fingerprinting the verified
	// token also gives an existing login a stable ID without reissuing it.
	digest := sha256.Sum256([]byte(token))
	id := &edition.Identity{Client: client, UserID: user.ID, Via: claims.Via, SessionID: hex.EncodeToString(digest[:]), SessionExpires: lapses, Grant: claims.Grant, SessionIssued: time.Unix(claims.Iat, 0)}
	if user.Email != nil {
		id.Email = *user.Email
	}
	return id, nil
}
