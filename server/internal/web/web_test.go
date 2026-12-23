package web

import (
	"io"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
)

// build is a console build as prerender.mjs lays it out: each home page says
// which it is, and names the site the way the real ones do.
func build(legal bool) fstest.MapFS {
	page := func(id string) *fstest.MapFile {
		return &fstest.MapFile{Data: []byte(`<!doctype html><html><head><link rel="canonical" href="%APP_URL%/"/></head><body>` + id + `</body></html>`)}
	}
	b := fstest.MapFS{
		"index.html":                         {Data: []byte(`<!doctype html><html lang="en"><head><meta name="robots" content="noindex"/></head><body>spa</body></html>`)},
		"assets/index-abc.js":                {Data: []byte("console.log(1)")},
		"public/mobile.en.html":              page("mobile.en"),
		"public/mobile.zh-CN.signed-in.html": page("mobile.zh-CN.signed-in"),
		"public/home.en.html":                page("home.en"),
		"public/home.en.signed-in.html":      page("home.en.signed-in"),
		"public/home.zh-CN.html":             page("home.zh-CN"),
		"public/home.zh-CN.signed-in.html":   page("home.zh-CN.signed-in"),
		"public/opengraph-image.png":         {Data: []byte("\x89PNG")},
		"public/docs.index.en.html":          page("docs.index.en"),
		"public/docs.index.zh-CN.html":       page("docs.index.zh-CN"),
		"public/docs.install.en.html":        page("docs.install.en"),
		"public/docs.install.zh-CN.html":     page("docs.install.zh-CN"),
	}
	if legal {
		b["public/privacy.html"] = page("privacy")
		b["public/terms.html"] = page("terms")
	}
	return b
}

type viewer struct {
	locale   string
	signedIn bool
}

func serve(t *testing.T, h http.Handler, path string, header map[string]string) *http.Response {
	t.Helper()
	req := httptest.NewRequest("GET", path, nil)
	for k, v := range header {
		req.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	return w.Result()
}

func body(t *testing.T, res *http.Response) string {
	t.Helper()
	b, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func handler(root fs.FS, v *viewer) http.Handler {
	o := Options{AppURL: "https://example.com"}
	if v != nil {
		o.Viewer = func(*http.Request) (string, bool) { return v.locale, v.signedIn }
	}
	return New(root, o)
}

func TestHomePicksTheViewersPage(t *testing.T) {
	cases := []struct {
		name   string
		viewer *viewer
		header map[string]string
		want   string
	}{
		{"nobody, nothing said", nil, nil, "home.en"},
		{"Accept-Language", nil, map[string]string{"Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"}, "home.zh-CN"},
		{"Accept-Language by q, not by order", nil, map[string]string{"Accept-Language": "en;q=0.5, zh;q=0.9"}, "home.zh-CN"},
		{"Accept-Language with q=0 dropped", nil, map[string]string{"Accept-Language": "zh;q=0, en;q=0.1"}, "home.en"},
		{"Traditional Chinese is not Simplified", nil, map[string]string{"Accept-Language": "zh-TW, en;q=0.5"}, "home.en"},
		{"the cookie over Accept-Language", nil, map[string]string{"Cookie": "locale=zh-CN", "Accept-Language": "en"}, "home.zh-CN"},
		{"a cookie that is no locale is ignored", nil, map[string]string{"Cookie": "locale=fr", "Accept-Language": "zh"}, "home.zh-CN"},
		{"signed in, no profile locale", &viewer{signedIn: true}, map[string]string{"Cookie": "locale=zh-CN"}, "home.zh-CN.signed-in"},
		{"the profile over the cookie", &viewer{locale: "en", signedIn: true}, map[string]string{"Cookie": "locale=zh-CN", "Accept-Language": "zh"}, "home.en.signed-in"},
		{"the profile's Chinese", &viewer{locale: "zh-CN", signedIn: true}, map[string]string{"Accept-Language": "en"}, "home.zh-CN.signed-in"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			res := serve(t, handler(build(false), c.viewer), "/", c.header)
			got := body(t, res)
			if res.StatusCode != 200 || !strings.Contains(got, "<body>"+c.want+"</body>") {
				t.Fatalf("%d %s, want %s", res.StatusCode, got, c.want)
			}
			if res.Header.Get("Vary") != "Cookie, Authorization, Accept-Language" || res.Header.Get("Cache-Control") != "no-cache" {
				t.Fatalf("headers %v", res.Header)
			}
		})
	}
}

func TestAppURLNeverReachesAResponse(t *testing.T) {
	roots := map[string]fs.FS{"a build with legal pages": build(true)}
	// The build embedded in this binary, where one was made.
	if real, _ := fs.Sub(dist, "dist"); real != nil {
		if _, err := fs.Stat(real, "public/home.en.html"); err == nil {
			roots["the embedded build"] = real
		}
	}
	for name, root := range roots {
		t.Run(name, func(t *testing.T) {
			paths := []string{"/", "/privacy", "/terms", "/sign-in", "/teams/x", "/public/home.en.html", "/public/privacy.html", "/robots.txt", "/sitemap.xml"}
			for _, v := range []*viewer{nil, {locale: "zh-CN", signedIn: true}} {
				for _, p := range paths {
					got := body(t, serve(t, handler(root, v), p, nil))
					if strings.Contains(got, appURLPlaceholder) {
						t.Fatalf("%s carries the placeholder: %.200s", p, got)
					}
				}
			}
			if got := body(t, serve(t, handler(root, nil), "/", nil)); !strings.Contains(got, `href="https://example.com/"`) {
				t.Fatalf("home does not name APP_URL: %.300s", got)
			}
		})
	}
}

func TestPrerenderedPagesAreNotServedAsFiles(t *testing.T) {
	got := body(t, serve(t, handler(build(true), nil), "/public/home.en.html", nil))
	if !strings.Contains(got, "<body>spa</body>") {
		t.Fatalf("%s", got)
	}
}

func TestLegalPagesOnlyWhenBuilt(t *testing.T) {
	without := handler(build(false), nil)
	for _, p := range []string{"/privacy", "/terms"} {
		// No legal page: the path is the console's, as any unknown one is.
		if got := body(t, serve(t, without, p, nil)); !strings.Contains(got, "<body>spa</body>") {
			t.Fatalf("%s without LEGAL_DIR: %s", p, got)
		}
	}
	with := handler(build(true), nil)
	for _, p := range []string{"/privacy", "/terms"} {
		res := serve(t, with, p, nil)
		if got := body(t, res); res.StatusCode != 200 || !strings.Contains(got, "<body>"+p[1:]+"</body>") {
			t.Fatalf("%s: %d %s", p, res.StatusCode, got)
		}
	}
}

// /docs and /docs/{slug} answer in the viewer's language, like the home page,
// and a page the build does not hold is not found rather than the console.
func TestDocsPickTheViewersLanguage(t *testing.T) {
	cases := []struct {
		path   string
		header map[string]string
		v      *viewer
		want   string
	}{
		{"/mobile", nil, nil, "mobile.en"},
		{"/mobile", nil, &viewer{locale: "zh-CN", signedIn: true}, "mobile.zh-CN.signed-in"},
		{"/docs", nil, nil, "docs.index.en"},
		{"/docs/install", map[string]string{"Accept-Language": "zh-CN"}, nil, "docs.install.zh-CN"},
		{"/docs/install", map[string]string{"Accept-Language": "zh-CN"}, &viewer{locale: "en"}, "docs.install.en"},
	}
	for _, c := range cases {
		res := serve(t, handler(build(false), c.v), c.path, c.header)
		if got := body(t, res); res.StatusCode != 200 || !strings.Contains(got, "<body>"+c.want+"</body>") || strings.Contains(got, "%APP_URL%") {
			t.Fatalf("%s: %d %s", c.path, res.StatusCode, got)
		}
		if res.Header.Get("Vary") != vary {
			t.Fatalf("%s: Vary %q", c.path, res.Header.Get("Vary"))
		}
	}
	for _, p := range []string{"/docs/missing", "/docs/install/more", "/docs/install.en"} {
		if res := serve(t, handler(build(false), nil), p, nil); res.StatusCode != http.StatusNotFound {
			t.Fatalf("%s: %d", p, res.StatusCode)
		}
	}
}

func TestTheShareCard(t *testing.T) {
	res := serve(t, handler(build(false), nil), "/opengraph-image.png", nil)
	if res.StatusCode != 200 || res.Header.Get("Content-Type") != "image/png" || body(t, res) != "\x89PNG" {
		t.Fatalf("%d %v", res.StatusCode, res.Header)
	}
}

func TestTheConsoleKeepsEveryOtherPath(t *testing.T) {
	h := handler(build(false), nil)
	for _, p := range []string{"/sign-in", "/teams", "/teams/abc/members", "/index.html"} {
		got := body(t, serve(t, h, p, nil))
		if !strings.Contains(got, `<meta name="robots" content="noindex"/>`) || !strings.Contains(got, "spa") {
			t.Fatalf("%s: %s", p, got)
		}
	}
	res := serve(t, h, "/assets/index-abc.js", nil)
	if res.Header.Get("Cache-Control") != "public, max-age=31536000, immutable" {
		t.Fatalf("an asset: %v", res.Header)
	}
	// A chunk from an earlier build is not found, never the console: a page
	// still running that build has to see the failure to reload.
	if res := serve(t, h, "/assets/my-dsh-old.js", nil); res.StatusCode != http.StatusNotFound || strings.Contains(body(t, res), "spa") {
		t.Fatalf("a missing asset: %d", res.StatusCode)
	}
	if res := serve(t, h, "/.well-known/openid-configuration", nil); res.StatusCode != http.StatusNotFound || strings.Contains(body(t, res), "spa") {
		t.Fatalf("an unknown well-known document: %d", res.StatusCode)
	}
}

func TestBrowserAnalyticsKey(t *testing.T) {
	off := New(build(false), Options{AppURL: "https://example.com"})
	for _, p := range []string{"/", "/sign-in"} {
		if got := body(t, serve(t, off, p, nil)); strings.Contains(got, "posthog") {
			t.Fatalf("no key, yet %s names PostHog: %s", p, got)
		}
	}
	on := New(build(false), Options{AppURL: "https://example.com", PostHogKey: `phc_"x`, PostHogHost: "https://eu.i.posthog.com"})
	for _, p := range []string{"/", "/sign-in"} {
		got := body(t, serve(t, on, p, nil))
		if !strings.Contains(got, `<meta name="posthog-key" content="phc_&#34;x"/><meta name="posthog-host" content="https://eu.i.posthog.com"/></head>`) {
			t.Fatalf("%s: %s", p, got)
		}
	}
}

// What a crawler reads: robots.txt, the sitemap and each page's canonical.
func TestCrawlerFiles(t *testing.T) {
	t.Run("names the sitemap from APP_URL", func(t *testing.T) {
		got := body(t, serve(t, handler(build(false), nil), "/robots.txt", map[string]string{"Host": "evil.example"}))
		if !strings.HasSuffix(got, "\nSitemap: https://example.com/sitemap.xml\n") {
			t.Fatalf("%s", got)
		}
	})

	sitemap := func(legal bool) string {
		res := serve(t, handler(build(legal), nil), "/sitemap.xml", nil)
		if res.Header.Get("Content-Type") != "application/xml; charset=utf-8" {
			t.Fatalf("%v", res.Header)
		}
		return body(t, res)
	}
	t.Run("lists the public pages and none of the signed-in ones", func(t *testing.T) {
		want := "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n<url>\n<loc>https://example.com</loc>\n</url>\n<url>\n<loc>https://example.com/docs</loc>\n</url>\n<url>\n<loc>https://example.com/docs/install</loc>\n</url>\n<url>\n<loc>https://example.com/mobile</loc>\n</url>\n</urlset>\n"
		if got := sitemap(false); got != want {
			t.Fatalf("%s", got)
		}
	})
	t.Run("lists the legal pages only where the build published them", func(t *testing.T) {
		got := sitemap(true)
		for _, u := range []string{"https://example.com</loc>", "https://example.com/privacy</loc>", "https://example.com/terms</loc>"} {
			if !strings.Contains(got, "<loc>"+u) {
				t.Fatalf("%s is missing %s", got, u)
			}
		}
		if strings.Count(got, "<loc>") != 6 {
			t.Fatalf("%s", got)
		}
	})
	t.Run("keeps a page out of the sitemap only if robots.txt also refuses the path it lives on", func(t *testing.T) {
		var disallow []string
		for _, g := range robotsGroups() {
			disallow = append(disallow, g.Disallow...)
		}
		for _, p := range []string{"/account", "/api/", "/auth/", "/teams", "/plugin", "/oauth/"} {
			if !slices.Contains(disallow, p) {
				t.Fatalf("robots.txt does not refuse %s", p)
			}
		}
	})
	t.Run("writes robots.txt in the groups' order", func(t *testing.T) {
		got := body(t, serve(t, handler(build(false), nil), "/robots.txt", nil))
		want := "User-Agent: *\nAllow: /\nDisallow: /api/\nDisallow: /account\nDisallow: /auth/\nDisallow: /teams\nDisallow: /plugin\nDisallow: /oauth/\n\nUser-Agent: GPTBot\n"
		if !strings.HasPrefix(got, want) || !strings.Contains(got, "User-Agent: cohere-ai\nAllow: /llms.txt\nDisallow: /\n\n") {
			t.Fatalf("%s", got)
		}
	})
}

func TestRegistrationLocale(t *testing.T) {
	for _, tc := range []struct{ cookie, header, want string }{
		{"", "", ""},
		{"", "fr, zh-Hant, *", ""},
		{"invalid", "fr, en-US;q=0.5", "en"},
		{"", "zh-SG, en;q=0.5", "zh-CN"},
		{"en", "zh-SG", "en"},
	} {
		r := httptest.NewRequest("GET", "/", nil)
		r.Header.Set("Accept-Language", tc.header)
		r.AddCookie(&http.Cookie{Name: LocaleCookie, Value: tc.cookie})
		if got := RegistrationLocale(r); got != tc.want {
			t.Errorf("cookie %q, header %q: got %q, want %q", tc.cookie, tc.header, got, tc.want)
		}
	}
}

func TestMatchLocale(t *testing.T) {
	cases := map[string]string{
		"":                       "en",
		"fr":                     "en",
		"zh":                     "zh-CN",
		"zh-Hans":                "zh-CN",
		"zh-SG":                  "zh-CN",
		"zh-HK, zh-Hant-CN, fr":  "en",
		"zh-Hant, zh-CN;q=0.5":   "zh-CN",
		"en-GB":                  "en",
		"*, zh;q=0.1":            "zh-CN",
		"fr;q=1, en;q=x, zh;q=1": "zh-CN",
	}
	for header, want := range cases {
		if got := MatchLocale(AcceptLanguage(header)); got != want {
			t.Errorf("%q: %s, want %s", header, got, want)
		}
	}
}

// The console renders in the viewer's language, the profile's first, as the
// home page does: the server writes it on the root element, and the answer
// varies with everything that chose it.
func TestTheConsoleCarriesTheViewersLocale(t *testing.T) {
	root := build(false)
	cases := []struct {
		name   string
		v      *viewer
		header map[string]string
		want   string
	}{
		{"browser", nil, map[string]string{"Accept-Language": "zh-CN,en;q=0.5"}, "zh-CN"},
		{"cookie over browser", nil, map[string]string{"Accept-Language": "zh-CN", "Cookie": "locale=en"}, "en"},
		{"profile over cookie", &viewer{locale: "zh-CN", signedIn: true}, map[string]string{"Cookie": "locale=en"}, "zh-CN"},
	}
	for _, c := range cases {
		res := serve(t, handler(root, c.v), "/teams", c.header)
		got := body(t, res)
		if !strings.Contains(got, `<html lang="`+c.want+`" data-locale="`+c.want+`">`) {
			t.Errorf("%s: %s", c.name, got)
		}
		if res.Header.Get("Vary") != "Cookie, Authorization, Accept-Language" {
			t.Errorf("%s: Vary %q", c.name, res.Header.Get("Vary"))
		}
	}
	if v := serve(t, handler(root, nil), "/", nil).Header.Get("Vary"); !strings.Contains(v, "Authorization") {
		t.Errorf("home Vary %q: a Bearer token also chooses the signed-in page", v)
	}
}

// A q the Node parser reads as NaN is dropped here too, whatever Go's own
// float parser would make of it.
func TestAcceptLanguageReadsQLikeNode(t *testing.T) {
	for header, want := range map[string]string{
		"en;q=0.9, zh;q=inf":  "en",
		"en;q=0.9, zh;q=NaN":  "en",
		"en;q=0.9, zh;q=0x1":  "en",
		"en;q=0.9, zh;q=1_0":  "en",
		"en;q=0.5, zh;q=0.8":  "zh-CN",
		"en;q=0.9, zh;q=1e-1": "en",
	} {
		if got := MatchLocale(AcceptLanguage(header)); got != want {
			t.Errorf("%q: %s, want %s", header, got, want)
		}
	}
}

// An edition's build adds a page by its file name, in each locale or in one,
// and replaces a console path the same way; the sitemap lists what it added.
func TestEditionPagesByFileName(t *testing.T) {
	b := build(false)
	page := func(id string) *fstest.MapFile {
		return &fstest.MapFile{Data: []byte("<html><head></head><body>" + id + "</body></html>")}
	}
	b["public/pricing.en.html"] = page("pricing.en")
	b["public/pricing.zh-CN.html"] = page("pricing.zh-CN")
	b["public/plugin.html"] = page("plugin replaced")
	h := handler(b, nil)
	for _, c := range []struct{ path, lang, want string }{
		{"/pricing", "en", "pricing.en"},
		{"/pricing", "zh-CN", "pricing.zh-CN"},
		{"/pricing/", "zh-CN", "pricing.zh-CN"},
		{"/plugin", "en", "plugin replaced"},
		{"/teams", "en", "spa"},
		{"/home", "en", "spa"},
	} {
		res := serve(t, h, c.path, map[string]string{"Accept-Language": c.lang})
		if got := body(t, res); !strings.Contains(got, "<body>"+c.want+"</body>") {
			t.Fatalf("%s in %s: %s", c.path, c.lang, got)
		}
	}
	if res := serve(t, h, "/pricing", nil); res.Header.Get("Vary") != vary {
		t.Fatalf("a page per locale must vary: %q", res.Header.Get("Vary"))
	}
	sitemap := body(t, serve(t, h, "/sitemap.xml", nil))
	if !strings.Contains(sitemap, "<loc>https://example.com/pricing</loc>") || !strings.Contains(sitemap, "<loc>https://example.com/plugin</loc>") || strings.Count(sitemap, "/pricing<") != 1 {
		t.Fatalf("sitemap: %s", sitemap)
	}
}

// Under DEV_VITE the same decisions are made over pages Vite renders: Go picks
// the page, fills the address in, and passes modules through untouched.
func TestDevPagesFromVite(t *testing.T) {
	vite := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/__pages":
			w.Write([]byte(`["home.en.html","home.zh-CN.html","pricing.en.html","docs.index.en.html"]`))
		case "/__pages/home.zh-CN.html", "/__pages/pricing.en.html", "/__pages/docs.index.en.html":
			w.Write([]byte(`<html><head><link rel="canonical" href="%APP_URL%/"/></head><body>` + strings.TrimPrefix(r.URL.Path, "/__pages/") + `</body></html>`))
		case "/index.html":
			w.Write([]byte(`<html lang="en"><head></head><body>vite spa</body></html>`))
		case "/src/main.tsx":
			w.Header().Set("Content-Type", "text/javascript")
			w.Write([]byte("module"))
		default:
			http.NotFound(w, r)
		}
	}))
	defer vite.Close()
	h := Dev(vite.URL, Options{AppURL: "http://localhost:3800"})
	html := map[string]string{"Accept": "text/html", "Accept-Language": "zh-CN"}
	if got := body(t, serve(t, h, "/", html)); !strings.Contains(got, "home.zh-CN.html") || !strings.Contains(got, `href="http://localhost:3800/"`) {
		t.Fatalf("home: %s", got)
	}
	if got := body(t, serve(t, h, "/pricing", map[string]string{"Accept-Language": "en"})); !strings.Contains(got, "pricing.en.html") {
		t.Fatalf("pricing: %s", got)
	}
	if got := body(t, serve(t, h, "/teams/x", html)); !strings.Contains(got, `<html lang="zh-CN" data-locale="zh-CN">`) || !strings.Contains(got, "vite spa") {
		t.Fatalf("console: %s", got)
	}
	if got := body(t, serve(t, h, "/src/main.tsx", map[string]string{"Accept": "*/*"})); got != "module" {
		t.Fatalf("module: %s", got)
	}
	if got := body(t, serve(t, h, "/sitemap.xml", nil)); !strings.Contains(got, "/pricing</loc>") {
		t.Fatalf("sitemap: %s", got)
	}
	vite.Close()
	if res := serve(t, h, "/teams", html); res.StatusCode != http.StatusNotFound || !strings.Contains(body(t, res), "pnpm dev") {
		t.Fatal("a stopped Vite must say how to start it")
	}
}
