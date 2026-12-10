# Community edition split

> **Status:** Current — the first release waits · **Updated:** 2026-12-10

How the open community edition, the public `dsh-teamwork/dsh-teamwork-platform`
(ADR 0005), and the closed edition built on it stay two repositories with one
open tree: what lives where, the boundary between them, and how open work
reaches the closed side.

## In one paragraph

**The public repository is the whole community edition; the closed one is the
same tree plus `premium/`.** Open work is done in the public repository and
merged into the closed one from `upstream`. A check in the closed
repository's gate fails when any open path there differs from the upstream
commit last merged, so an open file is never edited on the closed side. The
closed server is the open one with closed Go packages compiled in through
`server/edition` ([ADR 0014](../adr/0014-one-go-binary.md)), so a closed
feature adds code and never changes open code.

## What it gives

1. **Anyone can self-host the community edition from source**
   (ADR 0006), using `compose.yaml` or a locally built binary. The npm server
   package and release binaries remain unpublished until the first release.
   The [self-hosting runbook](../ops/self-hosting.md) gives the available commands. That gives one team the whole open product: sign-in by
   password, or by an emailed code over SMTP where one is configured, with
   Google optional; teams and invitations; team configuration; the model
   gateway; signing DSH in and syncing it from its Teamwork panel. `/manage` also
   provides account/team/model operations, daily and per-model token usage, and
   personal-DSH registration, presence, activity and versions through the shared
   visual system. It needs no Google, PostHog or Resend account.
2. **The public repository holds no closed code, no internal document and no
   secret.** Its history starts at the split ("Initial community edition",
   `49a2bb4`).
3. **The closed repository merges `upstream` without a conflict**, apart from
   the lockfile, which is regenerated rather than merged.

## Non-goals

- **A supported private deployment of the enterprise edition** (ADR 0004).
- **Keeping the closed repository's history in the public one.** It carries
  internal documents.
- **Changing the plugin's wire for the release.** The first release waits
  for it to settle.

## What goes where

**Usage and budget ownership is open** ([ADR 0021](../adr/0021-community-usage-and-budgets.md)).
The [implemented contract](usage-budgets.md) covers model reference prices,
Token-to-point conversion, team/member/provider budgets, reservations,
reports, exports and optional SMTP alerts in the community server and console.
These features run without a hosted account or
closed component. Hosted supplier accounts, purchased/promotional wallets,
payments, refunds and commercial reconciliation remain closed. This refines
ADR 0005's original grouping of usage and billing; its historical text stays.

| Part | Public `dsh-teamwork-platform` | Closed repository only |
| --- | --- | --- |
| `server/` | The whole server: every route, the model gateway, sign-in, the relay (ADR 0044), the schema and migrations of three dialects, and `server/edition`, the extension point | — |
| `apps/web` | The web frontend and public pages, and `mountWeb`, which an edition's web app composes (ADR 0041); `/privacy` and `/terms` from a build's `LEGAL_DIR` | The hosted service's legal text, `premium/docs/legal/` (ADR 0007) |
| `packages/shared` | The languages and the rule that picks one | — |
| `premium/server` | — | The closed binary: the open server with billing and the operator console registered, their tables and migrations |
| `premium/apps` | — | The closed web app (the open one composed, with the member pages it adds), the operator console and the mobile app, which reaches any server's relay (ADR 0044) |
| Brand | `docs/brand/icon.svg`, `docs/design.md`, the exported icons; the name and mark are not licensed (ADR 0005) | — |
| Docs | `docs/`, the open ADRs | `premium/docs/`: positioning, the SaaS route, ops, legal, ADRs 0003 and 0004 |
| Agent instructions | `CLAUDE.md`, `AGENTS.md` | `premium/CLAUDE.md`, read before touching `premium/` |
| Changelog | `CHANGELOG.md` for the open product | `premium/CHANGELOG.md` |
| Self-hosting | `server/Dockerfile`, `compose.yaml`, the npm packages and release binaries (`.github/workflows/release.yaml`) | — |
| Licence and contributing | `LICENSE` (Apache-2.0), `NOTICE`, the README's DCO request, CI on pull requests | `premium/LICENSE`, proprietary |
| Deployment | — | The Railway services and their runbook in `premium/docs/ops/` |

**The closed path is `premium/**`.** Nothing else in the closed repository
may differ from the public one.

**A closed table refers to an open row by its id alone**, with no foreign
key, and a closed package never queries an open table: what it needs of one
comes through `edition.Host` (`Users`, `Bearer`, `Session`). Its migrations
are its own, applied after the open ones and recorded under its name, so the
two histories never interleave. Keeping such references whole is the closed
code's job; where closed rows must follow an open row's deletion, that is an
extension point, built with the first feature that needs it.

`pnpm-workspace.yaml` lists `premium/apps/*`, `premium/packages/*` and
`premium/server` in both repositories. pnpm skips a glob that matches
nothing, so the public repository carries the lines harmlessly and the file
never diverges.

## The hosted home page

The open server's `/` is the landing page on every instance (ADR 0007), and
each deployment publishes its own legal pages from `LEGAL_DIR`; the hosted
service's web app (`premium/apps/web`) renders `premium/docs/legal/` itself. A self-hosted instance
built without one publishes neither, so no open page links legal text that
names Shushuo.

## How the two stay in step

- **Open work happens in the public repository.** A pull request there runs
  the full gate in CI, so outside contributions get it too.
- **The closed repository takes it with `git merge upstream/main`** and then
  `pnpm install`, which regenerates the lockfile. Its gate then runs
  `premium/scripts/lint-edition.mjs`, which finds the last upstream commit
  merged into `HEAD` and fails when any path outside `premium/` and the
  lockfile differs from it. Measuring against the last merged commit, not
  upstream's tip, keeps the check green while a new upstream commit waits. A
  conflict outside the lockfile means an open file was edited on the closed
  side; the fix is to move that edit upstream.
- **A closed feature never edits an open file.** Where open code must call
  it — a sign-in door, an authorization check, an audit sink — that
  extension point is added upstream first, as an open change with a working
  open default, in the same piece of work as the closed feature that fills
  it. `server/edition` is the first: routes, tables and migrations.
- **The plugin** states the oldest server version it works with. Once the
  open surface is maintained, the server's wire only grows, so a newer server
  never breaks an older plugin.

## What is left: the first release

Gated on the plugin's wire having settled.

- Make the plugin repository public, relicensed Apache-2.0: a `LICENSE` file
  and `"license": "Apache-2.0"` in its `package.json`.
- Tag a `v<version>` in the public repository, which publishes the npm
  packages, the release binaries in a GitHub release and the image, with its
  `CHANGELOG.md` entry. `v0.1.0` published the image only, and `v0.1.1`
  staged its npm packages for approval instead of publishing them.
- The developer moves the public repository's stage line to Maintaining, and
  the closed repository's line for the open surface with it (ADR 0005).

## How it is verified

- **CI on every pull request** runs the gate and the plugin's end-to-end test
  on Linux in both repositories. Platform alone packs the community release
  and installs it with `npx` in one Linux job, and runs a `self-host` job that
  builds `server/Dockerfile`, starts `compose.yaml` with no `.env`, and checks
  the server answers and keeps its data across containers. The closed repository
  retains all integrated build/database checks without repeating community
  distribution checks. A newer run cancels an older one for the same pull
  request or branch.
- **`lint:edition` passes in the closed repository** and fails when an open
  file is edited there.
- **The public repository's history** is the one initial commit and what was
  merged since; the tree was scanned for secrets at the split.
