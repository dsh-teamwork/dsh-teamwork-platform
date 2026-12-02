# 0084. The app's token acts for its person

> **Status:** Accepted · **Date:** 2026-12-02

## Context

The DSH plugin and the phone app sign in the same way (ADR 0001, ADR 0046):
the person confirms on `/plugin`, a two-minute code bound to a PKCE challenge
goes back to the client, and the client trades it at
`POST /api/auth/plugin/token` for a Bearer token naming a grant (ADR 0060).
The knowledge rules (`docs/tech/knowledge.md`, "Rules") treat a caller as an
agent when it holds a Bearer, since the plugin's token is what an agent in DSH
calls the server with: an agent reads and proposes, and every other change
answers `knowledge_agent_proposes`.

Nothing in the token said which client held it, so the app's token was an
agent's too. On the phone a person comments on a document and decides the
proposals waiting on them, and both were refused: the app's comments answered
403, and every proposal read `canDecide: false`, so the buttons never showed.

## Decision

A hand-off code, and the Bearer it is traded for, carry the client it was
issued to. When the code is sent back to the app's own address
(`dshteamwork://sign-in`, `wire.AppReturn`), it is sealed with
`client: "app"` (`auth.ClientApp`), which the redemption copies into the
token. The knowledge routes treat a Bearer caller as an agent unless its token
says `app`; the app's token then acts for its person, as the browser's session
does. The plugin's token and a computer token stay an agent's.

The claim is inside the sealed token, so no caller can add it, and it comes
only from the return address the person confirmed on `/plugin`. A grant row is
unchanged: which client holds it is the token's to say.

## Consequences

- The phone comments, on the whole document or on a passage, and decides
  proposals, under the same rules as the person in the browser.
- A token issued before this change carries no client and stays an agent's
  until the app signs in again: the app's comments and decisions work from its
  next sign-in.
- The client is told by the address the code went back to, so a code the app
  takes another way (pasted from the page) is the plugin's, and so is the
  development web build's, which receives its code on the IPv4 loopback like
  the plugin. Neither is a user's path today.
- What makes a caller an agent is now two facts, a Bearer and its client. A
  route that must refuse agents asks `knowledgeCaller` (or the same test), not
  `bearer` alone.
