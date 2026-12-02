# 0082. A team's admin reads every artifact

> **Status:** Accepted · **Date:** 2026-12-01

## Context

Artifacts (ADR 0069, `docs/tech/artifacts.md`, "Terms") were private to their
owner until shared, and the team's admin governed every artifact without
reading it: they saw its title and owner under **All**, could narrow who reads
it or delete it, but its content stayed hidden unless its sharing admitted them.
In use that split is the wrong boundary. An admin is a member of the team, the
artifacts are the team's work made with the team's models, and an admin asked
to delete or restrict a page they cannot open decides blind. The console also had
to explain a list whose rows would not open.

## Decision

The team's admins read every artifact of the team: its versions in the detail,
and a view address for any of them, whatever its sharing.

- **Reading only.** Adding a version still needs the sharing to admit the
  author, so an admin's agent does not write into a member's private page.
- **Widening stays the owner's.** An admin still only narrows an artifact's
  sharing; a private page reaches other members only when its owner shares it.
- **Private means private among members.** `private` keeps a page from the
  other members, not from the team's admins; the share dialog says so.

## Consequences

- A member cannot keep a page from their team's admins inside the team. The
  hosted service's privacy policy says so, in the same change.
- The detail's `access: "admin"` no longer means "without content"; it means
  the team's admin who is not the owner, who sees **Restrict** instead of
  **Share**.
- Rules out a per-artifact "hidden from admins" setting; a member who wants
  that keeps the work out of the team.
