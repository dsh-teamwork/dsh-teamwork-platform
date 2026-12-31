package httpapi_test

import (
	"context"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/config"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/httpapi"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// homes is a console build whose home pages say which they are.
func homes() fstest.MapFS {
	b := fstest.MapFS{"index.html": {Data: []byte(`<html lang="en"><head></head><body>spa</body></html>`)}}
	for _, name := range []string{"home.en", "home.en.signed-in", "home.zh-CN", "home.zh-CN.signed-in"} {
		b["public/"+name+".html"] = &fstest.MapFile{Data: []byte("<html><head></head><body>" + name + "</body></html>")}
	}
	return b
}

func (b *browser) home(path, acceptLanguage string) string {
	r := do(b.e.t, b.client, "GET", b.e.url+path, nil, map[string]string{"Accept-Language": acceptLanguage})
	return strings.TrimSuffix(strings.TrimPrefix(string(r.body), "<html><head></head><body>"), "</body></html>")
}

func (b *browser) cookie(name string) string {
	u, _ := url.Parse(b.e.url)
	for _, c := range b.client.Jar.Cookies(u) {
		if c.Name == name {
			return c.Value
		}
	}
	return ""
}

func TestHomeAndTheLocale(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{web: homes()})

		t.Run("signed out: the cookie overrides browser language", func(t *testing.T) {
			b := e.browser()
			if got := b.home("/en/", "zh-CN,en;q=0.5"); got != "home.en" {
				t.Fatalf("%s", got)
			}
			if r := b.post("/api/locale", map[string]string{"locale": "en"}); r.status != http.StatusNoContent {
				t.Fatalf("%d %s", r.status, r.body)
			}
			if b.cookie("locale") != "en" {
				t.Fatal("no locale cookie")
			}
			if got := b.home("/", "zh-CN"); got != "home.en" {
				t.Fatalf("%s", got)
			}
			if got := do(t, b.client, "GET", e.url+"/sign-in", nil, map[string]string{"Accept-Language": "zh-CN"}); !strings.Contains(string(got.body), `data-locale="en"`) {
				t.Fatalf("console: %s", got.body)
			}
		})

		t.Run("signed in: the profile overrides the cookie at root and in the console", func(t *testing.T) {
			b := e.browser()
			must(t, do(t, b.client, "POST", e.url+"/api/auth/setup",
				map[string]string{"email": "a@x.io", "password": "correct horse battery"},
				map[string]string{"Origin": b.origin, "Accept-Language": "en-GB"}), 204)
			if profile := must(t, b.get("/api/profile"), 200); profile["locale"] != "en" {
				t.Fatalf("setup locale = %v", profile["locale"])
			}
			if got := b.home("/", "zh-CN"); got != "home.en.signed-in" {
				t.Fatalf("%s", got)
			}
			if r := b.post("/api/locale", map[string]string{"locale": "zh-CN"}); r.status != http.StatusNoContent {
				t.Fatalf("%d %s", r.status, r.body)
			}
			if v := must(t, b.get("/api/profile"), 200); v["locale"] != "zh-CN" {
				t.Fatalf("profile %v", v)
			}
			u, _ := url.Parse(e.url)
			b.client.Jar.SetCookies(u, []*http.Cookie{{Name: "locale", Value: "en", Path: "/"}})
			if got := b.home("/", "en"); got != "home.zh-CN.signed-in" {
				t.Fatalf("%s", got)
			}
			if got := b.home("/en/", "en"); got != "home.en.signed-in" {
				t.Fatalf("%s", got)
			}
			if got := b.get("/teams"); !strings.Contains(string(got.body), `data-locale="zh-CN"`) {
				t.Fatalf("console: %s", got.body)
			}
		})

		t.Run("refuses a locale that is not one, and a write from another site", func(t *testing.T) {
			b := e.browser()
			if r := b.post("/api/locale", map[string]string{"locale": "fr"}); r.status != http.StatusBadRequest {
				t.Fatalf("%d %s", r.status, r.body)
			}
			b.origin = "https://evil.example"
			if r := b.post("/api/locale", map[string]string{"locale": "en"}); r.status != http.StatusForbidden || r.code() != "cross_origin" {
				t.Fatalf("%d %s", r.status, r.body)
			}
			if b.cookie("locale") != "" {
				t.Fatal("a refused choice set the cookie")
			}
		})
	})
}

// Choosing a language while an admin-set password is unchanged sets the
// cookie, but writes nothing to the profile, which that session cannot reach.
func TestLocaleDoesNotWriteAProfileBehindAPasswordChange(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{web: homes()})
		b := e.admin("a@x.io")
		d.Client.Password.Update().SetMustChange(true).ExecX(context.Background())
		if r := b.post("/api/locale", map[string]string{"locale": "zh-CN"}); r.status != http.StatusNoContent {
			t.Fatalf("%d %s", r.status, r.body)
		}
		if b.cookie("locale") != "zh-CN" {
			t.Fatal("no locale cookie")
		}
		if u := d.Client.User.Query().OnlyX(context.Background()); u.Locale != nil {
			t.Fatalf("profile locale written: %s", *u.Locale)
		}
	})
}

// The www/apex redirect carries the security headers too, so the twin host
// records HSTS on its first visit.
func TestCanonicalRedirectCarriesHSTS(t *testing.T) {
	srv := &httpapi.Server{Config: config.Config{AppURL: "https://dshteamwork.com"}}
	w := httptest.NewRecorder()
	srv.Handler().ServeHTTP(w, httptest.NewRequest("GET", "https://www.dshteamwork.com/teams", nil))
	if w.Code != http.StatusPermanentRedirect || w.Header().Get("Strict-Transport-Security") == "" || w.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("%d %v", w.Code, w.Header())
	}
}
