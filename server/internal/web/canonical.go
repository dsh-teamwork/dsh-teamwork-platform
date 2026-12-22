package web

import (
	"net"
	"net/http"
	"net/url"
	"strings"
)

// CanonicalHost answers a request to the www/apex twin of APP_URL with a
// permanent redirect to APP_URL, path and query kept: one host, not two, as
// router9's canonical-host.mjs does.
//
// Serving the app on both hosts breaks sign-in: the session cookie is
// host-only, and Google returns to the one callback APP_URL names, so a
// sign-in begun on the twin arrives without its state and fails.
//
// It matches the one twin rather than "any host that is not canonical": that
// rule loops as soon as a proxy rewrites Host, and would bounce a platform's
// own hostnames. It applies only where APP_URL is public https, which is how a
// production instance is told from a local one (the Node rule also asked for
// NODE_ENV=production, which this binary has no equivalent of). 308, so a
// POST stays a POST.
//
// /mcp and its protected-resource document are served on the twin rather
// than sent on: an MCP client given the twin's address follows a redirect
// without its Bearer token, as a client must across hosts, and checks that
// the document names the address it was given (RFC 9728 §3.3), so the twin
// answers for itself (Twin). Neither needs a cookie or a callback, so the
// one host buys them nothing.
func CanonicalHost(appURL string, next http.Handler) http.Handler {
	origin, twin := canonicalTwin(appURL)
	if twin == "" {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host := r.Host
		if h, _, err := net.SplitHostPort(host); err == nil {
			host = h
		}
		if strings.EqualFold(host, twin) && !servedOnTwin(r.URL.Path) {
			http.Redirect(w, r, origin+r.URL.RequestURI(), http.StatusPermanentRedirect)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// servedOnTwin is whether a path is answered on the twin as on APP_URL: the
// MCP endpoint (internal/httpapi/mcp.go) and its protected-resource
// documents (internal/httpapi/oauth_routes.go).
func servedOnTwin(path string) bool {
	return path == "/mcp" || path == "/.well-known/oauth-protected-resource" || path == "/.well-known/oauth-protected-resource/mcp"
}

// Twin is the https origin of APP_URL's www/apex twin, or "" where none is
// redirected.
func Twin(appURL string) string {
	if _, twin := canonicalTwin(appURL); twin != "" {
		return "https://" + twin
	}
	return ""
}

// canonicalTwin is APP_URL's origin and the host to send to it, or "" for
// both when APP_URL is not an origin a stranger may be sent to permanently:
// https, and not loopback.
func canonicalTwin(appURL string) (origin, twin string) {
	u, err := url.Parse(strings.TrimSpace(appURL))
	if err != nil || u.Scheme != "https" || u.Host == "" {
		return "", ""
	}
	host := strings.ToLower(u.Hostname())
	if host == "localhost" || host == "127.0.0.1" || host == "::1" {
		return "", ""
	}
	if rest, ok := strings.CutPrefix(host, "www."); ok {
		twin = rest
	} else {
		twin = "www." + host
	}
	return u.Scheme + "://" + u.Host, twin
}
