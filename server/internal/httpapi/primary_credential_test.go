package httpapi_test

import (
	"context"
	"net/http/httptest"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/config"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/httpapi"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestPrimaryCredentialSession(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		account, err := d.Client.User.Create().Save(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		for _, tc := range []struct {
			name, role, origin, bearer, account string
			allowed                             bool
		}{
			{"member", "user", "https://members.example", "", account.ID, true},
			{"operator", "manage", "https://members.example", "", account.ID, false},
			{"foreign origin", "user", "https://foreign.example", "", account.ID, false},
			{"missing origin", "user", "", "", account.ID, false},
			{"bearer", "user", "https://members.example", "Bearer untrusted", account.ID, false},
			{"unknown account", "user", "https://members.example", "", "missing", false},
		} {
			t.Run(tc.name, func(t *testing.T) {
				srv := &httpapi.Server{Config: config.Config{AppURL: "https://members.example", ServiceRole: tc.role}, Auth: &auth.Service{DB: d.Client, Sealer: auth.NewSealer(secret, nil)}}
				req := httptest.NewRequest("POST", "https://members.example/credential", nil)
				req.Header.Set("Origin", tc.origin)
				req.Header.Set("Authorization", tc.bearer)
				response := httptest.NewRecorder()
				err := srv.AuthenticateMember(response, req, tc.account)
				if (err == nil) != tc.allowed {
					t.Fatalf("allowed=%v, error=%v", tc.allowed, err)
				}
				if !tc.allowed {
					if len(response.Result().Cookies()) != 0 {
						t.Fatal("refused authentication wrote cookies")
					}
					return
				}
				var found bool
				for _, cookie := range response.Result().Cookies() {
					if cookie.MaxAge <= 0 {
						continue
					}
					claims, err := srv.Auth.Sealer.Open(auth.Session, cookie.Value)
					if err != nil {
						t.Fatal(err)
					}
					if claims.Sub != account.ID || claims.Via != "passkey" {
						t.Fatal("incorrect session identity")
					}
					if !cookie.HttpOnly || !cookie.Secure {
						t.Fatal("insecure session cookie")
					}
					found = true
				}
				if !found {
					t.Fatal("no session issued")
				}
			})
		}
	})
}
