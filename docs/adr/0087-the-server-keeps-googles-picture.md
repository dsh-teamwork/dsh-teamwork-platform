# 0087. The server keeps Google's picture

> **Status:** Accepted · **Date:** 2026-12-03

## Context

ADR 0085 left an account made through Google pointing at Google's address
for its picture: `users.image` held it, and every browser and the phone app
loaded the picture straight from Google. Each view told Google that somebody
was looking at that person's face in DSH Teamwork, from where and when; the
address stops working when the person changes their Google picture; and a
client that cannot reach Google, a self-hosted instance on a closed network
or a phone in a region where Google is blocked, shows nothing.

## Decision

When Google signs a person in, the server fetches the picture Google names
and stores it as the account's avatar, exactly as an upload is stored
(ADR 0085), so `users.image` names `/api/avatars/{id}` on this server and no
client ever loads a picture from Google.

- **When.** On the first sign-in that makes the account, and on a sign-in to
  an account whose picture is still an address elsewhere (one made before
  this decision). An account that has an avatar here, uploaded or copied, or
  whose owner removed theirs, is left as it is: a later Google sign-in does
  not bring a picture back or replace one the person chose.
- **What is fetched.** Only an `https` address on `*.googleusercontent.com`,
  redirects included, asked for at 512 pixels, within five seconds and the
  avatar store's 512 KiB. The bytes are judged as an upload's are; anything
  else is refused.
- **When it fails.** Signing in goes on without a picture, and the failure is
  logged. The next sign-in does not retry a first sign-in's failure, since the
  account then has no picture, which is a state the owner may have chosen.
- **Never stored as an address.** Creating an account no longer writes the
  door's picture address at all.

Rejected:

- **Copying in the background after the redirect.** It saves one fetch's
  time on a first sign-in only, and a person landing on `/teams` would see
  their initial and then their face appear.
- **A proxy route that fetches from Google on every view.** It keeps nothing
  to delete with the account and still depends on Google answering, and a
  server fetching any address a client names is a request forgery waiting to
  happen.

## Consequences

A Google picture changed after the first sign-in is not followed; the person
uploads the new one. Each Google account costs one stored object, deleted
with the account as an upload is. An account made before this decision keeps
loading from Google until its owner signs in with Google again.
