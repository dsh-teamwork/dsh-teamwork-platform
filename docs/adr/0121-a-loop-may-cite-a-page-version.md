# 0121. A loop may cite a page version

> **Status:** Accepted · **Date:** 2026-12-22

## Context

A page changes while teammates review it. A link to the latest version can point at the wrong material. Copying an excerpt into the request would disclose it to every recipient, even after page access changes.

## Decision

Keep an optional page version and selection on the [loop subject](../tech/loops.md), including in drafts. A selection belongs to exactly one version. Do not add it to the title or body. Resolve page access for the caller before returning that location. Listing loops by page requires both page access and participation in the matching loops.

## Consequences

An accessible reference can return to the version reviewed. Neither sending nor receiving a loop grants page access. Content members type into a request remains visible to loop readers; a private agent session is not part of the subject. The server must check the linked page even when reading an old loop or draft.
