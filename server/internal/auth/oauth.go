package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/plugingrant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// An MCP client signs in by OAuth 2.1 (ADR 0108): its person consents in
// the browser, which records a grant (client ClientMCP) and sends the client
// a code; the code and its PKCE verifier buy an access token, which is a
// Bearer like the CLI's naming that grant, and a refresh token, kept as a
// hash on the grant and replaced on every use. The grant lapses, renews and
// is revoked as every other (ADR 0060).

// OAuthCode is the purpose of an MCP client's authorization code.
const OAuthCode Purpose = "dsh-teamwork.oauth-code"

// MCPAccessTTL is how long an MCP client's access token lives; it refreshes.
const MCPAccessTTL = time.Hour

// ErrInvalidGrant is a code, verifier or refresh token that does not open:
// wrong, expired, already used, revoked, or another client's (RFC 6749
// invalid_grant).
var ErrInvalidGrant = errors.New("invalid_grant")

// MCPTokens is what a token request answers.
type MCPTokens struct {
	Access, Refresh string
	ExpiresIn       time.Duration
	Scope           Scope
}

// StartMCPGrant records an MCP client's grant once its person consents, and
// seals the two-minute code that redeems it, bound to the client's PKCE
// challenge and the address the code goes back to. The grant opens nothing
// until the code is redeemed. Not while an admin-set password is unchanged.
func (s *Service) StartMCPGrant(ctx context.Context, user *ent.User, via, clientID, clientName, challenge, redirectURI string, scope Scope) (string, error) {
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
	g, err := s.createGrant(ctx, user.ID, via, ClientMCP, clientName, &clientID, scope)
	if err != nil {
		return "", err
	}
	code, _, err := s.Sealer.Seal(OAuthCode, Claims{Sub: user.ID, Via: via, Grant: g.ID, Challenge: challenge, Next: redirectURI}, HandoffTTL)
	return code, err
}

// RedeemMCPCode trades a code, its verifier, the client it was issued to and
// the address it was sent to, when the client names it, for the grant's first tokens. A code redeems
// once: the grant takes its first refresh hash only while it has none.
func (s *Service) RedeemMCPCode(ctx context.Context, code, verifier, clientID, redirectURI string) (MCPTokens, error) {
	c, err := s.Sealer.Open(OAuthCode, code)
	if err != nil || !wire.ValidVerifier(verifier) || c.Grant == "" ||
		subtle.ConstantTimeCompare([]byte(c.Challenge), []byte(ChallengeOf(verifier))) != 1 || (redirectURI != "" && c.Next != redirectURI) {
		return MCPTokens{}, ErrInvalidGrant
	}
	refresh, hash := newRefresh()
	now := s.now()
	n, err := s.DB.PluginGrant.Update().
		Where(plugingrant.ID(c.Grant), plugingrant.UserID(c.Sub), plugingrant.Client(ClientMCP), plugingrant.OauthClient(clientID), plugingrant.RefreshHashIsNil()).
		SetRefreshHash(hash).SetUsedAt(now).Save(ctx)
	if err != nil {
		return MCPTokens{}, err
	}
	if n == 0 {
		return MCPTokens{}, ErrInvalidGrant
	}
	return s.mcpTokens(ctx, c.Grant, refresh)
}

// RefreshMCP trades a refresh token for new tokens, replacing it: the one
// sent opens nothing afterwards. The grant must still open, and belong to
// the client asking.
func (s *Service) RefreshMCP(ctx context.Context, refresh, clientID string) (MCPTokens, error) {
	if len(refresh) != 43 {
		return MCPTokens{}, ErrInvalidGrant
	}
	old := hashRefresh(refresh)
	now := s.now()
	g, err := s.DB.PluginGrant.Query().Where(plugingrant.RefreshHash(old), plugingrant.Client(ClientMCP), plugingrant.OauthClient(clientID)).Only(ctx)
	if ent.IsNotFound(err) {
		return MCPTokens{}, ErrInvalidGrant
	}
	if err != nil {
		return MCPTokens{}, err
	}
	if !now.Before(g.UsedAt.Add(GrantIdle)) || !now.Before(g.CreatedAt.Add(GrantMaxTTL)) {
		return MCPTokens{}, ErrInvalidGrant
	}
	next, hash := newRefresh()
	n, err := s.DB.PluginGrant.Update().Where(plugingrant.ID(g.ID), plugingrant.RefreshHash(old)).SetRefreshHash(hash).SetUsedAt(now).Save(ctx)
	if err != nil {
		return MCPTokens{}, err
	}
	if n == 0 {
		return MCPTokens{}, ErrInvalidGrant
	}
	return s.mcpTokens(ctx, g.ID, next)
}

// mcpTokens seals an access token for a grant that now opens.
func (s *Service) mcpTokens(ctx context.Context, grantID, refresh string) (MCPTokens, error) {
	g, err := s.DB.PluginGrant.Get(ctx, grantID)
	if err != nil {
		return MCPTokens{}, err
	}
	scope, err := s.scopeOf(ctx, g)
	if err != nil {
		return MCPTokens{}, err
	}
	ttl := MCPAccessTTL
	if left := g.CreatedAt.Add(GrantMaxTTL).Sub(s.now()); left < ttl {
		ttl = left
	}
	access, _, err := s.Sealer.Seal(PluginBearer, Claims{Sub: g.UserID, Via: g.Via, Grant: g.ID, Client: ClientMCP}, ttl)
	if err != nil {
		return MCPTokens{}, err
	}
	return MCPTokens{Access: access, Refresh: refresh, ExpiresIn: ttl, Scope: scope}, nil
}

// Registrations are counted for the whole instance: dynamic registration
// is open to anyone, and each one is a row.
const (
	MaxRegistrations   = 100
	RegistrationWindow = time.Hour
)

// RegisterClient records a client that registered itself (RFC 7591). Its
// id is the row's; it has no secret, as every client here is public.
func (s *Service) RegisterClient(ctx context.Context, name string, redirectURIs []string) (*ent.OAuthClient, error) {
	ok, err := s.claim(ctx, "oauth-register", MaxRegistrations, RegistrationWindow)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, wire.E(http.StatusTooManyRequests, wire.TooManyAttempts)
	}
	return s.DB.OAuthClient.Create().SetName(name).SetRedirectUris(redirectURIs).Save(ctx)
}

// RegisteredClient is a client that registered itself, or nil.
func (s *Service) RegisteredClient(ctx context.Context, id string) (*ent.OAuthClient, error) {
	c, err := s.DB.OAuthClient.Get(ctx, id)
	if ent.IsNotFound(err) {
		return nil, nil
	}
	return c, err
}

// newRefresh is a refresh token, 32 random bytes in base64url, and its hash.
func newRefresh() (token, hash string) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	token = base64.RawURLEncoding.EncodeToString(b)
	return token, hashRefresh(token)
}

func hashRefresh(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
