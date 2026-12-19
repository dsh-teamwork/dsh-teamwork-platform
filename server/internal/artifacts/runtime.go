package artifacts

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
)

// The page runtime (ADR 0111, docs/tech/artifacts.md, "What an edition may
// add"): one script an edition gives the server, which an HTML artifact's
// entry loads from /_rt/{digest}.js. The community edition gives none, and
// then every file is served exactly as it was stored.

// SetRuntime keeps js as the runtime each eligible HTML entry loads from now on. It
// is called once, while an edition mounts, before the server serves.
func (s *Service) SetRuntime(js []byte, eligible func(context.Context, string) (bool, error)) error {
	if eligible == nil || len(js) == 0 || s.runtime != nil {
		return errors.New("invalid or duplicate artifact runtime")
	}
	s.runtimeEligible = eligible
	sum := sha256.Sum256(js)
	s.runtime, s.runtimeDigest = bytes.Clone(js), hex.EncodeToString(sum[:])
	return nil
}

// runtimePath is where the runtime is served, named by its digest so a page
// cached with one runtime never loads another.
func (s *Service) runtimePath() string { return "/_rt/" + s.runtimeDigest + ".js" }

// ServeRuntime answers GET /_rt/{digest}.js on the host /a/ is served from:
// the runtime under its own digest, immutable for a year, and a 404 for any
// other name or where no edition gave one.
func (s *Service) ServeRuntime(w http.ResponseWriter, r *http.Request, appURL string) {
	Headers(w.Header(), appURL, "")
	if s.runtime == nil || r.URL.Path != s.runtimePath() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("ETag", `"`+s.runtimeDigest+`"`)
	if r.Method != http.MethodHead {
		w.Write(s.runtime)
	}
}

// injectRuntime puts one script loading src where the parser meets it before
// anything the page wrote can run (spike S1: a page script placed ahead of
// <head> would take the bridge's port first): right after the doctype, or,
// with none, at the start, after a byte order mark. A comment or whitespace
// may come before a doctype; a script there would put the page in quirks
// mode, so it goes after.
func injectRuntime(html []byte, src string) []byte {
	tag := []byte(`<script src="` + src + `"></script>`)
	at := 0
	if bytes.HasPrefix(html, []byte("\uFEFF")) {
		at = 3
	}
	if end := doctypeEnd(html, at); end > 0 {
		at = end
	}
	out := make([]byte, 0, len(html)+len(tag))
	out = append(out, html[:at]...)
	out = append(out, tag...)
	return append(out, html[at:]...)
}

// doctypeEnd is the offset just past the doctype that begins html at from,
// after whitespace and comments, or 0 where there is none.
func doctypeEnd(html []byte, from int) int {
	i := from
	for i < len(html) {
		switch {
		case strings.ContainsRune(" \t\n\r\f", rune(html[i])):
			i++
		case bytes.HasPrefix(html[i:], []byte("<!--")):
			end := bytes.Index(html[i+4:], []byte("-->"))
			if end < 0 {
				return 0
			}
			i += 4 + end + 3
		case len(html)-i >= 9 && strings.EqualFold(string(html[i:i+9]), "<!doctype"):
			end := bytes.IndexByte(html[i:], '>')
			if end < 0 {
				return 0
			}
			return i + end + 1
		default:
			return 0
		}
	}
	return 0
}
