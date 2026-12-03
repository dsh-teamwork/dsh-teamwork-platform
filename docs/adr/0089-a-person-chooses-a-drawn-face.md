# 0089. A person chooses a drawn face

> **Status:** Accepted · **Date:** 2026-12-03

## Context

A person without a picture is drawn as their initial over one of seventy-two
abstract faces (`packages/shared/src/person-avatars.ts`), the one their
account id picks. Nothing was stored, so the face was the same on every
client, but a person who disliked theirs could only upload a photo to get rid
of it. A face is worth choosing only if teammates see the choice too, so it
has to be stored with the account.

## Decision

`users.image` holds, besides a picture's address, `pf:` and a face:
`pf:{plate}.{hair}.{facing}`, a team icon plate's id (ADR 0086), `short`,
`bun` or `long`, and `left` or `right`. `PUT /api/profile/face` stores one,
and the console's profile offers a link under the avatar that shuffles to
another face at random and saves it at once, so it can be pressed again until
one is liked. With a picture, the link removes the picture instead.

- **It is the column that carries the picture.** Every response that names a
  person already carries `image`, so the choice reaches the members list,
  knowledge, artifacts and the session with no new field, as `teams.icon`
  carries `tw:` (ADR 0086).
- **Named, not numbered.** A face is its plate, hair and facing, not an index
  into the seventy-two, so adding a plate or a hair never changes a face
  somebody chose.
- **The server checks the shape, the client the names.** The server accepts
  any `pf:` value of that shape; a client that does not know the plate, hair
  or facing draws the face the account id picks.
- **A face is a choice, as a removed picture is.** A Google sign-in replaces
  only a picture that is an address elsewhere (ADR 0087), so it never replaces
  a chosen face. A face replaces an uploaded picture, whose bytes are deleted;
  removing the avatar clears the column, back to the face the id picks.

Rejected:

- **A grid of all seventy-two faces**, as a team icon's backgrounds are
  offered. A team picks its background once; a person browsing faces is
  served better by one link pressed until one fits, and the grid would take
  over the profile.
- **A "back to the default" action.** The default is only another of the
  faces, which nobody could tell apart from the rest.

## Consequences

A client that draws a person must read `pf:` before treating `image` as an
address: the console does, through `personAvatar` in `@dsh-teamwork/shared`.
A client that has not learned it, the plugin's panel or a phone app built
before this, must not load `pf:` as an address. The plugin's panel already
loads only `https` and avatar addresses, so it shows the face the id picks,
and the phone app is updated with it. A face is a few bytes and needs no
object storage, so a self-hosted instance without one can still choose.
