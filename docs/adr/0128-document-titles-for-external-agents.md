# 0128. Document titles for external agents

> **Status:** Accepted · **Date:** 2026-12-24

## Context

Changing a Markdown heading leaves the knowledge tree title unchanged. The console uses a PATCH route that can also move the document.

## Decision

Allow CLI and MCP write grants to use that route for titles only. Reject folder changes in the HTTP handler even when the caller sends a raw request. Keep the existing team, editor, direct agent edit and activity rules. Extending text proposals to change titles would couple versioned content to unversioned metadata.

## Consequences

Existing write grants gain immediate renames where permitted. A space requiring review refuses the operation. A rename leaves the text version, icon and folder intact. Icons remain part of the proposed Markdown.
