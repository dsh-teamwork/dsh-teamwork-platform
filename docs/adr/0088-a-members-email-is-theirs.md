# 0088. A member's email is theirs

> **Status:** Accepted · **Date:** 2026-12-03

## Context

An account's email is how its owner signs in and where the instance writes
to them. Until now it was also how teammates knew them: `GET
/api/teams/{teamId}` sent every member's email to every member, and the
people a knowledge document or an artifact names (`KnowledgePerson`,
`ArtifactPerson`) carried it. The console named people by email in usage,
budgets, history, sharing and mentions, and an owner picked without a name
was written into a document's text by their email. Any member could read
every teammate's address, though nothing they do together needs it: every
account has a handle (ADR 0083), unique across the instance and made for
naming people.

## Decision

A member's email reaches nobody in their team but the team's admin.

- **The people a member reads about carry their handle, never their email.**
  `KnowledgePerson` and `ArtifactPerson` are `id`, `name`, `handle` and
  `image`.
- **The team's members carry `email` for its admin alone**, who adds,
  resets and removes members and needs to know who is who; for every other
  caller it is null. The admin's members page is the one place a client
  shows it.
- **Every client names a teammate by name, else `@handle`** (the console's
  `personName` in `apps/web/src/lib/utils.ts`), and finds one by either.
  A notice about a member's budget names them the same way.
- What a person typed themselves stays theirs to see: their own profile and
  session, the address an admin gives when adding a member or inviting one.
  The instance's operators (`ADMIN_EMAILS`) still list accounts by email.

Rejected:

- **An admin-only route for members' emails**, beside the team view. It
  would be a second list of the same members to keep in step for one
  field, when the role decides it in the one place it is read.
- **Hiding the email from the admin too.** The admin adds members by email
  where the instance holds passwords and hands each their first one; with
  no address on the members page they could not tell two members of the
  same name apart before a reset.

## Consequences

A client built before this showed `email` where it named people; it now
gets `handle` and a null email and falls back to an id or "former member"
until it reads the handle. The phone app and the DSH plugin read the new
shapes. A document whose text already holds an owner written by email keeps
that text until somebody edits it. An admin's view carries addresses a
member's does not, so a response cached across roles would leak them; the
team view is never cached.
