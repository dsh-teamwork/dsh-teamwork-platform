package auth

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/markbates/goth"
	"github.com/markbates/goth/providers/google"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// GoogleCallbackPath is where Google returns to: the path the Node server's
// Auth.js used, so an OAuth client registered for it keeps working.
const GoogleCallbackPath = "/api/auth/callback/google"

// Google is the Google door, through goth (ADR 0014). It is a door only where
// AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET are set.
type Google struct {
	provider *google.Provider
	client   *http.Client
}

// NewGoogle is the door for an OAuth client; client is the HTTP client for
// Google's endpoints, http.DefaultClient's transport when nil.
func NewGoogle(clientID, secret, appURL string, client *http.Client) *Google {
	p := google.New(clientID, secret, appURL+GoogleCallbackPath, "openid", "email", "profile")
	p.HTTPClient = client
	p.SetPrompt("select_account")
	if client == nil {
		client = &http.Client{}
	}
	return &Google{provider: p, client: client}
}

// AuthURL is where to send the browser, carrying state.
func (g *Google) AuthURL(state string) (string, error) {
	sess, err := g.provider.BeginAuth(state)
	if err != nil {
		return "", err
	}
	return sess.GetAuthURL()
}

// errUnverified is a Google account whose email Google has not verified: it
// would let anybody claim an account by email alone.
var errUnverified = errors.New("google: email not verified")

// Proof trades the code Google returned for what it proves: its user id, and
// the email it verified. An unverified email signs nobody in.
func (g *Google) Proof(ctx context.Context, query url.Values) (Proof, error) {
	sess := &google.Session{}
	if _, err := sess.Authorize(g.provider, goth.Params(query)); err != nil {
		return Proof{}, err
	}
	u, err := g.provider.FetchUser(sess)
	if err != nil {
		return Proof{}, err
	}
	verified, _ := u.RawData["verified_email"].(bool)
	email, ok := wire.Email(u.Email)
	if !verified || !ok || u.UserID == "" {
		return Proof{}, errUnverified
	}
	p := Proof{Provider: "google", Subject: u.UserID, Email: &email, MailboxVerified: true}
	if u.Name != "" {
		p.Name = &u.Name
	}
	if u.AvatarURL != "" {
		p.Image = &u.AvatarURL
	}
	return p, nil
}

// IsUnverified is whether err is a Google account with no verified email.
func IsUnverified(err error) bool { return errors.Is(err, errUnverified) }

// PictureMaxBytes is the most of a Google picture read; the avatar store
// refuses anything larger (team.AvatarMaxBytes).
const PictureMaxBytes = 512 << 10

// pictureSize is the size Google's picture addresses end with ("=s96-c").
var pictureSize = regexp.MustCompile(`=s\d+(-c)?$`)

// pictureAddress is address when it is a picture on Google's own image host,
// asked for at the size an avatar is kept; anything else is no address.
func pictureAddress(address string) (string, bool) {
	u, err := url.Parse(address)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Port() != "" ||
		!strings.HasSuffix(u.Hostname(), ".googleusercontent.com") {
		return "", false
	}
	if pictureSize.MatchString(u.Path) {
		u.Path = pictureSize.ReplaceAllString(u.Path, "=s512-c")
		u.RawPath = ""
	}
	return u.String(), true
}

// Picture is the profile picture Google named at sign-in, so the server can
// keep its own copy and no client loads it from Google (ADR 0087). Only
// Google's image host is fetched, redirects included, within five seconds and
// PictureMaxBytes.
func (g *Google) Picture(ctx context.Context, address string) ([]byte, error) {
	to, ok := pictureAddress(address)
	if !ok {
		return nil, fmt.Errorf("google: %q is not a Google picture", address)
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, to, nil)
	if err != nil {
		return nil, err
	}
	client := *g.client
	client.CheckRedirect = func(r *http.Request, via []*http.Request) error {
		if _, ok := pictureAddress(r.URL.String()); !ok || len(via) > 3 {
			return fmt.Errorf("google: picture redirected away")
		}
		return nil
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("google: picture answered %d", res.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(res.Body, PictureMaxBytes+1))
	if err != nil {
		return nil, err
	}
	if len(b) > PictureMaxBytes {
		return nil, fmt.Errorf("google: picture larger than %d bytes", PictureMaxBytes)
	}
	return b, nil
}
