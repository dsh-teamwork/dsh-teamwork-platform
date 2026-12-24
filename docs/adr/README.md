# Architecture decision records

The index of this product's decisions, one file each: `NNNN-short-title.md`,
numbered in order, never renumbered. A new record starts from the template
below and gets a line here. A missing number is a decision about the business
or the hosted service, kept with the closed edition rather than here.

- [0001](0001-plugin-sign-in.md) — the DSH plugin signs in through the website with a pasted PKCE code.
- [0002](0002-platform-from-seed.md) — the platform is rebuilt from seed: one Next.js app on Railway.
- [0005](0005-open-core.md) — open core: a self-hosted community edition for one team; company features stay closed.
- [0006](0006-one-command-community-edition.md) — superseded by 0014: the community edition runs from one `npx` command: PGlite, passwords, team-owned provider keys.
- [0007](0007-one-domain-one-app.md) — the web app serves the root domain and the landing page; legal pages come from `LEGAL_DIR`.
- [0010](0010-the-app-gets-its-code-back.md) — a phone app gets its sign-in code back by redirect, after the same confirmation.
- [0012](0012-the-plugin-gets-its-code-back-on-loopback.md) — the DSH plugin gets its sign-in code back on a loopback address.
- [0013](0013-one-person-many-teams.md) — a person may be in several teams; the team travels in the URL.
- [0014](0014-one-go-binary.md) — the server becomes one Go binary over SQLite, Postgres or MySQL.
- [0021](0021-community-usage-and-budgets.md) — usage points and budgets are community features; hosted wallets and payment settlement stay closed.
- [0022](0022-reference-usage-accounting.md) — exact reference points, immutable rates and per-call usage snapshots; incomplete usage remains pending.
- [0023](0023-community-budget-reservations.md) — atomic scope reservations, calendar windows, explicit recovery and transactional budget notifications.
- [0024](0024-atomic-model-funding.md) — protected model routes and optional funding share the public accounting transaction.
- [0026](0026-transactional-team-events.md) — edition provisioning joins real team creation and member insertion transactions.
- [0028](0028-edition-team-navigation.md) — superseded by 0041: registered same-origin team pages linked from the console.

- [0032 — Shared instance management](0032-shared-instance-management.md) — community administration and isolated service roles.
- [0033 — Private artifact storage providers](0033-private-artifact-storage-providers.md) — local defaults, private S3 storage and verified migration.
- [0034 — Team-scoped artifact paths](0034-team-scoped-artifact-paths.md) — per-team object keys, verified migration and retained flat sources.
- [0035 — The fluke rises from a layered sea](0035-the-fluke-rises-from-a-layered-sea.md) — the brand mark's sea, its colours and the versions turned down.
- [0036 — Edition meters](0036-edition-meters.md) — an edition's own usage, priced by it, counts against the public point budgets.
- [0038 — Computer tokens](0038-computer-tokens.md) — a cloud computer's plugin token reaches one team's configuration and models, for an hour.
- [0039 — Deleting an account](0039-deleting-an-account.md) — self-service deletion, admin handover first, lone teams deleted with it.
- [0040 — The app deletes the account](0040-the-app-deletes-the-account.md) — the phone app's token deletes the account too, with the email typed back.
- [0041 — An edition composes the web app](0041-an-edition-composes-the-web-app.md) — `mountWeb` and `SetWebConsole`; development served through Go on :3800.
- [0042 — Editions store objects](0042-editions-store-objects-beside-plugin-archives.md) — an edition's bytes live in the server's store, under a kind of its own.
- [0043 — A work-first team console](0043-a-work-first-team-console.md) — everyone works in the team; only its admin sees Team management.
- [0044 — The relay and shared DSHs are open](0044-the-relay-and-shared-dshs-are-open.md) — the relay, shared DSHs and their archive join the community edition.
- [0045 — The shared archive](0045-the-shared-archive.md) — sealed segments in a signed chain, kept in the database, opened only by the admin (superseded by 0067).
- [0046 — Every server sends the app its code](0046-every-server-sends-the-app-its-code.md) — the app's sign-in address needs no setting; release builds choose a server.
- [0047 — Host tokens](0047-host-tokens.md) — a shared DSH's token reaches one team's configuration and models as no person (superseded by 0067).
- [0048 — The console manages every device](0048-the-console-manages-every-device.md) — the web console lists and revokes every device paired with a member's own computers.

- [0049 — The admin lands on the team overview](0049-the-admin-lands-on-the-team-overview.md) — Workspace is everyone's own; Team management opens on the team's overview.

- [0050 — Every call needs a rate](0050-every-call-needs-a-rate.md) — a model without a reference rate cannot be called, budget or none.

- [0052 — Pages are uploaded when made](0052-pages-are-uploaded-when-made.md) — the one session content the server stores, private until a person shares it.

- [0053 — Pages are served sandboxed from their own origin](0053-pages-are-served-sandboxed-from-their-own-origin.md) — a view token, a CSP sandbox, `CONTENT_URL`, and never outside the team.

- [0054 — A funded route states its own bounds](0054-a-funded-route-states-its-bounds.md) — an edition's quote sizes the hold, adds routing fields and receives the upstream's price.

- [0056 — An admin deletes a team](0056-an-admin-deletes-a-team.md) — the admin deletes a team with everyone in it, typing its name back.

- [0059 — Account verification](0059-account-verification.md) — one policy covers personal sign-ins.
- [0060 — Plugin tokens are revocable grants](0060-plugin-tokens-are-revocable-grants.md) — a kept token renews with use and signing out revokes it.
- [0061 — The app lists the member's computers](0061-the-app-lists-the-members-computers.md) — with its own pairings only, and each plugin's version.
- [0062 — Only an edition delivers notifications](0062-only-an-edition-delivers-notifications.md) — a self-hosted server offers and sends none.
- [0064](0064-personal-dsh-native-web-relay.md) — owners may open a personal DSH’s native Web through an outbound relay.
- [0065](0065-native-web-sessions-and-shell.md) — native Web runs in a same-origin shell, with idle sessions the computer can end.
- [0066 — A paired device manages its computer's automation tasks](0066-a-paired-device-manages-its-computers-automation-tasks.md) — `schedule/*` passed on for a personal computer, refused on a shared DSH.
- [0067 — Team DSH is removed](0067-team-dsh-is-removed.md) — shared DSHs, host tokens and the shared archive go; the relay serves a member's own computers.
- [0068 — Knowledge is its own module](0068-knowledge-is-its-own-module.md) — kept-together documents beside pages; pages keep html and svg.
- [0069 — Pages become artifacts](0069-pages-become-artifacts.md) — plugin archives become packages; knowledge documents stay documents in code.
- [0070 — The first visitor sets up the instance](0070-the-first-visitor-sets-up-the-instance.md) — no setup token; the sign-in page offers the first account.
- [0071 — Devices that trust each other reconnect in one trip](0071-devices-that-trust-each-other-reconnect-in-one-trip.md) — pinned channels skip commitments; an unlock outlives its channel.
- [0072 — Encryption records cross the relay as binary](0072-encryption-records-cross-the-relay-as-binary.md) — a small header and the raw record, passed on unchanged.
- [0073 — Seeded team resets use content generations](0073-seeded-team-resets-use-content-generations.md) — restore member content in place and fence late commits.
- [0074 — Relay presence and daily host activity](0074-relay-presence-and-daily-host-activity.md) — shared presence leases and retained daily host aggregates cross the management boundary.
- [0075 — Output capability is not a request default](0075-output-capability-is-not-a-request-default.md) — catalogue limits stay off uncapped requests while accounting reserves their full capability.
- [0076 — Usage exceptions settle automatically](0076-usage-exceptions-settle-automatically.md) — supplier evidence or local estimates replace team-admin usage reconciliation.
- [0077 — Team management holds what reaches others](0077-team-management-holds-what-reaches-others.md) — management groups named; team settings page; its presets split replaced by 0103.
- [0078 — Everyone enters a team on its home](0078-everyone-enters-a-team-on-its-home.md) — admins too open the Workspace home; a new team opens on its overview.
- [0079 — A preset names no model](0079-a-preset-names-no-model.md) — superseded by 0112: presets compose tools and prompts only; the session chooses its model.
- [0080 — A team model has a readable id](0080-a-team-model-has-a-readable-id.md) — model ids from the upstream name, unique per team; the team moves into the gateway path.
- [0081 — An editor's agent may write a document directly](0081-an-editors-agent-may-write-directly.md) — a space saves its editors' agents' changes at once, owner told, or reviews them.
- [0082 — A team's admin reads every artifact](0082-a-team-admin-reads-every-artifact.md) — admins open any artifact of their team; adding a version still follows sharing.
- [0083 — An account has a handle](0083-an-account-has-a-handle.md) — one required, instance-unique handle per account; mentions still save the id.
- [0084 — The app's token acts for its person](0084-the-apps-token-acts-for-its-person.md) — a token issued to the phone app is not an agent's; the plugin's still is.
- [0085 — An account uploads its avatar](0085-an-account-uploads-its-avatar.md) — avatars in object storage, readable by address; users.image holds where.
- [0086 — A team has an icon](0086-a-team-has-an-icon.md) — the admin's picture or a drawn background with initials; teams.icon holds which.
- [0087 — The server keeps Google's picture](0087-the-server-keeps-googles-picture.md) — a Google account's picture copied into avatar storage; no client loads from Google.
- [0088 — A member's email is theirs](0088-a-members-email-is-theirs.md) — teammates read a name and handle; only the team's admin reads emails.
- [0089 — A person chooses a drawn face](0089-a-person-chooses-a-drawn-face.md) — `users.image` holds `pf:` and a face; shuffle under the avatar.
- [0090 — A member's agent acts as they do](0090-a-members-agent-acts-as-they-do.md) — plugin and computer tokens act for their person; every change records actor, client, computer and session.
- [0091 — Editions supply primary member credentials](0091-primary-member-credentials.md) — verified external credentials issue normal member sessions; pending gates are removed.
- [0092 — A new document is proposed like a change](0092-a-new-document-is-proposed-like-a-change.md) — `POST …/knowledge/proposals` takes a space, folder names and a title; accepting makes the document.
- [0093 — Loops are driven by people](0093-loops-are-driven-by-people.md) — every step of a loop is a person's; agents draft, never exchange.
- [0094 — Agents draft loops, and the platform briefs them](0094-agents-draft-loops-and-the-platform-briefs-them.md) — an agent keeps drafts its person sends; an operator-configured model writes briefs and digests.
- [0095 — Teamwork serves coding agents other than DSH](0095-teamwork-serves-other-harnesses.md) — gateway keys and a CLI, Chat Completions only, supported once a pinned run passes.
- [0096 — Gateway keys](0096-gateway-keys.md) — superseded by 0101: a member's key, billed as theirs.
- [0097 — What the CLI opens](0097-what-the-cli-opens.md) — the Teamwork CLI's sign-in opens an allow-list; never the gateway; edition grants follow 0110 and 0127.
- [0098 — Installs are per computer](0098-installs-are-per-computer.md) — only models and the assistant arrive unasked (the assistant removed by 0112); a computer has what was installed on it.
- [0099 — The CLI publishes and installs skills](0099-the-cli-publishes-and-installs-skills.md) — the CLI's token writes skills alone; OpenCode installs stay local.
- [0100 — Team MCP servers are templates](0100-team-mcp-servers-are-templates.md) — superseded by 0108: headers named credentials each member kept locally.
- [0101 — Gateway keys belong to the team](0101-gateway-keys-belong-to-the-team.md) — admins issue them; each key metered on its own, with its own budget.
- [0102 — An archive instead of Recently deleted](0102-archive-instead-of-recently-deleted.md) — archived items stay readable; permanent deletion is explicit; nothing expires.
- [0103 — The catalogue is used in DSH](0103-the-catalogue-is-used-in-dsh.md) — members install and share in DSH; admins manage each kind on its own page.
- [0104 — An item's icon is read from its source](0104-an-items-icon-is-read-from-its-source.md) — the server reads plugin and skill icons when they are published.
- [0105 — Team presets depend on nothing](0105-team-presets-depend-on-nothing.md) — superseded by 0112: a preset is its prompt and tools, with no references.
- [0106 — A workspace list is a member's view](0106-a-workspace-list-is-a-members-view.md) — no team-wide artifact or loop list, even for admins; admins still open by link.
- [0107 — What waits on a person is the server's to say](0107-what-waits-is-the-servers-to-say.md) — one attention read for every client; seen marks synced across devices.
- [0108 — Teamwork is a remote MCP server, signed in by OAuth](0108-mcp-over-oauth.md) — `/mcp` runs the CLI's routes as tools; agents' sign-ins are read-only or read-write, for chosen teams.
- [0108 — Team MCP templates are removed](0108-team-mcp-templates-are-removed.md) — the community edition shares no MCP server; the `mcp` kind and its rows go.
- [0109 — Only actions leave their module](0109-only-actions-leave-their-module.md) — action counts, direct shares, continuous mentions and separate seen marks.
- [0110 — An edition may open its routes to the CLI](0110-an-edition-may-open-its-routes-to-the-cli.md) — `Host.CLIRoute` opens one edition route to the CLI; `Identity.Client` names each client.
- [0111 — An edition may give artifacts a runtime](0111-an-edition-may-give-artifacts-a-runtime.md) — one script injected after an HTML entry's doctype; the community edition injects none.
- [0112 — A session's team is its workspace](0112-a-sessions-team-is-its-workspace.md) — no team presets or assistant; the starting folder binds the team; admins use `/teamwork`.
- [0113 — A session is bound to a team once](0113-a-session-is-bound-to-a-team-once.md) — by its folder, or by its member at creation or later; never rebound.
- [0121 — A loop may cite a page version](0121-a-loop-may-cite-a-page-version.md) — protect its location separately from the request and check access on every read.
- [0125 — Discuss knowledge in loops](0125-discuss-knowledge-in-loops.md) — versioned citations, private questions and separate space management.

- [0095 — Loop guidance is evidence-backed advice](0095-loop-guidance-is-evidence-backed-advice.md) — on-demand actions and closing checks cite events; only people send and close.

- [0096 — Invitations apply before admission](0096-invitations-apply-before-admission.md) — every invited applicant needs final admin identity review, including admin-issued links.

- [0128 — Document titles for external agents](0128-document-titles-for-external-agents.md) — title changes under existing write grants.
- [0127 — Shared page data for agents](0127-shared-page-data-for-agents.md) — scoped reads and revision-checked updates without publishing.

The template:

```markdown
# NNNN. Title

> **Status:** Accepted · **Date:** 2026-01-31

(Status is Proposed, Accepted or Superseded by NNNN.)

## Context
What forced a decision, and what was true at the time.

## Decision
What was decided, in one paragraph.

## Consequences
What becomes easier, what becomes harder, and what is now ruled out.
```

An accepted record is not edited again except for its status; a changed mind
is a new record. A superseded record stays, with its status pointing at the one
that replaced it: the reasoning of a reversed decision is exactly what the next
reader needs.

- [0029 — Team assistant and inherited models](0029-team-assistant-and-inherited-models.md) — transactional provisioning and an explicit local-model choice.

- [0030 — Reviewed resources and history](0030-reviewed-resources-and-publication-history.md) — approval transactions, private plugin artifacts and immutable recovery; dependency pins replaced by 0104.
