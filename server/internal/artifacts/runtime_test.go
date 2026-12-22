package artifacts

import "testing"

// The runtime must come before anything a page wrote can run, and never in
// front of a doctype, where it would put the page in quirks mode.
func TestInjectRuntimeComesFirstAndKeepsTheDoctype(t *testing.T) {
	const s = `<script src="/_rt/x.js"></script>`
	for _, c := range []struct{ name, in, want string }{
		{"doctype", "<!doctype html><script>steal()</script>", "<!doctype html>" + s + "<script>steal()</script>"},
		{"upper case doctype", "<!DOCTYPE HTML>\n<html>", "<!DOCTYPE HTML>" + s + "\n<html>"},
		{"comment and space before the doctype", "<!-- made by an agent -->\n <!doctype html><p>", "<!-- made by an agent -->\n <!doctype html>" + s + "<p>"},
		{"no doctype", "<script>steal()</script><head>", s + "<script>steal()</script><head>"},
		{"head with attributes and no doctype", `<HEAD lang="en"><title>`, s + `<HEAD lang="en"><title>`},
		{"byte order mark", "\uFEFF<!doctype html><p>", "\uFEFF<!doctype html>" + s + "<p>"},
		{"byte order mark and no doctype", "\uFEFF<p>", "\uFEFF" + s + "<p>"},
		{"unclosed doctype", "<!doctype html", s + "<!doctype html"},
		{"unclosed comment", "<!-- <!doctype html>", s + "<!-- <!doctype html>"},
		{"empty", "", s},
	} {
		if got := string(injectRuntime([]byte(c.in), "/_rt/x.js")); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}
}
