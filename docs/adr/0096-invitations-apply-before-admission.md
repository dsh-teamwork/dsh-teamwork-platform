# 0096. Invitations apply before admission

> **Status:** Accepted · **Date:** 2026-12-08

## Context

An invitation is a bearer link, not proof of who received it. Restricting who
can make links does not stop a recipient forwarding one. Direct admission,
including from an admin's own link, would let any signed-in holder read the
team's content without an administrator checking their identity. Members also
need to invite colleagues without entering the admin-only management area.

## Decision

Every current member may create a single-use, 24-hour invitation. Redemption
always submits an application; it never creates membership. The current team
admin reviews the actual applicant in Team management's Members page, even
when the admin created the invitation. Only explicit approval creates the
ordinary membership and emits the member-joined transaction event. The
applicant's account name, handle, account email when present, and inviter are
shown for review; email is visible only to that applicant and the reviewing
admin, not to ordinary members.

Store the invitation's issuer and a separate `team_join_requests` row, unique
by team and applicant, with its invitation, submission time, decision, reviewer
and decision time. Pending and rejected applications grant no team access,
configuration, model budget or membership side effects. A rejection may be
submitted again with a fresh invitation; duplicate pending applications reuse
the existing request. One conditional pending-state update fences approval
against rejection and repeated approval. Approval and membership insertion
commit together, including edition callbacks, or roll back together.

Members list and revoke only their own invitations; admins may manage all of
their team's invitations. Revocation rejects a pending application, not an
already admitted member. Removing an inviter invalidates their outstanding
links and pending sponsorships. Token revocation precedes pending-request
cleanup so a redemption already in flight cannot leave an unreviewable request.
A link's expiry limits submission, not how long an admin has to review it.
Issuance is limited to 50 links per person and team per hour by conditional
updates. Existing pre-issuer links also require review.

Reuse the existing sign-in doors. No invitation creates an account or opens
password registration; on password instances admins still provision new
accounts. Workspace invitations open in place for every role. Applicants stay
on their teams page with an application status until real membership exists.

## Consequences

A shared or forwarded link cannot by itself expose team content. Admins have
one consistent review queue, and invitation issuance and admission are distinct
human actions. Joining callbacks and automatic departure from a demonstration
team run only on approval, never on application. The cost is a persisted queue
and an extra admin step for every invited colleague. Existing API clients must
stop treating successful redemption as admission. Direct joins by invitation,
role-based approval exemptions and invitation-bound password registration are
ruled out.
