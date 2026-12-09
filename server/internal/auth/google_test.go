package auth_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/identity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// toStub sends Google's hosts to the stub, keeping the path.
type toStub struct{ stub *url.URL }

func (s toStub) RoundTrip(r *http.Request) (*http.Response, error) {
	switch r.URL.Host {
	case "oauth2.googleapis.com", "accounts.google.com", "www.googleapis.com", "lh3.googleusercontent.com":
		r = r.Clone(r.Context())
		r.URL.Scheme, r.URL.Host, r.Host = s.stub.Scheme, s.stub.Host, s.stub.Host
	}
	return http.DefaultTransport.RoundTrip(r)
}

// stubGoogle answers the token and userinfo endpoints with userinfo.
func stubGoogle(t *testing.T, userinfo map[string]any) *auth.Google {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/token":
			json.NewEncoder(w).Encode(map[string]any{"access_token": "stub-access", "token_type": "Bearer", "expires_in": 3600})
		case r.Method == http.MethodGet && r.URL.Path == "/oauth2/v2/userinfo":
			if r.URL.Query().Get("access_token") != "stub-access" {
				http.Error(w, "{}", http.StatusUnauthorized)
				return
			}
			json.NewEncoder(w).Encode(userinfo)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	u, _ := url.Parse(srv.URL)
	return auth.NewGoogle("client-id", "client-secret", "https://teamwork.example", &http.Client{Transport: toStub{u}})
}

func googleUser(id, email string, verified bool) map[string]any {
	return map[string]any{"id": id, "email": email, "verified_email": verified, "name": "Ada", "picture": "https://example.test/a.png"}
}

func TestGoogleAuthURL(t *testing.T) {
	g := stubGoogle(t, nil)
	raw, err := g.AuthURL("the-state")
	if err != nil {
		t.Fatal(err)
	}
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	if q.Get("state") != "the-state" || q.Get("redirect_uri") != "https://teamwork.example"+auth.GoogleCallbackPath {
		t.Fatalf("auth URL %s", raw)
	}
}

func TestGoogleProof(t *testing.T) {
	ctx := context.Background()
	code := url.Values{"code": {"stub-code"}, "state": {"s"}}

	p, err := stubGoogle(t, googleUser("g-1", "Ada@Example.test", true)).Proof(ctx, code)
	if err != nil {
		t.Fatal(err)
	}
	if p.Provider != "google" || p.Subject != "g-1" || !p.MailboxVerified || p.Email == nil || *p.Email != "ada@example.test" {
		t.Fatalf("proof %+v", p)
	}

	_, err = stubGoogle(t, googleUser("g-2", "eve@example.test", false)).Proof(ctx, code)
	if !auth.IsUnverified(err) {
		t.Fatalf("an unverified email: %v", err)
	}
}

func googleProof(id, email string) auth.Proof {
	return auth.Proof{Provider: "google", Subject: id, Email: &email}
}

// Google and an emailed code for one verified address are one account.
func TestGoogleJoinsTheEmailAccount(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		existing, err := ensureUser(ctx, d.Client, "ada@example.test")
		if err != nil {
			t.Fatal(err)
		}
		proof := googleProof("g-1", "ada@example.test")
		proof.RegistrationLocale = "en"
		u, created, err := auth.Account(ctx, d.Client, proof)
		if err != nil || created || u.ID != existing.ID || u.Locale != nil {
			t.Fatalf("joined %v created=%v err=%v, want %s", u, created, err, existing.ID)
		}

		u, created, err = auth.Account(ctx, d.Client, googleProof("g-2", "new@example.test"))
		if err != nil || !created {
			t.Fatalf("new address: created=%v err=%v", created, err)
		}
		n, err := d.Client.Identity.Query().Where(identity.Provider("google"), identity.Subject("g-2"), identity.UserID(u.ID)).Count(ctx)
		if err != nil || n != 1 {
			t.Fatalf("google identity rows: %d %v", n, err)
		}
	})
}

func TestConcurrentFirstGoogleSignIn(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		const racers = 8
		type result struct {
			id      string
			created bool
			err     error
		}
		results := make([]result, racers)
		var wg sync.WaitGroup
		for i := range racers {
			wg.Add(1)
			go func() {
				defer wg.Done()
				u, created, err := auth.Account(ctx, d.Client, googleProof("g-race", "race@example.test"))
				results[i] = result{created: created, err: err}
				if u != nil {
					results[i].id = u.ID
				}
			}()
		}
		wg.Wait()
		createdCount, id := 0, ""
		for i, r := range results {
			if r.err != nil {
				t.Errorf("racer %d: %v", i, r.err)
				continue
			}
			if r.created {
				createdCount++
			}
			if id == "" {
				id = r.id
			}
			if r.id != id {
				t.Errorf("racer %d signed in to %s, another to %s", i, r.id, id)
			}
		}
		users, err := d.Client.User.Query().Where(user.Email("race@example.test")).Count(ctx)
		if err != nil || users != 1 || createdCount != 1 {
			t.Fatalf("users %d (err %v), created=true %d times; want 1 and 1", users, err, createdCount)
		}
	})
}

// A long Google display name does not stop its owner signing in: the name is
// cut to what the profile holds. Google's picture address is never kept as
// the account's picture; the sign-in route keeps a copy instead (ADR 0087).
func TestLongGoogleProfileStillSignsIn(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		email := "long@example.test"
		name := strings.Repeat("\u540d", 120) // a CJK character, three bytes in UTF-8
		image := "https://example.test/" + strings.Repeat("p", 3000)
		u, created, err := auth.Account(context.Background(), d.Client, auth.Proof{Provider: "google", Subject: "g-long", Email: &email, Name: &name, Image: &image})
		if err != nil || !created {
			t.Fatalf("created %v: %v", created, err)
		}
		if u.Name == nil || len([]rune(*u.Name)) != 80 || u.Image != nil {
			t.Fatalf("name %v, image %v", u.Name, u.Image)
		}
	})
}

// Google's picture is read from Google's image host alone, at the size an
// avatar is kept, and within the avatar store's limit.
func TestGooglePicture(t *testing.T) {
	picture := []byte("\x89PNG\r\n\x1a\n picture")
	var asked []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		asked = append(asked, r.URL.Path)
		switch r.URL.Path {
		case "/a/ada=s512-c":
			w.Write(picture)
		case "/a/big=s512-c":
			w.Write(make([]byte, auth.PictureMaxBytes+1))
		case "/a/away=s512-c":
			http.Redirect(w, r, "https://example.test/elsewhere.png", http.StatusFound)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	u, _ := url.Parse(srv.URL)
	g := auth.NewGoogle("client-id", "client-secret", "https://teamwork.example", &http.Client{Transport: toStub{u}})
	ctx := context.Background()

	got, err := g.Picture(ctx, "https://lh3.googleusercontent.com/a/ada=s96-c")
	if err != nil || string(got) != string(picture) || asked[0] != "/a/ada=s512-c" {
		t.Fatalf("picture %q, %v, asked %v", got, err, asked)
	}
	for name, address := range map[string]string{
		"another host":     "https://example.test/a/ada=s96-c",
		"a lookalike host": "https://googleusercontent.com.example.test/a/ada=s96-c",
		"plain http":       "http://lh3.googleusercontent.com/a/ada=s96-c",
		"too large":        "https://lh3.googleusercontent.com/a/big=s96-c",
		"redirected away":  "https://lh3.googleusercontent.com/a/away=s96-c",
		"missing":          "https://lh3.googleusercontent.com/a/none=s96-c",
	} {
		if _, err := g.Picture(ctx, address); err == nil {
			t.Errorf("%s: read", name)
		}
	}
}
