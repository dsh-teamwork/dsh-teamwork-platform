# 0111. An edition may give artifacts a runtime

> **Status:** Accepted · **Date:** 2026-12-18

## Context

An artifact is static by design: `docs/tech/artifacts.md` lists "a runtime
inside the artifact" among its non-goals, since a model call, stored state
or comments each raise budget and audit questions a single team does not
need answered. The hosted edition does need them (comments a person sends
to their agent, then shared state and a team model a page may ask). A page
reaches its host only by a script that is in the page before anything the
page wrote runs: spike S1 showed that a page script placed ahead of `<head>`
takes the bridge's port first, and that the sandbox's opaque origin leaves
only the frame's `event.source` to tell the page from anything else. Asking
agents to include a script themselves would let any version leave it out or
change it.

## Decision

The open server lets an edition give it one script, `Host.SetArtifactRuntime`,
once while it mounts. `Serve` then puts `<script src="/_rt/{digest}.js">`
into every HTML artifact's entry (`index.html`), right after its doctype, or
at the start (after a byte order mark) when it has none, and nowhere else: no
other HTML file of the version, no SVG, no script. The entry's ETag names the
file's digest and the runtime's, so a cached page never pairs with another
runtime. `/_rt/{digest}.js` is served beside `/a/`, on the content host or
on `APP_URL`'s where they are one, immutable for a year; any other name is a
404. The script is the edition's: the open server knows nothing of what it
does. The CSP is unchanged, since `script-src 'self'` admits it and the page
reaches its host by `postMessage`, not by `connect-src`.

The community edition registers no runtime, so its artifacts are served
byte for byte as stored and `/_rt/` is always a 404; the non-goal stays true
of it.

## Consequences

- A stored entry and what a reader receives differ in an edition with a
  runtime; anything that needs the stored bytes reads the store, not `/a/`.
- The injection point and `/_rt/` are expensive to change: cached pages and
  every published version's behaviour depend on them.
- The runtime is not a security boundary. A page can still do whatever its
  sandbox allows; what the edition's host enforces is decided there, by the
  frame and the reader, never by the page's word.
- Rejected: agents including the script (any version may drop or alter it);
  injecting as the first child of `<head>` (a page script before `<head>`
  runs first); a separate wrapper document around the artifact (a second
  frame, and the page's own URL and relative paths no longer resolve as
  stored).
