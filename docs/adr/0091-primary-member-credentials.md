# 0091. Editions supply primary member credentials

> **Status:** Accepted · **Date:** 2026-12-05

## Context

The account-verification seam assumed that every edition credential was a second step after password, email or Google authentication. A passkey used as a primary sign-in method cannot use that shape: no first factor or account identity exists before its assertion. Keeping a separate pending-phone cookie also made a local app lock appear to be an account policy.

## Decision

An edition may verify an external primary credential in process and call `Host.AuthenticateMember` with the existing account it identified. The host, not the edition, checks request origin, rejects Bearer and management-process calls, loads the account and issues the ordinary member session. The shared sign-in page can compose `EditionSecurity.signIn`. The old pending-login and app-proof `SignInGate` path is removed rather than retained beside primary authentication. Phone PKCE authorization uses the resulting normal session.

## Consequences

- A public request never supplies an account id directly to a session-issuing endpoint; cryptographic verification and account binding remain the edition's responsibility.
- Normal password-change obligations and authorization checks still apply after session issuance. Isolated operator authentication remains Google-only.
- The platform does not impose account-wide MFA. An edition requiring MFA must implement an explicit server policy that primary credentials and alternative doors cannot bypass.
- A local biometric unlock is not primary authentication and never calls this interface. It cannot extend or restore server authority.
- Existing clients holding legacy pending cookies are signed out by the normal session response; pending verification fields leave the session contract.
