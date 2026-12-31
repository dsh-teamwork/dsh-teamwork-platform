// Package web serves what a browser loads that is not the API: the public
// pages and the files a crawler reads, and the console (apps/web, or the
// edition's web app that composes it) for every other path. Both are built
// into dist and embedded in the binary; under DEV_VITE they come from the web
// Vite server instead, and every decision below stays the same.
//
// The public pages are prerendered when the web app is built
// (apps/web/scripts/prerender.mjs) into dist/public, one file per page:
// home.{locale}[.signed-in].html for /, docs.{slug}.{locale}.html for /docs,
// and {name}.{locale}.html or {name}.html for /{name}, which is how an
// edition adds a page (or replaces one) without the server knowing it. The
// Chinese pages use these paths, English ones add /en, and a single-language
// page such as a legal document has just its unprefixed path. Each
// names the site's own address as %APP_URL%, written over with APP_URL here,
// since the binary is built once and deployed anywhere.
package web

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"io/fs"
	"net/http"
	"net/http/httputil"
	"net/url"
	"path"
	"regexp"
	"slices"
	"strings"
	"time"
)

//go:embed all:dist
var dist embed.FS

// appURLPlaceholder is what a prerendered page names the site's address by
// (apps/web/src/public/site.ts).
const appURLPlaceholder = "%APP_URL%"

// Options is what the pages depend on beyond the built files.
type Options struct {
	AppURL string // the public origin, without a trailing slash

	// PostHogKey, when set, turns on browser analytics: every page carries it,
	// and PostHogHost, as meta tags apps/web/src/lib/analytics.ts reads.
	PostHogKey, PostHogHost string

	// Viewer is who is asking: the signed-in profile's locale ("" for none)
	// and whether anybody is signed in. Nil is nobody.
	Viewer func(r *http.Request) (locale string, signedIn bool)
}

// robotsDisallow are the paths no crawler is asked to read: the API and every
// signed-in or sign-in screen. The sitemap lists none of them.
var robotsDisallow = []string{"/api/", "/account", "/auth/", "/teams", "/plugin", "/oauth/"}

// pageName matches a public page's name or documentation slug.
var pageName = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

func editionPage(name string) bool {
	return pageName.MatchString(name) && name != "home" && name != "docs" && name != "en"
}

// Handler serves the embedded build, or files when an edition replaced it.
func Handler(files fs.FS, o Options) http.Handler {
	if files == nil {
		files, _ = fs.Sub(dist, "dist")
	}
	return New(files, o)
}

// New serves the build in root.
func New(root fs.FS, o Options) http.Handler {
	s := newSite(o)
	b := &built{root: root, files: http.FileServerFS(root), pages: map[string][]byte{}}
	if names, err := fs.Glob(root, "public/*.html"); err == nil {
		for _, name := range names {
			if raw, err := fs.ReadFile(root, name); err == nil {
				b.pages[path.Base(name)] = s.fill(raw)
			}
		}
	}
	if raw, err := fs.ReadFile(root, "index.html"); err == nil {
		b.console = s.fill(raw)
	}
	s.src = b
	s.robots, s.sitemap = s.crawlerFiles()
	return s
}

// Dev serves the pages from the web Vite server at origin (DEV_VITE): its
// public pages endpoint (apps/web/scripts/vite-pages.mjs), its index.html,
// and every module and file it serves.
func Dev(origin string, o Options) http.Handler {
	u, err := url.Parse(origin)
	if err != nil {
		panic(err)
	}
	s := newSite(o)
	s.src = &vite{origin: origin, client: &http.Client{Timeout: 30 * time.Second}, proxy: DevProxy(u, "the web Vite server"), site: s}
	return s
}

// DevProxy sends every request to a Vite server at u, and says which one to
// start when it is not running.
func DevProxy(u *url.URL, name string) http.Handler {
	p := httputil.NewSingleHostReverseProxy(u)
	p.ErrorHandler = func(w http.ResponseWriter, r *http.Request, err error) {
		http.Error(w, fmt.Sprintf("DEV_VITE: %s on %s is not answering; start it with `pnpm dev`. (%v)", name, u.Host, err), http.StatusBadGateway)
	}
	return p
}

func newSite(o Options) *site {
	meta := ""
	if o.PostHogKey != "" {
		meta = fmt.Sprintf(`<meta name="posthog-key" content="%s"/>`, html.EscapeString(o.PostHogKey))
		if o.PostHogHost != "" {
			meta += fmt.Sprintf(`<meta name="posthog-host" content="%s"/>`, html.EscapeString(o.PostHogHost))
		}
	}
	return &site{opts: o, meta: []byte(meta + "</head>")}
}

// source is where the build's pages and files come from.
type source interface {
	// page is a public page by file name, ready to send.
	page(name string) ([]byte, bool)
	// names is every public page's file name.
	names() []string
	// index is the console's index.html, ready to send.
	index() ([]byte, bool)
	// file serves r from the build's own files, and reports whether it did.
	file(w http.ResponseWriter, r *http.Request) bool
	// missing is what a request for the console gets when there is no index.
	missing() string
}

type site struct {
	src  source
	opts Options
	meta []byte

	robots, sitemap []byte // nil: written per request, from a source that changes
}

// fill names the site's address and the analytics settings in a page.
func (s *site) fill(b []byte) []byte {
	b = bytes.ReplaceAll(b, []byte(appURLPlaceholder), []byte(s.opts.AppURL))
	return bytes.Replace(b, []byte("</head>"), s.meta, 1)
}

func (s *site) viewer(r *http.Request) (locale string, signedIn bool) {
	profile := ""
	if s.opts.Viewer != nil {
		profile, signedIn = s.opts.Viewer(r)
	}
	return profile, signedIn
}

func (s *site) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	clean := path.Clean("/" + r.URL.Path)
	if clean == "/robots.txt" || clean == "/sitemap.xml" {
		robots, sitemap := s.robots, s.sitemap
		if robots == nil {
			robots, sitemap = s.crawlerFiles()
		}
		if clean == "/robots.txt" {
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Write(robots)
		} else {
			w.Header().Set("Content-Type", "application/xml; charset=utf-8")
			w.Write(sitemap)
		}
		return
	}
	// Only the root negotiates language; explicit English URLs never redirect back.
	if clean == "/en" {
		if r.URL.Path != "/en/" {
			target := url.URL{Path: "/en/", RawQuery: r.URL.RawQuery}
			http.Redirect(w, r, target.RequestURI(), http.StatusPermanentRedirect)
			return
		}
		clean = "/en/"
	}
	locale := "zh-CN"
	if strings.HasPrefix(clean, "/en/") {
		locale = "en"
		clean = strings.TrimPrefix(clean, "/en")
	}
	switch {
	case clean == "/":
		profile, signedIn := s.viewer(r)
		w.Header().Set("Vary", "Cookie, Authorization")
		if r.URL.Path == "/" && (r.Method == http.MethodGet || r.Method == http.MethodHead) {
			w.Header().Set("Vary", vary)
			w.Header().Set("Cache-Control", "private, no-store")
			preferred := preferredLocale(r, profile)
			if preferred != "" && profile == "" && cookieLocale(r) == "" && r.Method == http.MethodGet {
				RememberLocale(w, preferred, strings.HasPrefix(s.opts.AppURL, "https://"))
			}
			if preferred == "en" {
				target := url.URL{Path: "/en/", RawQuery: r.URL.RawQuery}
				http.Redirect(w, r, target.RequestURI(), http.StatusFound)
				return
			}
		}
		name := "home." + locale
		if signedIn {
			name += ".signed-in"
		}
		if b, ok := s.src.page(name + ".html"); ok {
			s.html(w, b)
			return
		}
	case clean == "/docs":
		s.doc(w, r, "index", locale)
		return
	case strings.HasPrefix(clean, "/docs/"):
		s.doc(w, r, strings.TrimPrefix(clean, "/docs/"), locale)
		return
	}
	if name := clean[1:]; editionPage(name) {
		if b, ok := s.src.page(name + "." + locale + ".html"); ok {
			s.html(w, b)
			return
		}
		if locale != "en" {
			if b, ok := s.src.page(name + ".html"); ok {
				s.html(w, b)
				return
			}
		}
	}
	// /en/ is for translated public pages only, never the console or static files.
	if locale == "en" {
		http.NotFound(w, r)
		return
	}
	if s.src.file(w, r) {
		return
	}
	// A chunk this build does not hold is one a page from an earlier build
	// asked for. The console in its place would reach the browser as a module
	// it refuses with a misleading error; a 404 tells the page to reload.
	// Nor is the console a well-known document: an OAuth client that probes
	// /.well-known/openid-configuration would read a page as its metadata.
	if strings.HasPrefix(clean, "/assets/") || strings.HasPrefix(clean, "/.well-known/") {
		http.NotFound(w, r)
		return
	}
	index, ok := s.src.index()
	if !ok {
		http.Error(w, s.src.missing(), http.StatusNotFound)
		return
	}
	// The console still reads the viewer's language from the root element.
	profile, _ := s.viewer(r)
	locale = ViewerLocale(r, profile)
	w.Header().Set("Vary", vary)
	s.html(w, bytes.Replace(index, []byte(`<html lang="en">`), []byte(`<html lang="`+locale+`" data-locale="`+locale+`">`), 1))
}

// A document this build does not hold is not found rather than the console.
func (s *site) doc(w http.ResponseWriter, r *http.Request, slug, locale string) {
	if slug == "admins" {
		target := url.URL{Path: publicPath("docs.models." + locale + ".html"), RawQuery: r.URL.RawQuery}
		http.Redirect(w, r, target.RequestURI(), http.StatusPermanentRedirect)
		return
	}
	if !pageName.MatchString(slug) {
		http.NotFound(w, r)
		return
	}
	b, ok := s.src.page("docs." + slug + "." + locale + ".html")
	if !ok {
		http.NotFound(w, r)
		return
	}
	s.html(w, b)
}

// vary is every request header that chooses which console page an address answers
// with: the session (a cookie, or a Bearer token), the locale cookie and the
// browser's languages.
const vary = "Cookie, Authorization, Accept-Language"

func (s *site) html(w http.ResponseWriter, b []byte) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if w.Header().Get("Cache-Control") == "" {
		w.Header().Set("Cache-Control", "no-cache")
	}
	w.Write(b)
}

// built is the embedded build.
type built struct {
	root    fs.FS
	files   http.Handler
	pages   map[string][]byte // dist/public's pages by file name, ready to send
	console []byte            // index.html, ready to send
}

func (b *built) page(name string) ([]byte, bool) { p, ok := b.pages[name]; return p, ok }

func (b *built) names() []string {
	names := make([]string, 0, len(b.pages))
	for name := range b.pages {
		names = append(names, name)
	}
	return names
}

func (b *built) index() ([]byte, bool) { return b.console, b.console != nil }

func (b *built) missing() string {
	return "The web app is not built into this binary (pnpm --filter @dsh-teamwork/web build)."
}

// file serves a file of the build as it is, but never a prerendered page
// directly: those still hold the placeholder.
func (b *built) file(w http.ResponseWriter, r *http.Request) bool {
	name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if name == "opengraph-image.png" || name == "opengraph-image.zh-CN.png" {
		if _, err := fs.Stat(b.root, "public/"+name); err != nil {
			return false
		}
		w.Header().Set("Cache-Control", "public, max-age=3600")
		r2 := r.Clone(r.Context())
		r2.URL.Path = "/public/" + name
		b.files.ServeHTTP(w, r2)
		return true
	}
	if name == "" || name == "index.html" || strings.HasPrefix(name, "public/") {
		return false
	}
	if info, err := fs.Stat(b.root, name); err != nil || info.IsDir() {
		return false
	}
	if strings.HasPrefix(name, "assets/") {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	}
	b.files.ServeHTTP(w, r)
	return true
}

// vite is the web Vite server in development: pages rendered fresh from
// source, and its modules and files passed through.
type vite struct {
	origin string
	client *http.Client
	proxy  http.Handler
	site   *site
}

func (v *vite) get(p string) ([]byte, bool) {
	res, err := v.client.Get(v.origin + p)
	if err != nil {
		return nil, false
	}
	defer res.Body.Close()
	b, err := io.ReadAll(res.Body)
	return b, err == nil && res.StatusCode == http.StatusOK
}

func (v *vite) page(name string) ([]byte, bool) {
	b, ok := v.get("/__pages/" + url.PathEscape(name))
	if !ok {
		return nil, false
	}
	return v.site.fill(b), true
}

func (v *vite) names() []string {
	var names []string
	if b, ok := v.get("/__pages"); ok {
		_ = json.Unmarshal(b, &names)
	}
	return names
}

func (v *vite) index() ([]byte, bool) { return v.get("/index.html") }

func (v *vite) missing() string {
	return "DEV_VITE: the web Vite server on " + v.origin + " is not answering; start it with `pnpm dev`."
}

// file passes everything but a page load to Vite: a page load (HTML wanted,
// and no file extension) gets the console's index, as a built binary's would.
func (v *vite) file(w http.ResponseWriter, r *http.Request) bool {
	if (r.Method == http.MethodGet || r.Method == http.MethodHead) && strings.Contains(r.Header.Get("Accept"), "text/html") && path.Ext(r.URL.Path) == "" {
		return false
	}
	v.proxy.ServeHTTP(w, r)
	return true
}

// robotsGroups are robots.txt's groups: everybody first, kept off the
// signed-in screens, then the AI training crawlers, kept off everything.
func robotsGroups() []RobotsGroup {
	return []RobotsGroup{
		{UserAgents: []string{"*"}, Allow: []string{"/"}, Disallow: robotsDisallow},
		AITrainingRule(),
	}
}

// publicPath inverts the public page file names for anonymous requests.
// Signed-in variants have another suffix and do not create sitemap entries.
func publicPath(name string) string {
	stem, ok := strings.CutSuffix(name, ".html")
	if !ok {
		return ""
	}
	prefix := ""
	switch {
	case strings.HasSuffix(stem, ".en"):
		prefix, stem = "/en", strings.TrimSuffix(stem, ".en")
	case strings.HasSuffix(stem, ".zh-CN"):
		stem = strings.TrimSuffix(stem, ".zh-CN")
	default:
		if editionPage(stem) {
			return "/" + stem
		}
		return ""
	}
	switch stem {
	case "home":
		return prefix + "/"
	case "docs.index":
		return prefix + "/docs"
	}
	if slug, ok := strings.CutPrefix(stem, "docs."); ok && pageName.MatchString(slug) {
		return prefix + "/docs/" + slug
	}
	if editionPage(stem) {
		return prefix + "/" + stem
	}
	return ""
}

// crawlerFiles are robots.txt and sitemap.xml, from APP_URL and never the
// Host header, which a stranger can set. The sitemap lists the home page, the
// documentation, and every other public page this build holds.
func (s *site) crawlerFiles() (robots, sitemap []byte) {
	var b strings.Builder
	for _, g := range robotsGroups() {
		for _, a := range g.UserAgents {
			fmt.Fprintf(&b, "User-Agent: %s\n", a)
		}
		for _, p := range g.Allow {
			fmt.Fprintf(&b, "Allow: %s\n", p)
		}
		for _, p := range g.Disallow {
			fmt.Fprintf(&b, "Disallow: %s\n", p)
		}
		b.WriteString("\n")
	}
	fmt.Fprintf(&b, "Sitemap: %s/sitemap.xml\n", s.opts.AppURL)
	robots = []byte(b.String())

	var urls []string
	for _, name := range s.src.names() {
		if p := publicPath(name); p != "" {
			urls = append(urls, s.opts.AppURL+p)
		}
	}
	slices.Sort(urls)
	b.Reset()
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?>` + "\n" + `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` + "\n")
	for _, u := range slices.Compact(urls) {
		fmt.Fprintf(&b, "<url>\n<loc>%s</loc>\n</url>\n", html.EscapeString(u))
	}
	b.WriteString("</urlset>\n")
	return robots, []byte(b.String())
}
