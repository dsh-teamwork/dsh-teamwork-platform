package httpapi

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/web"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// This instance is its own OAuth 2.1 authorization server for MCP clients
// (docs/adr/0108-mcp-over-oauth.md): Claude's or ChatGPT's connector finds it
// from /mcp's 401, identifies itself by a client ID metadata document (an
// https URL) or by registering (RFC 7591), sends its person to the consent
// page at /oauth/authorize, and trades the code it gets back, with its PKCE
// verifier, at /oauth/token. Every client is public: none has a secret.

const (
	mcpPath    = "/mcp"
	scopeRead  = "teamwork:read"
	scopeWrite = "teamwork:write"
	// maxClientDocument is the most a client ID metadata document may weigh;
	// ChatGPT's carries its signing keys, so it is larger than a bare one.
	maxClientDocument = 16 << 10
	maxRedirectURIs   = 10
	maxRedirectURI    = 2000
	// maxClientID is the longest client ID metadata document address, the
	// most a grant's oauth_client holds.
	maxClientID = 255
)

// mcpOrigin is the origin an MCP client reached: APP_URL, or its www/apex
// twin, which serves /mcp itself (web.CanonicalHost). A client checks that
// the resource it is told of is the address it was given (RFC 9728 §3.3),
// so the twin's /mcp is a resource of its own name.
func (s *Server) mcpOrigin(r *http.Request) string {
	if twin := web.Twin(s.Config.AppURL); twin != "" && strings.EqualFold("https://"+hostOnly(r.Host), twin) {
		return twin
	}
	return s.Config.AppURL
}

// knownResource is whether a client's resource parameter names /mcp at
// APP_URL or at its twin.
func (s *Server) knownResource(res string) bool {
	res = strings.TrimRight(res, "/")
	if twin := web.Twin(s.Config.AppURL); twin != "" && strings.EqualFold(res, twin+mcpPath) {
		return true
	}
	return res == s.Config.AppURL+mcpPath
}

func hostOnly(host string) string {
	if h, _, err := net.SplitHostPort(host); err == nil {
		return h
	}
	return host
}

func (s *Server) oauthRoutes(mux *http.ServeMux) {
	// No cookie reaches any of these, so any site may call them: a
	// browser-based client signs in and calls /mcp as a native one does.
	open := func(method, pattern string, h http.Handler) {
		mux.Handle(method+" "+pattern, anyOrigin(h))
		mux.Handle("OPTIONS "+pattern, anyOrigin(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })))
	}
	open("GET", "/.well-known/oauth-protected-resource", s.route(s.protectedResource, false))
	open("GET", "/.well-known/oauth-protected-resource/mcp", s.route(s.protectedResource, false))
	open("GET", "/.well-known/oauth-authorization-server", s.route(s.authorizationServer, false))
	open("POST", "/oauth/register", s.route(s.registerClient, false))
	open("POST", "/oauth/token", s.route(s.oauthToken, false))
	open("POST", mcpPath, s.mcpHandler(mux))
	mux.HandleFunc("GET "+mcpPath, s.mcpOther)
	mux.HandleFunc("DELETE "+mcpPath, s.mcpOther)
	// The consent page's own calls, a signed-in person's.
	mux.HandleFunc("GET /api/oauth/request", s.route(s.oauthRequest, false))
	mux.HandleFunc("POST /api/oauth/authorize", s.route(s.oauthAuthorize, true))
}

// anyOrigin lets a page on any site read the answer. Safe only where no
// cookie is read: what a request carries is its own Bearer or nothing.
func anyOrigin(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id")
		w.Header().Set("Access-Control-Expose-Headers", "WWW-Authenticate, Mcp-Session-Id")
		w.Header().Set("Access-Control-Max-Age", "600")
		h.ServeHTTP(w, r)
	})
}

// protectedResource is RFC 9728's document for /mcp.
func (s *Server) protectedResource(w http.ResponseWriter, r *http.Request) error {
	writeJSON(w, http.StatusOK, map[string]any{
		"resource":                 s.mcpOrigin(r) + mcpPath,
		"authorization_servers":    []string{s.Config.AppURL},
		"scopes_supported":         []string{scopeRead, scopeWrite},
		"bearer_methods_supported": []string{"header"},
		"resource_name":            "DSH Teamwork",
	})
	return nil
}

// authorizationServer is RFC 8414's document.
func (s *Server) authorizationServer(w http.ResponseWriter, _ *http.Request) error {
	base := s.Config.AppURL
	writeJSON(w, http.StatusOK, map[string]any{
		"issuer":                                         base,
		"authorization_endpoint":                         base + "/oauth/authorize",
		"token_endpoint":                                 base + "/oauth/token",
		"registration_endpoint":                          base + "/oauth/register",
		"scopes_supported":                               []string{scopeRead, scopeWrite},
		"response_types_supported":                       []string{"code"},
		"grant_types_supported":                          []string{"authorization_code", "refresh_token"},
		"code_challenge_methods_supported":               []string{"S256"},
		"token_endpoint_auth_methods_supported":          []string{"none"},
		"client_id_metadata_document_supported":          true,
		"authorization_response_iss_parameter_supported": true,
	})
	return nil
}

// oauthError is an OAuth endpoint's refusal, in RFC 6749's shape rather
// than the API's.
func oauthError(w http.ResponseWriter, status int, code string) error {
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, status, map[string]string{"error": code})
	return nil
}

// registerClient is RFC 7591 dynamic registration, for a client that has no
// metadata document of its own.
func (s *Server) registerClient(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		ClientName              string   `json:"client_name"`
		RedirectURIs            []string `json:"redirect_uris"`
		TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&in); err != nil {
		return oauthError(w, http.StatusBadRequest, "invalid_client_metadata")
	}
	if len(in.RedirectURIs) == 0 || len(in.RedirectURIs) > maxRedirectURIs {
		return oauthError(w, http.StatusBadRequest, "invalid_redirect_uri")
	}
	for _, u := range in.RedirectURIs {
		if !validRedirect(u) {
			return oauthError(w, http.StatusBadRequest, "invalid_redirect_uri")
		}
	}
	if in.TokenEndpointAuthMethod != "" && in.TokenEndpointAuthMethod != "none" {
		return oauthError(w, http.StatusBadRequest, "invalid_client_metadata")
	}
	name := clientName(in.ClientName, "MCP client")
	c, err := s.Auth.RegisterClient(r.Context(), name, in.RedirectURIs)
	if err != nil {
		return err
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusCreated, map[string]any{
		"client_id":                  c.ID,
		"client_id_issued_at":        c.CreatedAt.Unix(),
		"client_name":                c.Name,
		"redirect_uris":              c.RedirectUris,
		"token_endpoint_auth_method": "none",
		"grant_types":                []string{"authorization_code", "refresh_token"},
		"response_types":             []string{"code"},
	})
	return nil
}

// clientName is a client's self-chosen name, cleaned and cut to fit the
// devices page.
func clientName(name, fallback string) string {
	name, _ = wire.DeviceName(name)
	if name == "" {
		return fallback
	}
	if utf8.RuneCountInString(name) > wire.MaxDevice {
		name = string([]rune(name)[:wire.MaxDevice])
	}
	return name
}

// validRedirect is an address a code may be sent to: https, plain http only
// to loopback (RFC 8252 §7.3), or an app's own scheme (§7.1). Never one a
// browser would run or read locally.
func validRedirect(raw string) bool {
	if len(raw) > maxRedirectURI {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || u.Fragment != "" || u.User != nil || u.Scheme == "" || u.Opaque != "" {
		return false
	}
	switch strings.ToLower(u.Scheme) {
	case "https":
		return u.Host != ""
	case "http":
		return loopback(u.Hostname())
	case "javascript", "data", "file", "vbscript", "blob", "about", "ws", "wss", "ftp":
		return false
	}
	return true
}

// redirectMatches is whether asked is one of the registered addresses:
// exactly, or for loopback on any port, as a native client's listener
// takes whatever port is free (RFC 8252 §7.3).
func redirectMatches(registered []string, asked string) bool {
	a, err := url.Parse(asked)
	if err != nil {
		return false
	}
	for _, r := range registered {
		if r == asked {
			return true
		}
		u, err := url.Parse(r)
		if err == nil && u.Scheme == "http" && a.Scheme == "http" && loopback(u.Hostname()) && u.Hostname() == a.Hostname() &&
			u.Path == a.Path && u.RawQuery == a.RawQuery {
			return true
		}
	}
	return false
}

// oauthClient is a client as the consent page names it.
type oauthClient struct {
	ID, Name  string
	Redirects []string
	// Document is a client that identified itself by a metadata document,
	// whose host the consent page shows.
	Document bool
}

// lookupClient is the client an authorization request names, or nil when
// it names none this server can know.
func (s *Server) lookupClient(ctx context.Context, id string) (*oauthClient, error) {
	if strings.HasPrefix(id, "https://") {
		return s.fetchClientDocument(ctx, id)
	}
	if id == "" || len(id) > 32 {
		return nil, nil
	}
	c, err := s.Auth.RegisteredClient(ctx, id)
	if err != nil || c == nil {
		return nil, err
	}
	return &oauthClient{ID: c.ID, Name: c.Name, Redirects: c.RedirectUris}, nil
}

// fetchClientDocument reads a client ID metadata document: an https URL
// with a path, fetched under the same network rule as a provider's address
// (ADR 0006), small, quick and never redirected, whose client_id is itself.
func (s *Server) fetchClientDocument(ctx context.Context, id string) (*oauthClient, error) {
	u, err := url.Parse(id)
	if err != nil || len(id) > maxClientID || u.Scheme != "https" || u.User != nil || u.Fragment != "" || u.Path == "" || u.Path == "/" {
		return nil, nil
	}
	if s.Team == nil || s.Team.Network == nil || s.Team.Network.Check(ctx, u) != nil {
		return nil, nil
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, id, nil)
	if err != nil {
		return nil, nil
	}
	req.Header.Set("Accept", "application/json")
	res, err := s.Team.Network.Client().Do(req)
	if err != nil {
		return nil, nil
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, nil
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, maxClientDocument+1))
	if err != nil || len(body) > maxClientDocument {
		return nil, nil
	}
	var doc struct {
		ClientID                          string   `json:"client_id"`
		ClientName                        string   `json:"client_name"`
		RedirectURIs                      []string `json:"redirect_uris"`
		TokenEndpointAuthMethod           string   `json:"token_endpoint_auth_method"`
		TokenEndpointAuthMethodsSupported []string `json:"token_endpoint_auth_methods_supported"`
	}
	if json.Unmarshal(body, &doc) != nil || doc.ClientID != id || len(doc.RedirectURIs) == 0 || len(doc.RedirectURIs) > maxRedirectURIs ||
		!publicClient(doc.TokenEndpointAuthMethod, doc.TokenEndpointAuthMethodsSupported) {
		return nil, nil
	}
	for _, r := range doc.RedirectURIs {
		if !validRedirect(r) {
			return nil, nil
		}
	}
	return &oauthClient{ID: id, Name: clientName(doc.ClientName, u.Hostname()), Redirects: doc.RedirectURIs, Document: true}, nil
}

// publicClient reports whether a metadata document's client can call the
// token endpoint with no secret, the one way it accepts. ChatGPT's document
// prefers private_key_jwt but lists none among the methods it supports, and
// follows the server's metadata, which offers none alone.
func publicClient(method string, supported []string) bool {
	return method == "" || method == "none" || slices.Contains(supported, "none")
}

// assertionSubject is the sub of a client_assertion JWT, read without its
// signature checked: a client that prefers private_key_jwt may send one in
// place of client_id. The name is all it is trusted for; the code's PKCE
// verifier, or the refresh token, is still what proves the caller.
func assertionSubject(assertion string) string {
	parts := strings.Split(assertion, ".")
	if len(parts) != 3 {
		return ""
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return ""
	}
	var claims struct {
		Sub string `json:"sub"`
	}
	if json.Unmarshal(payload, &claims) != nil {
		return ""
	}
	return claims.Sub
}

// authRequest is an authorization request, read and checked.
type authRequest struct {
	client      *oauthClient
	redirectURI string
	challenge   string
	state       string
	// access is the most the client asked for: AccessWrite unless it asked
	// for teamwork:read alone.
	access string
}

// readAuthRequest checks an authorization request's query. A request whose
// client or address is wrong is refused in the page, never sent anywhere.
func (s *Server) readAuthRequest(ctx context.Context, raw string) (*authRequest, error) {
	q, err := url.ParseQuery(raw)
	if err != nil {
		return nil, wire.E(http.StatusBadRequest, "invalid_request")
	}
	c, err := s.lookupClient(ctx, q.Get("client_id"))
	if err != nil {
		return nil, err
	}
	if c == nil {
		return nil, wire.E(http.StatusBadRequest, "invalid_client")
	}
	redirect := q.Get("redirect_uri")
	if redirect == "" && len(c.Redirects) == 1 {
		redirect = c.Redirects[0]
	}
	if !redirectMatches(c.Redirects, redirect) {
		return nil, wire.E(http.StatusBadRequest, "invalid_redirect")
	}
	if q.Get("response_type") != "code" || q.Get("code_challenge_method") != "S256" || !wire.PluginChallenge.MatchString(q.Get("code_challenge")) {
		return nil, wire.E(http.StatusBadRequest, "invalid_request")
	}
	if res := q.Get("resource"); res != "" && !s.knownResource(res) {
		return nil, wire.E(http.StatusBadRequest, "invalid_target")
	}
	access, scopes := auth.AccessWrite, strings.Fields(q.Get("scope"))
	for _, sc := range scopes {
		if sc == scopeRead {
			access = auth.AccessRead
		}
	}
	for _, sc := range scopes {
		if sc == scopeWrite {
			access = auth.AccessWrite
		}
	}
	return &authRequest{client: c, redirectURI: redirect, challenge: q.Get("code_challenge"), state: q.Get("state"), access: access}, nil
}

// OAuthRequestView is GET /api/oauth/request: what the consent page shows.
type OAuthRequestView struct {
	Client struct {
		Name string  `json:"name"`
		Host *string `json:"host"`
	} `json:"client"`
	RedirectHost string `json:"redirectHost"`
	Access       string `json:"access"`
}

func (s *Server) oauthRequest(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if c.bearer {
		return errUnauthorized
	}
	req, err := s.readAuthRequest(r.Context(), r.URL.Query().Get("query"))
	if err != nil {
		return err
	}
	var v OAuthRequestView
	v.Client.Name, v.Access = req.client.Name, req.access
	if req.client.Document {
		u, _ := url.Parse(req.client.ID)
		host := u.Hostname()
		v.Client.Host = &host
	}
	if u, err := url.Parse(req.redirectURI); err == nil {
		v.RedirectHost = u.Host
		if v.RedirectHost == "" {
			v.RedirectHost = u.Scheme + ":"
		}
	}
	noStore(w)
	writeJSON(w, http.StatusOK, v)
	return nil
}

// oauthAuthorize is the person's answer on the consent page. Allowed, it
// records the grant and answers where to send the code; denied, where to
// send the refusal.
func (s *Server) oauthAuthorize(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if c.bearer {
		return errUnauthorized
	}
	var in struct {
		Query   string   `json:"query"`
		Approve bool     `json:"approve"`
		Access  string   `json:"access"`
		Teams   []string `json:"teams"`
	}
	if err := decode(r, &in); err != nil {
		return err
	}
	req, err := s.readAuthRequest(r.Context(), in.Query)
	if err != nil {
		return err
	}
	back, _ := url.Parse(req.redirectURI)
	q := back.Query()
	if req.state != "" {
		q.Set("state", req.state)
	}
	q.Set("iss", s.Config.AppURL)
	if !in.Approve {
		q.Set("error", "access_denied")
	} else {
		if in.Access == auth.AccessWrite && req.access != auth.AccessWrite {
			return wire.E(http.StatusBadRequest, wire.InvalidScope)
		}
		scope, err := s.grantScope(r.Context(), c.user.ID, in.Access, in.Teams)
		if err != nil {
			return err
		}
		code, err := s.Auth.StartMCPGrant(r.Context(), c.user, c.via, req.client.ID, req.client.Name, req.challenge, req.redirectURI, scope)
		if err != nil {
			return err
		}
		q.Set("code", code)
	}
	back.RawQuery = q.Encode()
	noStore(w)
	writeJSON(w, http.StatusOK, map[string]string{"redirect": back.String()})
	return nil
}

// grantScope is what a person lets an agent's sign-in reach (ADR 0108):
// write unless read is asked, and every team unless some are listed, each
// one the person is in.
func (s *Server) grantScope(ctx context.Context, userID, access string, teams []string) (auth.Scope, error) {
	if access == "" {
		access = auth.AccessWrite
	}
	scope := auth.Scope{Access: access, Listed: len(teams) > 0, Teams: teams}
	if !scope.Valid() {
		return auth.Scope{}, wire.E(http.StatusBadRequest, wire.InvalidScope)
	}
	if scope.Listed {
		n, err := s.Auth.DB.Membership.Query().Where(membership.UserID(userID), membership.TeamIDIn(teams...)).Count(ctx)
		if err != nil {
			return auth.Scope{}, err
		}
		if n != len(teams) {
			return auth.Scope{}, wire.E(http.StatusBadRequest, wire.InvalidScope)
		}
	}
	return scope, nil
}

// oauthToken is the token endpoint: a code and its verifier, or a refresh
// token, for an access token and a new refresh token.
func (s *Server) oauthToken(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := r.ParseForm(); err != nil {
		return oauthError(w, http.StatusBadRequest, "invalid_request")
	}
	f := r.PostForm
	clientID := f.Get("client_id")
	if a := f.Get("client_assertion"); a != "" {
		sub := assertionSubject(a)
		if sub == "" || (clientID != "" && clientID != sub) {
			return oauthError(w, http.StatusUnauthorized, "invalid_client")
		}
		clientID = sub
	}
	if clientID == "" {
		return oauthError(w, http.StatusUnauthorized, "invalid_client")
	}
	if res := f.Get("resource"); res != "" && !s.knownResource(res) {
		return oauthError(w, http.StatusBadRequest, "invalid_target")
	}
	var (
		t   auth.MCPTokens
		err error
	)
	switch f.Get("grant_type") {
	case "authorization_code":
		t, err = s.Auth.RedeemMCPCode(r.Context(), f.Get("code"), f.Get("code_verifier"), clientID, f.Get("redirect_uri"))
	case "refresh_token":
		t, err = s.Auth.RefreshMCP(r.Context(), f.Get("refresh_token"), clientID)
	default:
		return oauthError(w, http.StatusBadRequest, "unsupported_grant_type")
	}
	if errors.Is(err, auth.ErrInvalidGrant) {
		return oauthError(w, http.StatusBadRequest, "invalid_grant")
	}
	if err != nil {
		return err
	}
	scope := scopeRead
	if t.Scope.Access == auth.AccessWrite {
		scope += " " + scopeWrite
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Pragma", "no-cache")
	writeJSON(w, http.StatusOK, map[string]any{
		"access_token":  t.Access,
		"token_type":    "Bearer",
		"expires_in":    int(t.ExpiresIn.Seconds()),
		"refresh_token": t.Refresh,
		"scope":         scope,
	})
	return nil
}
