# 0085. An account uploads its avatar

> **Status:** Accepted · **Date:** 2026-12-02

## Context

`users.image` held Google's address for a picture, set when an account first
signed in with Google, and nothing drew it: every avatar was an initial. A
person who signs in with a password, an emailed code or Feishu had no way to
show a face, and teammates sharing a first letter look alike in every list.

## Decision

An account uploads its own avatar, and every avatar the console draws shows
the account's picture where it has one.

- **Where the bytes go.** The instance's object storage, the one that keeps
  plugin packages and attachments (local disk under the data directory by
  default, S3 on the hosted service), under `avatars/{id}`: avatars belong to
  no team, so they sit outside the `teams/` keys. Every upload takes a fresh
  id, so an address never changes what it shows.
- **What the account holds.** `users.image` stays the picture's address: an
  upload's `/api/avatars/{id}` on this server, or Google's, as before. No
  column is added. An upload replaces either, its predecessor's bytes are
  deleted, and removing the picture clears the column so the initial shows.
  Google's picture is not kept aside to switch back to.
- **Who may read it.** Anyone holding the address, as with Google's or
  Slack's: the id is 21 random characters, the address appears only where
  the account is already visible (its own profile, a team's members), and an
  `<img>` in the console or the phone app can load it with no token. It is
  served with the type its bytes show, `nosniff`, a sandboxing CSP, and cached
  for good.
- **What is accepted.** `PUT /api/profile/avatar` takes the picture itself: a
  PNG, JPEG or WebP of at most 512 KiB, judged by its bytes, never its
  declared type, so an SVG or HTML page is refused (`400 avatar_invalid`).
  The console crops a square and sends it at 512 pixels; the server does not
  decode or re-encode it.
- **When it goes.** Replacing or removing a picture, and deleting the
  account, delete its bytes after the database changes; a delete that fails
  is logged, as for other stored bytes. Of two uploads at once only one
  lands, and the other deletes its own bytes.

Rejected:

- **The bytes in the database**, a new table. Backups would carry them
  without the object store, but MySQL needs a large blob type of its own,
  every dialect grows with pictures, and object storage already exists for
  exactly this.
- **Signed-in readers only.** Every avatar load would carry a session check,
  and the phone app, which signs requests with a Bearer token an `<img>`
  cannot send, would have to download each picture before drawing it.
- **Keeping Google's address beside an upload** so a person could switch
  back. It needs a column per door for a choice few would make.

## Consequences

A picture is readable by whoever obtains its address, including a former
teammate who copied it; replacing the picture retires the address. An
instance's backup must include its object storage to keep avatars, as it
already must for packages. A picture shown before an upload, Google's, is
loaded by the browser straight from Google, with no referrer. The bytes are
trusted only as far as their sniffed type, so a malformed image can reach a
browser, which draws nothing and falls back to the initial.
