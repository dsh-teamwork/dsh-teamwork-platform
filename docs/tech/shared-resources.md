# Shared resources

> **Status:** Current · **Updated:** 2026-12-18

Members publish plugins, skills and MCP servers directly to their team's
catalogue. A member installs an item on each of their computers, where it
follows its latest version or stays pinned to one; an admin may mark an item
recommended at one version, which installs nothing
([ADR 0098](../adr/0098-installs-are-per-computer.md)). Immutable publication
history backs both. A team has no presets and no built-in assistant
([ADR 0108](../adr/0108-a-sessions-team-is-its-workspace.md)): a session runs
on DSH's own preset, and what a team brings reaches it through the session's
team ([session team](session-team.md)).

## Ownership

The community server owns authorization, publication history and private
packages. Members share from DSH's Teamwork panel or the Teamwork CLI and
install on each computer from its panel (a computer's settings in My DSH only
show what it has); the console has no member catalogue (ADR 0103). Team
management's catalogue pages (`apps/web/src/pages/team/assets.tsx`, one per
kind) are where an administrator recommends, withdraws, edits the team's own
items and opens the version history. Server field issues remain with the
draft for correction.

The DSH plugin owns local inspection, package preparation and authenticated
package download. Its panel's Plugins page also lists readable
profile-installed bundles and offers Share to Teamwork: the host resolves the
package by name and version, prepares an exact preview without uploading,
publishes after the member's confirmation and attempts a sync. Browser
requests never carry a local directory. Closed editions reuse these features
through their merged community server.

Team creation writes the team, its founding membership and its icon in one
transaction; it seeds no resource. An administrator manages the team from
`/teamwork` or the console ([session team](session-team.md), "Administration
in `/teamwork`"). Provider credentials and newly generated account passwords
use secure console forms, not chat. Existing local plugin installations are
protected; replacing or upgrading them uses the local DSH plugin manager and
its confirmation flow. Publishing a new plugin version does not silently
install it on anyone's computer.

## Team asset publication and selection

Member-owned plugins, skills and MCP servers enter their team's catalogue after validation.
The asset keeps its owner and logical config ID. Writes validate the base
version and same-team references. The catalog change, immutable revision and
package publication commit together. A new asset published from a computer's DSH is installed on that computer in the publication transaction; one published from the browser is installed nowhere. Owners and team admins can archive a config, which
removes it from the catalog and keeps the installs that already refer to it. An active owner can publish again under the same name after withdrawing their own asset. Administrative archives, membership removal and account deletion block same-name reactivation, including after a member rejoins. Removing a member archives their assets and deletes their installs.

A computer has only what was installed on it. `asset_installs` holds one row
per team, member, item and computer (a relay host, `docs/tech/relay.md`), in
one of two modes: `latest` follows the item's current version and `pinned`
keeps one version. `GET /api/configs` finds the caller's computer through the
relay host whose `grant_id` is the plugin token's sign-in, and delivers the
team's models and the items installed there. A computer not known yet (one
that has not connected to the relay, a browser, a cloud computer's token)
gets models alone. Installing an item installs nothing else. The rows go with the computer, the member's membership, the item,
the account and the team.

`PUT /installs/{id}` with `{mode, version}` and `DELETE /installs/{id}` name
no computer: the server takes the caller's from its plugin sign-in, and
answers 409 `host_unknown` from a browser or before that computer has
connected. So only the computer installs, from its DSH panel's "More from the
team"; the console's computer settings in My DSH read what it has through the
relay (`teamwork/catalogue`) and install nothing. A withdrawn item installs nowhere new and stays where
it is. `GET /catalogue` answers the caller's installs on every computer, how
many members have each item on a computer, the withdrawn items the caller may
still see, and, for a plugin, which computer is asking.

An administrator's recommendation is `team_configs.recommended_version`,
set with `PUT /recommendations/{id}` (`{version}`, 0 clears it), on any
item that is not withdrawn. It is a label naming a version, never
an install, and a recommendation behind the latest version waits on the
administrator to move it. Setting it leaves the item's update time alone, and
its history is the item's.

Legacy team configurations remain in the sync snapshot. Existing submissions
remain readable by their author or the team administrator. Pending and
rejected records do not enter the catalog.

## Private plugin packages

A local plugin is an npm-compatible archive stored privately through the
local-directory or S3 provider, not public web assets or public npm. An existing
public npm package can still be shared by exact package name/version.

`server/internal/objectstore` owns byte storage in both editions (ADRs 0033 and 0034).
Community deployments default to `<data>/artifacts`; all member processes in
an S3 deployment use the same private bucket. Relative keys are
`teams/{teamId}/plugins/{packageId}.tgz`, independent of team names or filenames.
An edition keeps its own objects in the same store under `teams/{teamId}/{kind}/{id}`
(`edition.Host.Objects`, ADR 0042), never under `plugins`.
Both IDs are validated; the team comes from authorized database metadata.
No bucket URL or credential reaches
the client. Management-only processes do not initialize package storage.

Before serving, member/combined processes scan database packages in bounded
batches, verify current objects and copy missing team-scoped objects from the
old `<packageId>.tgz` layout. Copies are checked against the database size and
SHA-256 before and after writing. An existing corrupt destination, corrupt or
missing source, or storage error stops startup; no older copy overwrites a
conflicting destination. Sources and database records are retained. The pass
is safe to repeat and logs `package paths verified` with its verified row count.
It reads all referenced bytes, so startup time grows with the retained data.

For an offline preflight, use the same database, secrets and storage settings
with `--migrate-artifact-paths`; it verifies/migrates the configured local or S3
store and exits without serving. This is separate from the provider-copy command
below. Authenticated reads also migrate a missing team-scoped object, so an old
process writing a flat object during a rolling upgrade does not strand it.
Only a missing object allows this fallback, never an access/network error.
Downloads and exports verify the exact bytes they serve against the database.

Keep flat source objects and a consistent database/store backup until all old
processes have stopped and recovery has been checked. Team prefixes support
inventory and eventual cleanup, but are not an authorization or retention rule:
pending uploads and historical revisions can still reference objects. This release
does not add automatic cleanup. Unreferenced flat objects are left untouched.

| Variable | Meaning |
| --- | --- |
| `ARTIFACT_STORAGE_PROVIDER` | `local` (default) or `s3`; unknown values fail startup |
| `ARTIFACT_LOCAL_DIR` | Optional local directory; defaults to `<data>/artifacts`; also the migration source |
| `ARTIFACT_S3_BUCKET` | Required S3 bucket name; use a dedicated private bucket per installation |
| `ARTIFACT_S3_REGION` | Required signing region, including `auto` where the compatible provider specifies it |
| `ARTIFACT_S3_ENDPOINT` | Optional HTTPS origin; absent uses AWS's regional endpoint |
| `ARTIFACT_S3_ACCESS_KEY_ID`, `ARTIFACT_S3_SECRET_ACCESS_KEY` | Required server-side credentials with object read/write/delete permissions |
| `ARTIFACT_S3_SESSION_TOKEN` | Optional token for temporary credentials |
| `ARTIFACT_S3_PATH_STYLE` | Boolean, default `false` (virtual-host addressing); set to the bucket provider's required style |

An explicitly selected S3 provider never falls back to local disk. Incomplete
configuration fails startup; access/network failures fail the operation without
publishing metadata. Before serving, an S3 user process writes, reads and removes
a random probe; failed access prevents readiness. Runtime scratch files still
use the OS temporary directory and are removed after use. The root HTTP
healthcheck does not continuously probe the bucket.

To migrate an existing local installation, stop all writing instances and take
a consistent database and storage-directory backup. Run the matching binary
with the same database/secrets, S3 environment variables and
`--data <existing-data> --migrate-artifacts`. The command exits without serving,
reads either local layout, writes team-scoped keys and verifies source and destination size and
SHA-256. Missing or corrupt bytes abort with the package ID. It is safe to retry;
source files and metadata are never deleted. Only switch all member instances to
S3 after a successful run. Verify an authenticated download and backup export,
then repeat the download after a restart. If no package rows exist, no byte
migration is needed. Preserve source backups until recovery has been tested.

To roll back after S3 has accepted new uploads, stop writers and copy **all**
current bucket objects back to the local package directory, preserving keys;
verify the database digests before selecting `local`. Merely changing the provider
would make newer archives unavailable. Storage is not replicated automatically.
Rolling back to a binary from before ADR 0034 additionally requires verified
flat copies of **every** current `teams/{teamId}/plugins/{packageId}.tgz`
object at `<packageId>.tgz`, including uploads made after the upgrade. Stop
writes while preparing those copies and retain the scoped objects.

Limits are 10 MiB compressed, 64 MiB expanded and 2000 archive entries. Local
previews inspect actual packed bytes before upload. The host packer applies
npm's packlist rules in process, without npm, lifecycle scripts or any
subprocess, and reads standard tar extensions. Browser previews refuse tar
extensions they cannot interpret. The server independently checks tar/gzip
integrity, package identity, version, duplicate or unsafe paths, links/special
files, sensitive filenames and recognizable private-key/token patterns. Archive
inspection never executes plugin code. Server checks use the effective entry
paths. A secret scan
reduces accidental exposure; it cannot certify arbitrary source code safe.

Uploads use bounded streams, private temporary files and atomic finalization.
The server calculates the digest. A team/package/version upload cannot be
replaced with different bytes. Pending bytes are accessible only to their
author and team administrators. Once published, current team members may
fetch them; removal revokes the next request. Responses are private/no-store.
Publication and backup export verify the stored bytes against their digest.

The host downloads through authenticated HTTPS (or local loopback), verifies
the digest, retains a private content-addressed local archive and passes its
path to DSH's plugin manager. Credentials do not reach npm or package code.
Installation starts disabled and applies the existing configuration-conflict
checks before activation. Account/config changes during download invalidate
installation confirmation. Temporary preparation directories are discarded;
installed archives remain available for subsequent package-manager operations.

`/teamwork install <configId>@<version>` installs a team plugin only while
the team still pins that version, so a sync that moved the pin after the
member read it is refused; without `@version` it selects the current entry.

## History, export and restoration

The history page is a newest-first timeline with deterministic pagination
(50 rows), kind/resource/author filters and a time range (any, the last 7 or
30 days, or whole local days). The version live now is marked; any other
opens to show, field by field, what restoring it would change. The API's time
range stays UTC instants with an exclusive end; the console turns a chosen
last day into the start of the next.

Administrators export an individual historical resource as `manifest.json`
plus, for an uploaded plugin, its private archive in a gzip tar backup. The
manifest includes the historical content, package metadata and digests. A
plugin pinned from npm remains a versioned reference, not mirrored registry
contents. Provider keys, login credentials and whole local profiles
are not included.

An administrator can restore a historical team configuration against its
current base version after reference and package checks. The operation creates
a new version and can recover a deleted team configuration under its existing ID.
A member-owned asset keeps its version history. Its owner can publish a revision
and a team administrator can change which version is selected as the default. Members use a historical revision by selecting it in the catalog.

Publication versions and packages are retained. This application history is
not protection from losing the database or disk: infrastructure backups must
capture the database and package directory or S3 bucket consistently and preserve the
configured signing/encryption secrets securely. A full data-directory backup
includes generated `secrets.json`; tenant resource exports never do. A
stopped-server copy/restart recovery check verifies the retained state. Cross-team sharing, automatic
upgrades, scheduled backup jobs, configurable retention, backup-bundle import
and whole-team rollback are outside this implementation.

Deploy the updated server before clients that use direct publication. Preserve
a database and package-store backup from before enabling uploads. A binary
rollback against the upgraded database is unsafe because the former snapshot
reader would include member uploads in every member's sync. For a full
rollback, pause writes, preserve a copy of the upgraded database and packages
for recovery, then restore the pre-upgrade backup with the former binary.

## HTTP surface and validation

The wire contract is `api/openapi.yaml`; the console types are generated from
it. The plugin also validates synced current and pinned historical data.

| Route under `/api/teams/{teamId}` | Responsibility |
| --- | --- |
| `GET /submissions`, `GET /submissions/{id}` | Authorized legacy history |
| `POST /configs`, `PATCH /configs/{id}` | Validated publication and version-checked updates |
| `GET /catalogue` | The caller's installs, how many members have each item, the withdrawn items they may see, and the calling computer |
| `PUT /installs/{id}`, `DELETE /installs/{id}` | From a computer's plugin, install an item there following its latest version or pinned, or remove it |
| `PUT /recommendations/{id}` | Recommend at a version, move or clear the recommendation |
| `POST /packages` | Bounded private upload |
| `GET /packages/{id}`, `GET /packages/{id}/download` | Authorized metadata and immutable bytes |
| `GET /history` | Filtered immutable publication history |
| `POST /history/{id}/restore` | Administrator restores a historical team configuration |
| `GET /history/{id}/export` | Administrator exports a resource and its private plugin archive |

Tests cover team boundaries, direct publication, transaction rollback, version
pinning, legacy history, archive access, restoration, and exact plugin package
downloads. The DSH integration test publishes a locally prepared plugin,
recommends it, checks that a computer it was not installed on does not sync
it, and verifies the downloaded bytes.
