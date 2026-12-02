# 0083. An account has a handle

> **Status:** Accepted · **Date:** 2026-12-02

## Context

An account has a display name, at most 80 characters, which anybody may
share, and an email, which a Feishu account may not have. A knowledge
mention is saved as `@[Name](user-id)` (`docs/tech/knowledge.md`, Mentions)
and picked by display name or email in the editor. Nothing gives a person a
short, typeable name that is theirs alone. An agent writing in DSH or a chat
bot cannot write a mention without that: two members called "Wei" cannot be
told apart, and an email may be absent or private. A person may be in
several teams (ADR 0013), and the same person must be mentioned the same way
in each of them.

## Decision

Every account has a **handle**: unique across the instance, required, and
changeable by its owner at any time.

- **Format.** 2 to 32 characters from `a-z`, `0-9`, `-` and `_`, starting
  and ending with a letter or digit. It is stored lower-case and what a
  person types is lower-cased, and a leading `@` dropped, before it is
  checked. The column is `users.handle`, unique. A short list of words
  that address a group or the product is reserved (`all`, `everyone`, `here`, `admin`, `system`, `dsh`,
  `teamwork` and the like, kept in code).
- **Assigned at creation.** A hook on the database client
  (`server/internal/db/handles.go`) gives every account created without one
  a handle, whichever path creates it. It is
  derived from the email's local part, else the name, with every run of
  characters outside the format turned into `-`, trimmed and cut to 28. When
  that leaves fewer than two characters, or a reserved word, it is `user-`
  and six random characters. A handle already taken takes `-2`, then `-3`, as
  model ids do (ADR 0080). The migration `user_handles` adds the column, and
  accounts that already exist get theirs at the next start, oldest first, in
  Go, because the three dialects share no way to derive and de-duplicate it
  in SQL. The step writes only a row still without one, so processes starting
  together cannot hand one name out twice.
- **Changed freely.** `PATCH /api/profile` takes `handle`. A taken one is
  `409 handle_taken`, a malformed or reserved one `400 handle_invalid`. The
  old handle is free for anybody at once. Attempts count in `rate_windows`
  per account, 20 an hour and then `429 too_many_attempts`, so the route
  cannot be used to list the instance's handles.
- **Not a directory.** A handle is shown where its owner is already visible:
  their own profile, a team's members, a mention. Nothing looks an account
  up by handle across the instance. `@handle` resolves only among the
  members of the team it is written in.
- **Mentions keep the account id.** The saved form stays
  `@[Name](user-id)`, so changing a handle breaks no mention. The editor's
  picker matches handles as well as names, and a mention renders the
  person's current name, with their handle on hover.

`Profile`, the session's user and a team's member rows carry `handle` in
`api/openapi.yaml`.

Rejected:

- **A handle per team** (a column on `memberships`). The same person would
  answer to different names in different teams, and a link, an agent or a
  bot that spans teams could not name them.
- **Optional.** Every screen and every resolver would have to handle a
  member with no handle, and the people who most need one, those sharing a
  name or without an email, are the least likely to pick one.
- **Keeping a released handle for a while.** It stops somebody else taking a
  name a person just gave up, but it costs a table and a clock. Mentions are
  saved by id, so taking an old name redirects nothing that was already
  written.

## Consequences

One namespace is shared by every team on a hosted instance, so a common name
goes to whoever was first, and the derived default is often `wei-3`. Somebody
signed in may learn whether a handle exists anywhere on the instance by
trying to take it, up to the rate limit. Two accounts created at the same
moment that derive the same handle may both find it free; the second insert
then fails on the unique index, and that sign-in has to be tried again.
Text that says `@kerwin` and was written before a rename now names whoever
holds `kerwin`. Only a saved
mention follows the person. A mention saved before this decision keeps
working unchanged.
