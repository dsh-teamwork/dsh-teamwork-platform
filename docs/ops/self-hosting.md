# Self-hosting the community server

> **Status:** Current · **Updated:** 2026-12-10

Run a community instance, connect a member's DSH, and retain the database,
private plugin bytes and secrets across upgrades.

## When to use it

Use this runbook for a team running its own server. The hosted service at
`https://www.dshteamwork.com` is operated separately. Its relay, mobile App and
commercial wallet/payment services are not deployed by this repository.

Each `v<version>` tag publishes the same server three ways
(`.github/workflows/release.yaml`): the image `ghcr.io/dsh-teamwork/server`
(amd64 and arm64), `npx @dsh-teamwork/server` on npm with provenance, and
binaries with `SHA256SUMS` on the GitHub release. A source build is the fourth
path. Verify a downloaded binary against `SHA256SUMS` before running it.

## Start an instance

With Docker and Docker Compose, download `compose.yaml` into an empty folder.
Compose pulls the image tagged `latest`, the last stable release; set `image:`
to a version tag to pin one:

```sh
mkdir dsh-teamwork && cd dsh-teamwork
curl -fsSLO https://raw.githubusercontent.com/dsh-teamwork/dsh-teamwork-platform/main/compose.yaml
docker compose up -d
docker compose logs server
```

In a checkout of this repository, `docker compose up -d --build` builds the
same image from the source instead and tags it with that name.

Compose publishes port 3000 by default and retains `/data` in the `data` volume.
Set `PORT` in a `.env` beside `compose.yaml` to change the published port.
The in-container port remains 3000. The volume contains the SQLite database,
generated secrets and, by default, private plugin archives.

Without Docker, `npx @dsh-teamwork/server` (Node.js 18 or later) or a release
binary, such as `dsh-teamwork-<version>-linux-x64`, runs the server directly.
For source builds, use the Node version from `.nvmrc`, pnpm 10.18.1 and the Go
version from `server/go.mod`:

```sh
pnpm install --frozen-lockfile
pnpm build
./server/dist/dsh-teamwork
```

Each listens on `127.0.0.1:3800` and keeps private data in `~/.dsh-teamwork`,
outside the source checkout. Use the binary from a service manager for a
persistent source installation. `--data` selects its private data directory.
Without `DATABASE_URL` it uses SQLite; migrations apply before serving.

Open the instance and create the first account: until one exists, the sign-in
page offers nothing else, to whoever arrives first (ADR 0070), so do it before
the address is shared. Then create
a team in `/teams` and add members by email. Without SMTP, new local accounts
receive an initial password to change on first sign-in. No Google, analytics or
mail account is needed for a local password installation.

## Configure the public address and sign-in

Each setting is an environment variable. Compose also reads `.env` beside its
configuration file.

| Setting | Purpose |
| --- | --- |
| `APP_URL` | The exact origin members open and browsers use for authorization. |
| `CONTENT_URL` | Optional origin agents' artifacts are served from, on a domain of its own pointed at this server; absent means `APP_URL`, sandboxed. |
| `HOST`, `PORT` | Source binary listener; Compose fixes its internal listener. |
| `DATABASE_URL` | Optional Postgres, MySQL or SQLite URL; absent means local SQLite. |
| `SMTP_URL`, `AUTH_EMAIL_FROM` | Email sign-in codes instead of password-only sign-in. |
| `REVIEW_SIGN_IN` | `address:123456`: an app store reviewer's address, sent no mail, signs in with that fixed code; needs `SMTP_URL`, and is unset once review is over. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Optional Google sign-in client. |
| `AUTH_SECRET` | Optional session-signing secret; otherwise retained in the data directory. |
| `PROVIDER_KEYS_SECRET` | Optional provider-key encryption secret; otherwise retained in the data directory. |
| `ADMIN_EMAILS` | Explicit instance administrators, independent of team roles. |
| `SERVICE_ROLE` | `combined` by default; `user` or `manage` separates surfaces. |

For non-loopback access, serve HTTPS through a TLS proxy and set `APP_URL` to
that origin. For a Compose instance on local port 3000, one Caddy command is
`caddy reverse-proxy --from teamwork.example.com --to localhost:3000`.
Register the matching OAuth callback with Google if using that sign-in method.

In each member's DSH plugin, change the server on Teamwork's sign-in screen to
`APP_URL` and authorize. The plugin refuses plain HTTP except on loopback.
Changing servers drops the old plugin login/resources.

Admins enter providers and keys in the team's Models page. Keys are encrypted
under the provider secret. Private provider addresses and plain HTTP require
`ALLOW_PRIVATE_PROVIDERS=true`, enabled by default in Compose for trusted local
networks. Use `false` on an instance shared with untrusted people. Provider
address policy is separate from the plugin's HTTPS requirement.

The platform's own model is optional and off by default. Set all three of
`PLATFORM_MODEL_URL` (an OpenAI-compatible base, such as
`https://api.deepseek.com`), `PLATFORM_MODEL_KEY` and `PLATFORM_MODEL` to have
loops briefed, their replies summed up for the owner, and a sentence read into
a new loop (ADR 0094). The instance pays for it, not a team: each member's
steps may call it 200 times a day, and a loop's text, its replies and the
team's member names reach that provider. Setting only some of the three stops
the server at start.

## Retain private packages

The default `ARTIFACT_STORAGE_PROVIDER=local` stores archives under the data
directory's `artifacts/`, or `ARTIFACT_LOCAL_DIR` if specified. A disposable
container directory is not retained storage. Multiple package-serving processes
must read the same bytes; independent volumes do not provide a shared store.
The same storage keeps the pictures members upload as their avatars, under
`avatars/`, so a backup that leaves it out loses those too.

For S3-compatible private storage, configure the supported `ARTIFACT_S3_*`
settings and follow the verified offline migration in
[team assistant storage](../tech/team-assistant.md#private-plugin-packages).
The service never falls back to local disk after S3 is explicitly selected.
The database keeps package metadata; a database backup alone cannot recreate
private archives. The same store keeps the files of artifacts
(`teams/{teamId}/pages/…`) and knowledge attachments
(`teams/{teamId}/knowledge/…`), so back it up with the database.

Both providers organize retained objects as `teams/{teamId}/plugins/{packageId}.tgz`;
an edition that stores its own objects adds `teams/{teamId}/{kind}/{id}` beside them.
Before a member process serves, startup verifies referenced bytes and copies
missing scoped objects from the old flat layout, retaining sources. The offline
`--migrate-artifact-paths` command runs the same pass. Preserve flat sources until
old writers retire; a rollback to a flat-key binary also needs verified flat
copies of uploads created after the upgrade. This is separate from copying a
local store into S3; use the linked storage contract for both procedures.

Instance management is a separate privilege. Use `ADMIN_EMAILS` and `/manage`;
see [system management](../tech/system-management.md) before separating roles
or placing services on different origins.

## Verify the installation

1. Open the console, create the first account and a demonstration team. Check
   that the new team's assistant preset exists.
2. Add a test provider/model and a member. Sign in as that member in DSH, sync,
   select a preset and create a session. A model call should reach your chosen
   provider through the gateway.
3. Submit a demonstration preset as a member. Verify the member has no publish
   action; approve as the team admin and confirm it appears after sync.
4. Submit a harmless private plugin, review the archive identity/digest and
   approve it. An authenticated member download must match the recorded digest.
5. Open publication history, compare revisions and export a resource backup.
   Restart the server and repeat the private download to verify persistence.

Resource publication is not local installation. Existing DSH plugin packages
continue to use the host's own update and approval flow.

## Upgrade and recover

Archived pages, loops and documents remain recoverable until explicitly deleted. Permanent deletion removes the live content and its access paths. Storage cleanup jobs survive process restarts and retry when object storage is available. Offline backups expire on the operator's retention schedule. Before serving a restored snapshot, replay database changes through the recovery point containing subsequent deletions and restore the corresponding object-store state. An older snapshot alone cannot identify content deleted after it was taken.

Before an upgrade, stop writers and capture a consistent backup of the database,
private package directory or bucket, and generated/encryption/signing secrets.
Use the database's supported backup mechanism and retain all archive objects
referenced by that snapshot. Keep the deployment configuration securely too.
A console resource export is scoped to team resources, not a full operator backup.

Pull the reviewed image (`docker compose pull`, then `docker compose up -d`)
or build the reviewed revision, retain the same storage and secrets, and
restart.
Append-only migrations run before serving. Check startup diagnostics and repeat
the verification above, including a retained package's authenticated download.
Do not rotate signing or provider-key secrets as part of a routine upgrade.

Before rolling back a binary, check whether its schema and accounting invariants
still support the database. Migrations are never edited or reversed manually;
prefer a forward fix. Restore a full database-and-storage snapshot only with
writers stopped and with the understanding that later writes will be lost.
The storage migration's rollback procedure also requires all retained objects.
