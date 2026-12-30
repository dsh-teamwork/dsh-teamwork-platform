# Relay and pairing

> **Status:** Current · **Updated:** 2026-12-19

How a phone or a browser reaches a DSH through the server, end to end
encrypted ([ADR 0044](../adr/0044-the-relay-and-shared-dshs-are-open.md); the
hosted edition's ADRs 0008 and 0009 first shaped it): the relay, how the plugin and the app each authenticate,
the pairing table, the frames the relay moves, the allow-list in the plugin,
encrypted transport, push notifications and release constraints.

## The route in one paragraph

The relay (`server/relay`), mounted by every binary, holds two kinds of WebSocket:

- one from each running DSH, opened by the teamwork plugin with the Bearer
  token it already has;
- one from each phone, opened by the app with a token of its own.

A phone is joined to a DSH only through a **pairing**: a row the member
created by scanning a code that DSH showed, revocable from either side and
re-read on every connection. Both devices also pin each other's locally
generated identity keys after explicit verification (the hosted edition's ADR 0018). The relay
forwards opaque encrypted records; the plugin decrypts and checks each method
against its allow-list (the hosted edition's ADR 0009) and replays it against DSH's own
Remote API on loopback, as the answering identity it obtained in-process. The
replies travel back the same way. The relay authenticates both ends, checks
pairings, counts and drops frames, and never parses DSH's wire.

## Goal

The hosted edition's smallest useful version works end to end:

- a member pairs a phone with their computer;
- from the phone they list that computer's sessions, start or open one, send a
  message, follow the output live, and answer the agent's questions and
  approvals;
- the phone is notified when something waits for them;
- revoking the pairing cuts the phone off at once.

## Non-goals of this plan

- **Driving another member's DSH.** A pairing joins one person's phone to one
  of their own computers. A DSH a team shares, Team DSH, was built and
  removed again ([ADR 0067](../adr/0067-team-dsh-is-removed.md)).
- **Hiding model inputs from the model gateway.** End-to-end encryption covers
  the phone-to-computer channel. Team-model context still passes through the
  hosted gateway; local and enterprise-direct models have their own routes.
- **Storing session content on the service.** The relay keeps only
  connection and pairing metadata. The one exception is an artifact an agent
  publishes with the plugin's `teamwork_artifact` tool, which the plugin uploads
  to the server itself, outside the relay ([artifacts.md](artifacts.md),
  [ADR 0052](../adr/0052-pages-are-uploaded-when-made.md)).
- **More than one relay instance.** Routing a phone to the instance that holds
  its DSH's socket is deferred until one instance is not enough. A single
  instance on Railway is the starting point.
- **The cloud agents and the Lark bot.** They reuse this channel later; the
  channel is not shaped for them now.

## What is added, and where it lives

| Piece | Where | Edition |
| --- | --- | --- |
| The relay: WebSocket endpoints for plugins and phones, pairing checks, envelopes, push, and `GET /api/relay` | `server/relay`, an extension every binary's main imports, served under `/relay` on the server's own port | Open |
| Pairing and device tables | `server/internal/db/schema/relay.go`, migrated with the rest of the open schema | Open |
| The plugin's outbound connection, pairing panel and allow-list | `dsh-teamwork/dsh-teamwork` (`src/relay.ts`, the Teamwork panel) | Open |
| The client: the encrypted channel, the frames, the live client, a computer's sessions over any link to its DSH (`src/dsh-sessions.ts`: the relay's channel is one, a server that reaches a computer itself another) and DSH's Remote API read into a client's shapes | `packages/relay-client`, imported by the web console and the app; its tests run on Node, and `server/e2e` drives it against the real plugin | Open |
| The app | `premium/apps/mobile` where that directory exists, from seed's Expo app | Closed; it reaches any server |

The relay mounts through `server/edition` like a closed extension, so it reads
the server's own database and opens tokens with the same `AUTH_SECRET`,
needing no call elsewhere on a connection.

## Identities and tokens

- **The plugin** connects with the Bearer it already holds ([ADR 0001](../adr/0001-plugin-sign-in.md), [ADR 0060](../adr/0060-plugin-tokens-are-revocable-grants.md)), kept across restarts, so a computer is back online as soon as DSH starts.
  On first connection the relay records a **host**: the member's id, a stable
  `hostId` the plugin generates and keeps beside its cache, the machine's
  name, and the DSH version, plugin version and operating system it reports,
  each refreshed on every connection. Its hello is `{ t: 'hello', token,
  clientId, name, dshVersion, pluginVersion, os, teams }`; `os` is `macos`,
  `windows` or `linux`, any other value is refused 4400, and a plugin that
  leaves it out (an older one, or a system the relay names none for) is
  recorded with none. `pluginVersion` is the Teamwork plugin's own version
  ([ADR 0061](../adr/0061-the-app-lists-the-members-computers.md)); one too old
  to send it is recorded with none, an empty one refused 4400. The phone's list of pairings
  carries it as `hostOs` and the console's computers as `os`, for each to show
  beside the computer's name. The phone's list also carries `hostLastSeenAt`,
  the host's `last_seen_at`, so it can say how long an offline computer has
  been away.
  `teams` is the array of team IDs enabled on this computer. An older plugin omits it, which resets the stored value to null (unknown); an empty array means no teams are enabled. When a local toggle or membership sync changes the set, the plugin sends `{ t: 'teams', teams: [...] }` on the existing socket. On either report, the relay stores only IDs of teams the member currently belongs to. An invalid report is refused. A `teams` update publishes `presence` so the member’s consoles read the list again.
  One socket holds a computer at a time: a second hello with the same
  `clientId` replaces the first, which closes 4409, so a computer whose old
  socket the relay has not yet noticed is dead comes back at once. A plugin
  replaced this way, typically a second DSH on the same home, dials again
  about every half minute with `standby: true`; the relay refuses such a hello
  with 4409 while another socket holds the computer and admits it once none
  does, so two DSHs never take turns and the computer stays online after
  either quits. Consoles and the app read the computers again on every
  `presence` frame, and a read already under way when one arrives reads once
  more, so a quick leave and return never leaves a computer shown offline.
- **Operator presence and daily activity** are shared through the database, not
  an internal call to the member process ([ADR 0074](../adr/0074-relay-presence-and-daily-host-activity.md)).
  `presence_expires_at` is set on connection and refreshed by the existing
  keepalive; a clean current-socket departure expires it and a crash expires
  when the lease ends. One host-day row per computer and UTC day records an
  accepted connection and its latest reported versions. A collection marker
  separates pre-collection days from real empty days. Aggregate Host reads
  expose counts and version labels, never account, host or machine identities.
- **The app** signs in through the website the way the plugin does ([ADR 0001](../adr/0001-plugin-sign-in.md)):
  PKCE and a code. It receives its own Bearer, with `via` naming the app. The
  token says who the person is. On its own it reaches no computer.
- **The web console** is a client too, from the server's own origin: no
  token, its session cookie instead. The relay's HTTP routes take the cookie
  when no Bearer is sent (a write only from this site), and `/relay/phone`
  takes a hello without a token only when the upgrade's `Origin` is
  `APP_URL`, re-opening the cookie at every ping as it re-opens a token.
- **A pairing** is what lets an app token reach a host. Every phone frame
  names a `pairingId`. The relay accepts the frame only if three things hold:
  the pairing belongs to the token's subject, it is not revoked, and its host
  is connected.
- **Team membership** is re-checked when either end connects, as every team
  rule is (`edition.Host`'s `Users.InTeam`, in `server/relay/relay.go`): the person must be in at least one
  team (a person may be in several, [ADR 0013](../adr/0013-one-person-many-teams.md)). Someone removed from their
  last team loses the mobile entry at their next connection. Revoking their pairings
  closes any socket still open. Remote access and the host list remain per person. `GET /relay/hosts` includes `teams: string[] | null` on each row; a team console displays the row only when its team is included or the value is unknown. This is not an authorization check: the phone still lists the computer, and pairings do not change.

## Pairing

1. The desktop creates a locally gated, two-minute pairing ceremony and asks
   the relay for a single-use six-letter code. Its QR link also pins the
   desktop identity public key. The phone can scan or type the letters.
2. The same-account phone redeems the offer with its own relay admission
   credential. The relay binds the pending row to that account and credential
   and permits opaque handshake records; pending never authorizes business calls.
3. Both devices exchange commitments to their identity keys and fresh 32-byte
   random salts, then reveal and verify them. They authenticate those identities
   with libp2p Noise XX, binding the complete transcript to the pairing and channel.
4. Both screens display the same eight-digit safety code. The member compares
   it, confirms on the phone, then approves on the desktop. The desktop saves
   local trust before confirming with the relay; the phone saves trust only
   after the encrypted desktop acknowledgement. Neither trusts server confirmation
   alone. No business request is admitted until this ceremony completes.
5. Future channels pin both saved keys and use a fresh Noise handshake without
   another safety-code ceremony, and without the commitments either: a pinned
   channel's first packet is Noise's ([ADR 0071](../adr/0071-devices-that-trust-each-other-reconnect-in-one-trip.md)).
   Changed or missing keys require pairing again; old plaintext pairings
   cannot silently become trusted encrypted devices.
6. Desktop revocation closes the channel and persists local trust removal before
   asking the relay. Phone revocation first asks a connected desktop for an
   encrypted acknowledgement that trust was removed. When the relay answers that
   the desktop is offline (or no longer paired), the phone forgets the desktop
   and revokes through the relay alone, so a computer that never returns can
   still be removed; the desktop drops that phone's trust the next time it
   lists its pairings, since a revoked pairing is absent from the list. The
   relay's own revocation immediately cuts routing either way.

Pair redemption is limited to ten requests per member per ten-minute window.
The hosted edition's ADR 0020 binds relay admission to
the handset as well as its account. MobileKeys stores a separate 32-byte random
relay credential per server/account, generated with getRandomValues and reused
across sign-out and token renewal. Corruption or unavailable secure randomness
fails closed. The relay sees this credential but stores only its purpose-separated
HMAC under AUTH_SECRET as device_key_hash. It is not an E2EE private key.
List, revoke and socket attachment require both account and credential matches;
check before takeover so another handset cannot enumerate, revoke or detach the
original phone. A reconnect from the same handset may replace its own socket.
Multiple phones may independently pair with the same computer. Both pending and
confirmed rows admit the bound phone's opaque records, so safety-code verification
can complete before approval. Desktop local key verification still admits business
traffic. A malicious relay can deny service but cannot use this credential to
impersonate a pinned E2EE identity. No identity private key or transport key is uploaded. Mobile stores account/server-scoped secrets in
SecureStore, with a separate small entry per peer. The development-only web
build uses localStorage and does not have the native app's key-storage boundary.
The plugin atomically writes its seed and account/server-scoped trust roster to
`<cache>.phone-keys.json` with file mode 0600 and directory mode 0700.

The tables:

- `relay_hosts`: `id`, `user_id`, `client_id`, `name`, `dsh_version`, `os`,
  `last_seen_at`, `presence_expires_at`, `created_at`, `teams`. The nullable `teams` column holds the last report for display even when the computer is offline. `name` is the one the computer announced on its
  first connection, or the one its owner gave it in the console or on a confirmed paired phone
  (`PATCH /relay/hosts/{id}`); a later announcement does not change it.
- `relay_pairing_offers`: `code_hash`, `host_id`, `expires_at`,
  `used_at`. Each code is stored as an HMAC, as the sign-in codes are.
- `relay_pairings`: `id`, `user_id`, `host_id`, `device_name`,
  `device_key_hash`, `push_token`, `push_locale`, `confirmed_at`, `revoked_at`,
  `last_used_at`, `created_at`.
- `relay_host_days`: one `(day, host_id)` row with first/last connection and the
  latest DSH version, plugin version and OS reported that day. Identifiable rows
  age out after 93 days and are deleted with the host or account.
- `relay_host_collections`: one `current` row whose creation marks the start of
  daily collection; it holds no member or device identity.

Each refers to an account by its id alone, with no foreign key.
Deleting an account ([ADR 0039](../adr/0039-deleting-an-account.md)) removes its hosts,
their codes and every pairing of the account or its hosts, in the deletion's
transaction through `Host.SubscribeTeams`; a socket still open closes at its
next ping.

## The PIN

A paired device is asked for a PIN before the computer answers it: a second
lock on a device that already proved its key. The plugin's `src/pin-lock.ts`
keeps it; the clients' gates are the app's `components/pin-gate.tsx` and the
console's `PinGate` (`apps/web/src/pages/team/dsh-session.tsx`).

- **Four digits, set by the owner** from their own device at its first
  connection after pairing, and changed from any of their devices with the old
  PIN (`setPin`). The DSH stores it as scrypt with its parameters and salt.
- **Sent only inside the channel**; nothing is derived from it.
- **Asked when a device has carried no work for fifteen minutes**: the DSH
  says `pinRequired` (with `set` when there is none yet), and until `unlock`
  or `setPin` succeeds it answers every call with `teamwork/locked` and ends
  every stream, so nothing reaches DSH. **An unlock belongs to the pairing,
  not to one channel** ([ADR 0071](../adr/0071-devices-that-trust-each-other-reconnect-in-one-trip.md)):
  the plugin remembers in memory when each pairing last carried work while
  unlocked, so a channel opened again after a dropped socket within the
  fifteen minutes is `unlocked` at once. A wrong PIN, revocation, a PIN
  change or reset, signing out and changing server forget it; the plugin's
  own relay socket reconnecting does not.
- **Five wrong PINs lock it** on every device until it is cleared at the
  computer by setting a new PIN (in the Teamwork panel or with
  `teamwork dsh pin set`), which also replaces a forgotten one. The count is kept in the PIN file, so a
  restart does not reset it. Signing out clears it.

## Frames

An encryption record is one **binary** WebSocket message
([ADR 0072](../adr/0072-encryption-records-cross-the-relay-as-binary.md)): its
kind in one byte (1 commit, 2 reveal, 3 noise, 4 data), the pairing id's
length in one byte, the pairing id, the 22-character channel id, then the
record's bytes, at most 512 KiB (`encodePacket`, `decodePacket`). The relay
reads that header only and passes the message on unchanged. Everything else
is one JSON text frame per message. The complete DSH business frame is inside
authenticated ciphertext; the relay ignores plaintext `call`, `result` and
`mux` frames, and a `sealed` frame sent as text.
`server/relay/protocol.go` is the source; the plugin's `src/relay.ts`
and `src/bridge.ts`, and the clients' `packages/relay-client` (`src/protocol.ts`), restate it.

A phone connects to `/relay/phone` and proves who it is in its first frame,
`{ t: 'hello', token, deviceKey }`, as the plugin does on `/relay/plugin`. Each finds
the relay from `GET /api/relay`, which names `wss://<the site>/relay/plugin`;
the phone's HTTP calls are `POST /relay/pair`, `GET /relay/pairings`,
`DELETE /relay/pairings/{id}` and `PUT /relay/pairings/{id}/push`, all with
the X-Device-Key header.
Missing or malformed credentials fail with HTTP 400 or WebSocket 4400; an
unbound or another handset's pairing returns 404/not_paired. The relay re-checks
team membership then, and closes with 4401 for anyone else.

| Direction | `t` | Fields | Meaning |
| --- | --- | --- | --- |
| phone ↔ relay ↔ plugin | binary | kind, `pairingId`, `channelId`, record | Commitment, reveal, Noise key bootstrap or AES-GCM records |
| relay → phone | `error` | `pairingId`, `error` | Routing refusal: `not_paired`, `offline` or `rate_limited` |
| either → relay | `ping` | none | Does this socket still carry frames? Answered at once |
| relay → either | `pong` | none | The answer to `ping` |
| relay → phone | `offline`, `detached` | `pairingId` | Host unavailable or another socket took over |
| relay → phone | `presence` | `hostId`, when one | One of the member's computers connected or left, or its enabled teams, a pairing, name or notification changed: list them again (`watchComputers`) |
| relay → plugin | `detach` | `pairingId` | Phone unavailable; close its transport and native streams |
| relay → either | `revoked` | `pairingId` | Drop the pairing |
| plugin → relay | `waiting` | none | Generic attention signal; no conversation identifier or question type |
| relay → plugin | `webDial` | `id` | Open one native Web data socket: `/relay/web/tunnel` with `X-DSH-Web-Dial: id` (ADR 0064) |
| plugin → relay | `webRevoke` | `id` | End every native Web session and unspent ticket of this computer; replied `value: null`, the control connection kept (ADR 0065) |

Relay admission permits pending and confirmed, same-account, same-handset, unrevoked pairings
so the initial handshake can run. Local desktop trust controls execution.
The relay still sees account/device metadata, public keys during verification,
timing and sizes, and can drop or delay traffic. It cannot authenticate as a
pinned device or read/alter accepted business content. Endpoint compromise and
malicious client updates are outside this transport boundary.

**Each end checks its socket every fifteen seconds** with `ping`, and takes it
as lost when nothing at all comes back within twenty
(`packages/relay-client/src/live.ts`, the plugin's `src/relay.ts`). The relay
sends the `pong` ahead of whatever waits for that socket, but a frame already
being written comes first, and the twenty seconds outlast a large record on a
slow link, so it is not mistaken for a dead socket. A network change can leave
a socket half open, reading nothing and refusing nothing; without this a call
waited out its own timeout and the relay's own ping found the socket only
after up to a minute. That ping, a WebSocket ping every thirty seconds
(`keepAlive` in `server/relay/relay.go`), drops a socket whose pong does not
come within the interval, and never within less than ten seconds: a socket
reads its pong only between its own frames, and handling one may wait on the
database, so a busy socket is not taken for a gone one. A new socket not
welcomed within ten seconds is given up the same way. The app and the console
also ask at once when they come back to the foreground (`checkConnection`).
A screen listing the member's computers watches them (`watchComputers`)
instead of asking on a timer: the relay sends every phone and browser socket
of the member `presence` when a computer connects, leaves or updates its enabled teams, a
pairing to one is redeemed, confirmed or revoked, or one is renamed or
forgotten, the
client reports a socket that came back from a drop the same way, and it
keeps the socket open, dialling again after a drop, while anyone watches. The
phone app and the console list their computers only then (a browser that
cannot keep a relay key every ten seconds), and the app when it comes to the
foreground. A follow's live events are applied once a frame (`frameBatch`),
on the phone and in the console alike.

**What each step took** is reported to a client's `measure` option
(`TimingName` in `packages/relay-client`): the socket's welcome, a computer's
channel, a follow's snapshot, each call, and a message until its answer
begins. Nothing is sent anywhere; the app shows the last of each when its
version line on Settings is tapped.

`src/secure-channel.ts` in the plugin owns the transport; the mobile app keeps
an identical wire copy, checked by integration tests. Following
the hosted edition's ADR 0019, the established
`@chainsafe/libp2p-noise` XX encrypter authenticates devices and protects a fresh
random 32-byte AES sending key from each endpoint. It uses the existing JS
handshake backend, with the fixed `dsh-e2ee-aesgcm` domain and the complete
pairing/channel transcript in the prologue. Noise carries no business data.
Between devices that already pinned each other's keys the channel is
`pinned` ([ADR 0071](../adr/0071-devices-that-trust-each-other-reconnect-in-one-trip.md)):
no commitment or reveal, Noise from the first packet, a prologue of the
domain, `pinned`, the pairing, the channel and both keys, and a computer that
does not trust the pairing answers nothing. Each end sends as soon as its own
sending key is set, without waiting for the peer's, and a device that trusts
its computer sends its first call then, with Noise's last message, not after
`secureReady`; the computer holds it until it has decided whether the device
is still unlocked. Reopening a channel costs one round trip, and the first
call is answered on the second.

The mobile custom entry installs missing DOM event constructors before Expo
Router evaluates routes and imports libp2p. Hermes does not expose Event,
EventTarget and CustomEvent globally. The pinned event-target-shim supplies a
coherent Event/EventTarget pair; the app adds the CustomEvent constructor/detail
extension. React Native's abort-controller 3 also lacks reason and
throwIfAborted, which Noise's stream dependencies require. The entry adds those
members to its existing prototypes, preserving fetch's controller/signal types.
Profile lookup uses an explicit controller and cleared timeout instead of the
unsupported AbortSignal.timeout. The PKCE verifier uses Expo getRandomValues,
which fails closed instead of getRandomBytes' development Math.random fallback.
A complete browser runtime remains unchanged. Startup tests cold-load the real
crypto graph through the configured entry with event globals missing. Another
smoke test bundles the browser dependency exports and completes a handshake plus
bidirectional fragmented messages using React Native's actual Abort provider and
Expo's UTF-8 decoder, without global WebCrypto or Buffer. Its injected AES adapter
does not replace validation on an Android/iOS device.

After importing both directional keys, all application traffic goes directly
through AES-256-GCM: Expo Crypto (CryptoKit / Android Cipher) on mobile and Node
crypto/OpenSSL on desktop. There is no JS cipher fallback. Expo's development
web backend uses WebCrypto. The asynchronous cipher pumps preserve send and
receive ordering and discard late results after closure. Native cryptography
does not by itself promise hardware acceleration or measured phone throughput.

Each decoded `data` record contains a four-byte big-endian counter, ciphertext
and 16-byte GCM tag, at most 384 KiB total. Messages queued
together (a stream's frames as DSH sends them) are sealed into one record,
so a burst costs one cipher call and one relay frame; the receiver already
reads any number of length-prefixed messages from a record. Its 12-byte nonce is
eight zero bytes plus that counter. AAD is the SHA-256 prologue hash followed by
the sender role byte (initiator 1, responder 0), binding records to this channel
and direction. Counters start at zero under independent fresh directional keys;
any replay, gap, reordering or authentication failure closes the channel before
plaintext delivery. Close before counter 0xffffffff or more than 64 GiB of
plaintext per key; reconnect with fresh keys instead of resetting a counter.

Encrypted application messages keep their four-byte length prefix, 1 MiB limit
and bounded 2 MiB queues. A message over the limit would close the channel, so
the plugin's bridge makes everything it sends back fit (`fitFrame` in
`src/bridge.ts`): a frame within the limit passes as it is; a larger one has
its long strings (a tool's output, a file written) cut to 64, 16, 4 and then
1 KiB, and a follow's snapshot or a `session/events` (legacy `session/page`) result then keeps its newest
records and says `hasMore`. A stream frame that still cannot fit ends that
stream with `too_large`, and a call's result answers 502 `too_large`, without
touching the channel. A follow's opening snapshot is held to 256 KiB
(`SNAPSHOT_BYTES`, `newestRecords`), since nothing on the screen can show
until it has crossed the relay: a tool's output is shortened first, then the
oldest records go whole and it says `hasMore`; what the member and the agent
said is shortened only in a newest record that alone does not fit. The current
`todos` projection and a live `todo/write` are whole-list state, not transcript
output, so fitting a frame never shortens their task strings. A client can request DSH's native `turnWindow` to open with recent turns. The clients read the history before a snapshot with
`session/events` (legacy `session/page`; `beforeSeq`, 50 messages), from
automatic opening fill or the member's "Show earlier messages". A durable user or assistant item keeps its
event's `time` as an ISO `createdAt`, in live events, snapshots and older pages.

A follow opening's `projections.values.todos` is the agent session's current
whole task list, even when its originating call is outside the loaded history
window. `packages/relay-client` carries it as `SessionState.todos`, replaces it
on each live `todo/write`, clears it on `turn/start`, keeps it on `turn/end` and
leaves it alone when older history is prepended; a replacement snapshot after a
reconnect is authoritative. The web console and phone draw the same read-only,
initially collapsed task Dock above the composer, or nothing for null, an empty
list or a DSH that does not report the projection. It has no server-side store
or polling route of its own and adds no task content to the phone's offline cache.

The same opening carries `projections.values.goal` as `SessionState.goal`.
Whole `goal/change` events replace it, admitted goal-sourced messages advance
its round counter, and a clear tombstone hides it. Automatic-continuation
activation is process-local, so it is not inferred from the durable `active`
phase: `goal/activation-changed` on `$events` and a follow-up `goals/get` read
supply `SessionState.goalActivation`, always matched to the exact goal id and
revision. A newer projection or activation edge invalidates an older read. The
web console and phone draw native DSH's second Dock after Tasks, with inline
objective editing, clear, and pause or resume. Those mutations call `goals/edit`,
`goals/pause`, `goals/resume` and `goals/clear` with the projected `{ id,
revision }` as their CAS guard; completed and cleared goals render nothing.

A client keeps its follows when its socket, the channel or the computer goes
away for now (`packages/relay-client`, `dsh-sessions.ts`): each says it is closed,
tries again after 1, 2, 4, 8 and 15 seconds and then every 30, and opens with
a fresh snapshot, which clears what it said. DSH's `session/follow` takes no
cursor, so a follow never resumes part-way; the bounded snapshot is what makes
that cheap. A revoked pairing, another socket taking the handset's place, a
session DSH no longer has, or signing out ends a follow for good. AES records arriving before local key import completes
wait in a bounded queue. The handshake/bootstrap deadline is 20 seconds; human
verification has two minutes. Missing native crypto, authentication failure or
transport loss closes the channel, without downgrading. AES keys are memory-only;
closure drops references and clears temporary bootstrap buffers. Neither JS nor
the native backend promises complete deterministic memory zeroization.

Inside the encrypted channel, `call`, `result` and `mux` retain their native
shapes. Business methods, request/result bodies, session ids, paths, tool
results, file names and upload chunks are all encrypted. TLS and existing
sign-in, membership checks, upload budgets and native prompt deduplication hold.

The relay enforces three limits. A frame over 1 MiB closes the socket that
sent it. **Each socket has its own writer**: a frame for it is queued and the
sender moves on, so a phone or browser reading slowly holds up nothing its
computer sends to its other devices. Past 8 MiB waiting, the slow socket is
closed with 4408 and its client reconnects. A phone may send 300 frames per pairing in ten seconds; past that its
frames are dropped and it is told `rate_limited`. Only the phone's side is
counted, since what comes back is the member's own computer answering. Both
numbers are a first guess, measured before a store release (step 7).

## The allow-list

It lives in the plugin's `src/bridge.ts`, the only party holding the full
identity (ADRs 0009 and 0015). Each pairing gets an answering identity of its own at DSH
(`/connect` with DSH's launch token and `interactions=answer`), minted on first
use, so DSH sees each phone as a separate client.

- **`call`:** the method must be on the list, or the plugin answers `403`
  without touching DSH. Where DSH serves no web (the terminal alone), every
  call is answered `503`.
- **`mux` `open`:** the stream's endpoint must be on the list, or the plugin
  answers with a stream `error` frame. `item`, `end` and `cancel` frames are
  accepted only for a stream this pairing opened and DSH has not ended.
- **The list:**
  - calls: `session/list`, `session/search`, `session/create`, `session/prompt`,
    `session/state`, `session/events`, `session/page`, `session/cancel`, `session/modelCatalog`,
    `teamwork/configuration`, `teamwork/selectModel`, `teamwork/selectPermission`,
    `fileReferences/list`, `sessionReferenceResolver/candidates`,
    `teamwork/skillContext`, `teamwork/selectSkillTeam`,
    `teamwork/listFiles`, `teamwork/searchFiles`, `teamwork/readFile`, `teamwork/readDocument`,
    `teamwork/readAttachment`, `teamwork/statFile`, `teamwork/changes`, `teamwork/changeDiff`,
    `userQuestions/answer`, `$events/result`, and the list's actions:
    `session/rename`, `workspace/pinSession`, `workspace/unpinSession`,
    `workspace/archiveSession`, `workspace/unarchiveSession`; the current goal's
    `goals/get`, `goals/edit`, `goals/pause`, `goals/resume` and `goals/clear`;
    and a computer's automation tasks, `schedule/catalog`, `schedule/history`,
    `schedule/create`, `schedule/edit` and `schedule/run`
    ([automation-tasks.md](automation-tasks.md), ADR 0066); and a team's
    catalogue as the computer has it, `teamwork/catalogue`, read only, which
    the plugin answers itself through its own sign-in
    ([ADR 0098](../adr/0098-installs-are-per-computer.md); installing stays
    in the panel,
    [ADR 0103](../adr/0103-the-catalogue-is-used-in-dsh.md));
  - streams: `session/follow`, `session/searchStream`, `workspace/follow`, `$events`.
- **Tests:** `tests/bridge.test.ts` in the plugin holds the list, and drives
  the bridge with a method off it, a stream off it, and frames for a stream
  the pairing did not open, expecting each refused.

`teamwork/configuration` takes `{ args: { request: { sessionId? } } }` and returns
DSH's own presets (a preset that fails to load is listed blocked), plus the
loaded session's actual directory, preset and model,
the folders a session may start in (`directories`), and each synced team's
default workspace (`teamDirectories`, team id to one of `directories`). The
member sets that default in the plugin's panel, under My teams
(`src/team-workspaces.ts`); until then it is the folder DSH was started in. A
client starting a session for a team and naming no folder starts it there
(`defaultDirectory` in `packages/relay-client`).
`teamwork/selectModel` takes `{ args: { request: { sessionId, provider, model,
reasoningEffort? } } }` and returns `{ selected }`. The session must pass native
admission and be idle; the desktop default is never saved. Native
`session/selectModel` is refused because it saves that default. Before forwarding
`session/prompt`, the plugin uses the same readiness checks as its local actions.
The request's optional `mode` is `queue` (the default) or `steer`, forwarded
unchanged so a browser can choose next-Turn delivery or current-Step steering;
an empty queue message requests continuation of an eligible failed Turn. A
refusal is a native-shaped `result: { ok: false, error: { code } }`, with a
bounded `teamwork/` code that the app localizes (the hosted edition's ADR 0015).

**A session's list row** offers what DSH's own sidebar does that fits a phone
or a browser: pin, rename, copy its id, archive. The plugin passes DSH's own
`session/rename` (`{ sessionId, title }`) and `workspace/pinSession`,
`unpinSession`, `archiveSession` and `unarchiveSession` (`{ sessionId }`) on
with exactly those fields, so a client never sends `stopActivity`: a running
session's archive is refused (`workspace/session-active`, read as `busy`), and
the client offers it only while idle. `session/list` marks each item
`teamwork: { pinned, archived, workspace }` from DSH's workspace registry,
`workspace` being `{ id, title, index, position }` (the workspace that lists
it and both places in DSH's own order) or null under Ungrouped, which the
relay client reads into `SessionSummary.marks`. The phone puts pinned sessions
after those waiting on the member; the web console groups them as DSH's
sidebar does (`sessionGroups`); both hide archived ones until asked for, and an
older plugin's list, unmarked, offers only the copy. The pin and archive land
in that DSH's one registry, seen at its keyboard too. Forking a session and opening it in another app stay on the desktop.

**Native search and Workspace state:** `session/searchStream` accepts `{ request: { query, archived? } }`.
The trimmed query is 1–500 UTF-16 code units; `archived` is `exclude`, `include` or `only`.
Ranked `matches` batches precede `done` (`available`, `complete`, `hasMore`); an incomplete index
is not an empty search. Changing the query cancels the previous stream. For older peers the
unary `session/search` takes `{ request: { query } }`, a non-blank
500-code-unit bound, and answers DSH's ranked `{ items: [{ sessionId, snippet }], hasMore }` without activating an
Agent. `workspace/follow` streams DSH's `baseline`, `replace`, `upsert`, `remove`, `order`, `archived` and `pinned`
frames. The relay client retains one projection per watched computer, including empty Workspaces and their full
`sessionIds`, and reconnects it with the Session follows. An older plugin's refused stream returns null, so the list
marks above remain the fallback; an aborted content search cannot replace a newer query even though unary relay calls
have no cancel frame.

**A session's permission preset** (DSH's read-only, workspace write and full
access, or whatever presets that DSH composes) is `teamwork/configuration`'s
`permissions`: the offered presets, the session's current one (null before it
starts) and the default. A preset is `risky` when it leaves the workspace's
sandbox or skips approval, and the client confirms it once.
`teamwork/selectPermission` (`{ sessionId, preset }`, the preset one word)
switches an idle session by running DSH's own `/permission` command in the
plugin's process, as DSH's picker does. The picker sits at the composer's foot beside the paperclip, as in DSH's input
bar, and a new session's choice is applied once it is created.

[Composer references](composer-references.md) use native discovery with `{ args: { agentId, query } }`. Team documents and artifacts use the team's existing routes, not file access through this bridge.

**A session's files** are read, never written: `teamwork/listFiles`
(`{ sessionId, path }`), `teamwork/searchFiles` (`{ sessionId, query }`, by
file name), `teamwork/readFile` (`{ sessionId, path, offset?, version? }`) and
`teamwork/statFile` (`{ sessionId, path }`), which the plugin answers itself
under the session's working directory, every path resolved to its real path
first so that neither `..`, an absolute path elsewhere nor a symbolic link
leaves it (the plugin's `src/phone-files.ts`): a path that does is
`outside_workspace`, whether or not it exists, so the console can say why it
is not shown; one inside that does not exist is `not_found`. DSH's own `workspaceFiles`
reads beyond the workspace and is not passed on. A folder lists at most 500
entries, a search returns at most 200 names, and a binary file is
`teamwork/not_text`. A text file comes 256 KiB a page, cut between
characters, with the file's `version` and the `next` page's offset; a later
page of another version is `invalid_request`, and the console reads the next
page as the reader reaches the end. `statFile` answers the same version, which
the console asks for every four seconds while a file's tab is in view, reading
the file again in place when it moves and saying when the file is gone. A
plugin from before 0.23.0 sends the first page alone and cannot be asked for a
version.

**What a turn changed** is DSH's own record (its `workspaceChanges` service),
which a `workspace/changes` event announces once the turn ends; the client
keeps the event's turn and sequence as a `changes` item that `rowsOf` leaves
out. `teamwork/changes` (`{ sessionId, seq }`) answers the turn's files with
their added and deleted lines, and `teamwork/changeDiff` (`{ sessionId, seq,
index }`) DSH's comparison of one of them, cut to fit one message; the plugin
compares only a file under the session's working directory. The console draws
them as DSH does: at the turn's end, a card with the totals and a row per file
(its comparison floating under it after half a second), opening a review tab
in the sidebar with every file's comparison.
`teamwork/configuration`'s `files` says the plugin answers them. The console
shows them in the session's right sidebar, laid out and used as DSH's own
(`apps/web/src/pages/team/session-sidebar.tsx`; the phone shows them as a
full-screen sheet): a column beside the conversation, resized from its edge,
folded away or filling the window, with tabs in one or two panes, kept per
session in the browser (`session-sidebar-state.ts`). Its Files tab is the
working directory as a tree, searchable by name; a file's tab has its absolute
path above it and draws it by kind (`session-files.tsx`): a document in the
preview below, an image as it is, Markdown rendered, HTML in a frame that runs
no script and fetches nothing, code coloured by Shiki with its line numbers,
anything else as text. Each turn's end lists the files it changed (below) and
the files it delivered. A file the conversation names
opens in a tab too: a read, write or edit step's file, a reply's inline code that
reads as a path, and a reply's link to a local file (`fileReference`: a folder
path or a file name with an extension, `file://` allowed, `:line` opening it at
that line; a web address, a package name or a command is not a file).

**Document previews** use `teamwork/readDocument` (`{ sessionId, path,
offset, version? }`) from the same file panel or a deliverable card. After
session and workspace authorization, the plugin returns one 128 KiB range as
base64 with the document size, offset and version. The first read starts at
zero. Later reads must carry the same version, and fail if the source changed.
Source documents and converted previews are each limited to 16 MiB; an empty
one is `document_empty`. Word and PowerPoint use the computer's DSH Office Kit
to produce PDF bytes; each range asks the kit again, and the kit's own cache
(by source version and content) answers every range after the first without
converting again, and answers the font families the render lacked
(`missingFonts`), which the console lists behind a warning in the path bar.
Without the kit the answer is `preview_unavailable`. PDF, Excel and, from
plugin 0.23.0, images (png, jpg, gif, webp, bmp, ico, svg, avif) read the
original bytes; an older plugin refuses an image as `file_type`. A plugin from before 0.19.6 refuses the method, which the
client reports as `preview_unsupported`. Closing the viewer stops requesting
further ranges. Text files keep the line-numbered reader above.

The bytes are drawn by one self-contained page, `apps/web/scripts/document-viewer.mjs`:
pdf.js and SheetJS with their workers, under a CSP that allows no request and
no eval. An agent's file is untrusted, so the console shows that page in an
iframe sandboxed without same-origin and posts the bytes to it, and the App
loads the same page, with the bytes embedded, into a WebView over a local
file; neither runs a document where a session cookie or a relay key lives.
A PDF is drawn as DSH draws one: a scrolling column of pages fitted to the
width, each page rendered, with its text selectable, only while it is near the
view, and a zoom control floating at the bottom (fit width, 25% to 400%,
Ctrl+wheel and a pinch around the pointer). The page cannot read the console's
stylesheet, so the console posts the colours its theme tokens resolve to with
the bytes, and posts again when the theme changes; the App passes none and gets
the light theme.

## File attachments

The attachment button beside Preset and Model opens the system document picker
on the web and a file, photo-library or camera choice on the phone. Text, code,
logs, CSV, JSON, PDF and MP4, MOV, M4V, WebM and 3GP videos are ordinary file
attachments; PDF reading still depends on the desktop tools. Files appear as
removable cards above the composer. Selection prepares private local cache copies and immediately streams
files to the paired computer. Text remains editable during transfer; Send waits
for every file to finish, applies the selected model, then submits one native
prompt containing text and/or completed receipts. Send never transfers bytes. File-only messages are supported, including in history
when the desktop originated them. A failed file never silently drops out of
an otherwise submitted message.

The rules of the transfer (limits, acknowledged chunks, the receipts and the
one request id an ambiguous acknowledgement keeps) are the relay client's
`attachments.ts`, which the app and the web console share. **The web console
transfers at Send instead** (`useFiles` in `dsh-session.tsx`): its picker is the
browser's, its bytes are the page's own `File`s, and a new session's first
message makes the session, uploads into it and then prompts, keeping that
session for a retry; changing its folder or preset before Send leaves it
behind. On a fast desktop link the overlap the app needs is not worth a
provisional session per draft.

A new-session draft creates a provisional native session on first selection.
Changing its workspace or preset releases the old plugin receipts, creates a
new target and uploads the retained files again. Changing only the model keeps
the target and receipts. Existing sessions always upload to their own id.
Creating a target and uploading files never submits a prompt or calls a model
(the hosted edition's ADR 0017); unused targets and stored objects follow native DSH retention.

DSH 0.2.2-rc.1 owns storage through authenticated
`POST /api/session/uploadFileBinary?sessionId=...&name=...`, taking
`application/octet-stream`. Its response is `{ ok, value: { receiptId, file } }`;
`file` has `attachmentId`, sanitized `name` and `bytes`. The receipt belongs to
that exact Session. A prompt uses `{ type: 'file', receiptId }` parts alongside
text. The relay never keeps file objects, and upload never chooses a destination
workspace path (the hosted edition's ADR 0016).

### Reading a message's attachments

A committed user message retains each complete durable reference, including an
image's media type and dimensions. `teamwork/readAttachment` takes `{ sessionId,
attachment, offset }`; after native session admission, the plugin asks DSH's own
attachment service to read and verify that immutable reference and answers 128
KiB of base64 with its `size` and `offset`. The shared client reassembles and
checks every range before a screen sees the bytes. The latest object, at most
16 MiB, is cached on the computer so its later ranges do not repeat the full
read; a larger one answers `document_too_large`. No storage path crosses the
bridge, and a plugin without this method answers `configuration_unsupported`.

The web console and phone draw image attachments in the message and open them
full size. Text, PDF and workbook files open in a viewer, and the browser can
Download every readable attachment. Other phone files say when they have no
in-app preview. Nothing is written to the DSH attachment store or workspace.

### Transfer contract

All four plugin calls use the existing `{ args: { request: ... } }` payload and
native-shaped `{ result: { ok, value } }` replies. They are explicitly listed in
`src/bridge.ts`; the binary route is not exposed as a general HTTP proxy.

| Method | Request | Successful value |
| --- | --- | --- |
| `teamwork/uploadStart` | `sessionId`, display `name`, declared `bytes` | `uploadId`, `chunkBytes` |
| `teamwork/uploadChunk` | `sessionId`, `uploadId`, raw-byte `offset`, canonical base64 `data` | acknowledged raw-byte `received` |
| `teamwork/uploadFinish` | `sessionId`, `uploadId` | native `receiptId` and `file` |
| `teamwork/uploadCancel` | `sessionId`, `uploadId` | empty object; also releases a completed plugin receipt |

`teamwork/configuration` advertises `uploads` with `maxFiles`, `maxFileBytes`,
`maxMessageBytes`, `chunkBytes` and `extensions`. The phone reads these before
opening its picker. Missing support yields an update explanation; a failed
capability read can be retried. File picking uses Expo SDK 55's
[DocumentPicker](https://docs.expo.dev/versions/v55.0.0/sdk/document-picker/),
and the phone's photo library uses ImagePicker with images and videos. Images
are prepared as JPEGs; videos keep their format in app-owned cache copies.
[FileSystem](https://docs.expo.dev/versions/v55.0.0/sdk/filesystem/) file-handle
reads feed both; web development uses Blob slices and never localStorage.

Start passes native session admission under the pairing identity. Uploads may
proceed while the agent is busy or its model is unavailable; desktop readiness
is enforced when Send submits a new prompt. The plugin binds each transfer to
that pairing and session. Chunks must be ordered, canonical and within the
declared and actual byte limits. A bounded stream feeds DSH with backpressure; neither app nor
plugin concatenates the whole file into base64. Finish returns only after DSH
stores the exact declared byte length. The plugin validates per-message limits
against its completed receipt metadata before forwarding a new prompt.

### Limits and recovery

- Product limits: five files, 20 MiB each and 50 MiB per message, with the
  supported extensions advertised by the plugin. Images have separate prepared-
  image limits below; archives and audio are excluded.
- Transport: 256 KiB raw chunks and one unacknowledged chunk at a time. One
  active transfer per pairing and two per host, with a 60-second idle timeout
  and five-minute total timeout. The existing 1 MiB WebSocket-message limit
  and 300 phone frames per ten seconds remain unchanged.
- Cancel, backgrounding, screen disposal, detach, relay loss and revocation stop
  in-flight intake. The app retains the draft for manual retry. Completed
  receipts are valid only for their original session and plugin link, expire
  after ten minutes, and are released on accepted submission. Pending upload
  and receipt entries are capped at 100 per host. DSH may retain stored but
  unsent objects; plugin cleanup does not delete another message's files.
- One immutable submission retains a native `requestId`. DSH recognizes the
  accepted id in queue or history before resolving its retired receipts.
  The bridge permits that exact confirmation before its busy/readiness check;
  a different request must pass the usual checks. An ambiguous acknowledgement
  locks the outgoing text and attachment list until a safe retry confirms it.
  A separate confirmation action remains available while the agent is running.
  In-flight retries of the same pairing/session/request id share one native
  dispatch, covering the period before queue/history can prove acceptance.
- Interrupted files restart from byte zero; valid completed receipts are reused.
  An expired receipt clears the app's cached receipt set. The separate Retry
  upload action transfers those files again. Cancellation and upload retries never
  submit a prompt; Send becomes available after every receipt is ready.
  No byte-level reconnect resume or background completion is promised. A
  new-session draft also retains its target and selected configuration across
  computer switches; returning to an unchanged draft reuses that session.
  Draft files belong to their computer/session, are released when
  removed or signed out, and follow the existing in-memory draft policy.
  Cache copies older than 24 hours are removed at startup; app-kill recovery is
  not promised. Original documents and DSH workspace files are never deleted.

### Image attachments

The web and phone composers accept multiple PNG, JPEG, WebP and GIF images.
They resize oversized files before transferring them through the same
acknowledged chunks as documents. DSH Teamwork advertises a limit of 512 KiB
per prepared image and 1.5 MiB of prepared images per message, within the
five-attachment limit. Send carries only receipts. The plugin resolves image
receipts within the submitting pairing and session, then passes the encoded
images to DSH for validation and durable storage. Phone photos are converted
to JPEG. The original file or photo stays with its provider.

The model configuration carries optional `vision` to DSH. BYOK model import
reads it from the public model catalog, and an administrator can set or refresh
it in the form. The hosted catalogue exposes the same capability to operators
and publishes it to teams. Catalogues are read on creation and editing. The
composers report model errors when sending a message with images. The plugin
resolves the session's model before checking image support and forwarding the
message to DSH.

The hosted gateway admits inline raster image parts on vision-enabled routes
within its 4 MiB request limit, including re-encoded images in conversation
history. The trusted route context still bounds the hold. A budgeted BYOK route
must have a trusted provider bound that supports images.

## Push notifications

**Only a server its edition gave a sender delivers them** ([ADR
0062](../adr/0062-only-an-edition-delivers-notifications.md)): the relay
decides who is told and when, and `edition.Host.SetPush` is how the message
leaves. A self-hosted server has none, so it offers no phone notifications
and sends nothing; `GET /api/relay` says `push: false`, and the app hides
every mention.

- **What triggers one:** the plugin listens, first in line, to DSH's
  `user-questions/request` and `approval/request` waterfalls and hands each on
  untouched. Every one it sees becomes a `waiting` frame, and the relay pushes
  to that host's confirmed pairings that gave a token and are not connected,
  at most once per pairing a minute.
- **How a pairing gets a token:** after it is confirmed, never with the code.
  The phone asks on the pairing's success screen, or for every computer from
  its Me tab, and sends `PUT /relay/pairings/{id}/push` with
  `{ pushToken, locale }` to turn it on or `{ pushToken: null }` to turn it
  off. Only the handset the pairing is bound to, on its account, reaches it;
  a revoked pairing is 404, and turning them on where the server has no
  sender is 409 `push_unavailable`. The phone's list says only
  `push: true|false`, never the token.
- **What a push says:** only that something waits on a computer, in the language the phone gave with its token. It never carries the
  question itself or a session id. Tapping selects the computer; its pending
  conversations are then read over the encrypted connection.
- **How it is sent:** by the edition's sender, handed `edition.PushMessage`:
  a title, a body, the pairing id and a sound, in Expo's push API's shape.
  The hosted edition's is Expo's push service, which forwards to APNs and
  FCM.

## Validation and release constraints

The relay tests cover same-account routing, pending handshake admission,
plaintext refusal, host isolation, revocation, takeover, notification metadata
and rate limits. Device isolation and legacy migration tests run on every
reachable dialect, including pending handshakes and independent same-host pairings. Plugin tests cover the NIST AES-256-GCM vector, Noise key
bootstrap, large-record framing, async ordering, pinned-key substitution,
commitment/ciphertext tampering, replay, reflection, usage limits, cipher failure,
closure during pending decrypt and local device trust. The cross-repository
integration suite checks the mobile wire copy against the plugin source and
drives the real Go relay between the actual mobile adapter with Expo's shipped
WebCrypto implementation and the desktop Node/OpenSSL backend. Only Expo's web
module registration is shimmed; its AES implementation is not mocked.

- Update relay, plugin and app together; merge the companion plugin before
  running CI against its main branch. Existing plaintext pairs need verification;
  the AES cipher change preserves identity seeds. The device-admission migration
  20261115065911_relay_device_credential adds device_key_hash and deletes unbound
  legacy pairings; verify each phone again on upgrade. The identity seeds,
  desktop histories and files are preserved. AUTH_SECRET rotation likewise
  invalidates credential hashes and requires re-pairing.
- The transport depends on trusted endpoint software. A hostile web server can
  replace its own development web client; production promises apply to the
  native app and installed desktop plugin.
- Physical iOS/Android verification, performance on representative phones and
  independent protocol review remain required before a store release.
- Notification delivery still requires APNs and Firebase credentials in the
  app's EAS project.
- DSH's experimental Remote API and approval behavior must be revalidated when
  its pinned version changes. No relay-side content audit or content search
  can operate on encrypted payloads.

## My DSH in the web console

In browsers with SharedWorker, tabs of this origin and account share one relay socket and encrypted channel.
Each tab uses a separate MessagePort. Followers of the same session and history window receive one native
stream; a late subscriber gets its current snapshot and closing one tab removes only its listeners. Drafts
are per tab. No relay takeover rule, pairing credential, PIN or server-side admission check changes.
Browsers without SharedWorker use the single-tab client. Cloud sessions keep their per-page connections.

The console shares concurrent inventory reads. The console and phone request an opening window of at least twenty messages
and two turns. If the measured conversation is shorter than its viewport, they stage up to two earlier pages before
revealing the live timeline, with a single 800 ms budget from the first extra read. Expired pages are discarded.
Recent list metadata and message text are kept in tab memory and encrypted IndexedDB,
scoped to origin, member, team, route and computer. The cache keeps up to 64 entries of 256 KiB each. A current
access confirmation admits previews for fifteen minutes after saving. The live reply replaces the preview, and
sign-out and inventory removal clear the corresponding copies. Pending decisions and running state come from DSH.
A dropped channel keeps the rows on screen and reads them again once the computer unlocks the new channel. The
AES-GCM key is a non-extractable `CryptoKey` kept in the same IndexedDB database, so the text is not stored in the
clear and the key cannot be exported, but a script on this origin or anyone who can read the whole browser profile
can still decrypt it. The phone is stronger here: its key sits in the system keystore.

Browser DevTools exposes local Performance measures prefixed with `dsh.`, including host discovery, connection,
list response, snapshot and first rendered preview or live content. To sample decoded JSON sizes, set
`localStorage.setItem('dsh.measurePayload', '1')`; remove the setting to stop. Size samples contain counts only.

A member uses their own computers from the browser, as the phone app does, and
sees and revokes every device paired with them. It is the web console's way
to reach a DSH, beside, in the hosted edition, Cloud DSH.

- **Workspace → My DSH**, `/teams/{teamId}/my-dsh[/{hostId}[/{sessionId}]]`
  and `/teams/{teamId}/my-dsh/{hostId}/settings`
  (`apps/web/src/pages/team/my-dsh.tsx`), in columns an edition's pages
  share (`dsh-session.tsx`). Those parts speak to this
  browser's relay unless a page provides another client
  (`SessionClientContext`), as an edition does for a computer its server
  reaches itself. Computers belong to the person. Both Home and My DSH distinguish an account with no computers (connection instructions) from one whose computers have all turned this team off (instructions to enable the team under **My teams**).
- **The sidebar lists the account's computers visible in this team** under My DSH's entry
  (`MyDshNav` in `components/team/console-shell.tsx`), each a name and a dot,
  green while it is online, with a short id after a name two of them share;
  the chevron at the entry's end folds them away, remembered in the browser,
  and opening the page unfolds them. `/my-dsh` with no computer in the address
  opens the one this browser opened last, else the first online, else the
  first. The list is read again every ten seconds, since the sidebar is on
  every team page and does not open the relay's socket for itself; the page
  reads its own when the relay says a computer or a pairing changed
  (`useComputersChanged`, `presence`), so a computer coming online or going
  away moves it along by itself, and a browser that cannot keep a relay key
  reads it every ten seconds instead. An edition's page reached on several computers folds its
  own out the same way (`TeamPage.subnav`).
- **The column beside the sidebar is the open computer's**: its name,
  online or offline, operating system, whether this browser is paired with it,
  and a settings button, which opens its settings page. Below, New Session and
  the native-shaped browser show the latest-prompt order by default, pinned
  Sessions first, then Ungrouped. Workspaces fold with their state kept per
  computer; each shows five Sessions plus current/running/waiting/completed
  rows, then Show more/less. Search matches title, Workspace and id immediately
  and adds native content snippets; opening a hit exits search, expands its
  ancestors and scrolls its row into view. The registry follows
  `workspace/follow`, including empty Workspaces and live pin/archive changes;
  an older plugin uses the list marks. A real Workspace's trailing + opens a
  draft addressed by its native `workspaceId`; `session/create` uses that id
  directly, including an attachment draft, unless the member picks another
  directory. Ungrouped has no Workspace action. Archived rows follow the selected filter,
  except the open one. Right-click and More share pin, rename, copy and archive;
  double-click renames in a dialog. Desktop keeps a fixed 280px Session column,
  while a narrow screen opens an accessible modal drawer. Until the computer answers,
  the column says why it lists nothing (offline, not paired, PIN, connecting).
  The alarm clock left of the settings button opens the computer's DSH
  Schedule in the right column ([automation-tasks.md](automation-tasks.md)).
- **The right column** follows the computer's state, one at a time, and only
  the last offers a session: offline (open DSH on it, or remove the
  computer);
  online but not paired with this browser (the six-letter code from the
  Teamwork panel's Phone page, the eight-digit safety code to compare, then
  approval on the desktop: "Pairing" above, unchanged); paired and connecting,
  until the computer answers over the encrypted channel with its sessions or
  its PIN state; the channel failed, with a retry; the computer's PIN,
  `owner`'s; and then a session, or a new one started by its first message.
  A new session and the session it becomes are one view (`Conversation`), so
  the address taking the new id draws nothing twice. Above the states before
  it, the computer's name with its operating system and DSH version on
  the left, and on the right whether it is online (green) or offline (grey,
  with when it was last seen).
- **The settings page** takes the right column: the computer's name, which
  the member may change; its native DSH Web, opened from here while the
  computer offers it, else how to turn it on; every pairing of the account to
  the computer, the phone app's and every browser's, with its name, status,
  last use and whether it pushes, this browser marked, each removable; and
  removing the computer.
- **The composer is laid out as DSH's own input bar**: a new session waits in
  the middle of the column, its folder and preset above the box; the box's
  bottom row holds the attachment control on the left and the model, its
  effort and the round Send (Stop while it runs) on the right, and moves to
  the foot once the session starts; a started session's folder and preset
  sit under its title. The conversation, the task Dock, the goal and the
  composer share one width container (`dsh-session.tsx`), so the docks keep
  the text column's width and the composer reaches 16px past it each side
  where the column is at least 1024px wide (narrower, as with the sidebar
  open, it keeps the text's width). `.session-content` reads the column from
  that container, so the conversation's scrollbar gutters do not narrow it.
- **A turn's steps are laid out as DSH's**: folded under one line counting
  them; open, one quiet line per action with its kind's icon, a verb and the
  agent's own `description` of the call (kept beside `summary` by
  `packages/relay-client`), else what it acted on. A step opens to its
  command, file and output; one that settled well shows no status, one
  running spins, one that went wrong says so with a non-zero exit code.
- **A new session** offers the computer's folders, presets and models (with a
  model's reasoning efforts where it has them) before its first message, and a
  session's model and effort change while it is idle, through
  `teamwork/configuration` and `teamwork/selectModel` as the app does; a plugin
  that reports none leaves the computer's defaults.
- **A session** is followed as on the phone: a snapshot that fits the
  channel, "Show earlier messages" for what came before it, and a follow that
  comes back by itself after the socket, the channel or the computer drops
  ("Frames" above).
- **The server** ([ADR 0048](../adr/0048-the-console-manages-every-device.md)):
  `GET /relay/hosts` answers the console's session cookie with the account's
  hosts, whether each socket is open, `last_seen_at`, `dsh_version`,
  `plugin_version`, `os`, `teams` and every pairing of the account to each, `current`
  when its handset credential is this browser's. It answers the app's Bearer
  too, with its handset credential, listing the same hosts with that
  handset's own pairings only ([ADR 0061](../adr/0061-the-app-lists-the-members-computers.md)). `DELETE /relay/pairings/{id}` from that
  session revokes any pairing of the account to its own computers; an app's
  Bearer stays handset-scoped. Another device's pairing is revoked through the
  relay alone, as for an offline desktop (step 6 above).
  `DELETE /relay/hosts/{id}`, from that session alone, signs one of the
  account's computers out and forgets it with its pairing codes and every
  pairing to it: one lost or no longer used, or a record left by signing in
  again (a new `clientId`). Each host records `grant_id`, the sign-in its last
  hello came with ([ADR 0060](../adr/0060-plugin-tokens-are-revocable-grants.md)),
  and the same transaction deletes that grant and what was installed on that
  computer (`asset_installs`, docs/tech/shared-resources.md), so a connected computer is
  removed too: its socket closes with 4401 at once and its plugin finds itself
  signed out at its next sync. One that signs in again is recorded anew, under
  a new id, with nothing paired. Its phones hear `revoked` at once, and the desktop
  drops their trust when it next lists its pairings, as after any revocation.
- **Not built:** a team admin seeing a member's computers; telling a member
  their DSH or plugin is older than the team pins; push to a browser.
- **Verified by** `server/e2e`'s relay test, which pairs and passes encrypted
  calls once as the app and once as the console (a cookie from this site, no
  token); its personal pairing test, where `packages/relay-client`, as the
  console runs it, pairs with the plugin's own pairing code through the code,
  the safety code and the desktop's approval; and `server/relay/console_test.go`, which pins the console's reach:
  its own computers' pairings and records only, from this site only, and none
  of an app token's.

## Open questions

- **Several computers per member** (a question of the hosted edition's positioning). The schema
  allows several hosts. The app's first screen lists them, and opens the only
  one directly when there is one.
- **How long a pairing lasts with no use.** Expiring after 90 days idle is
  the proposal.
- **Whether the app's token should be shorter-lived than the plugin's.** The
  pairing is the revocable gate, so 30 days is acceptable to start.
- **The relay's region**, on the hosted service: the same question as the
  service's own.
- **A direct path between a phone and its computer.** Every frame crosses the
  relay, even when both are on one network or in one country and the relay is
  abroad. The channel is end-to-end encrypted already, so its transport could
  change underneath it: a direct connection on the same network, or a WebRTC
  data channel with the relay as signalling and its current path as the
  fallback. Recorded, not planned.

## How done is verified

- **End-to-end test (steps 3 and 4).** It runs in CI for steps 3 and 4: a real
  DSH with the teamwork plugin and a fake model, the relay, and a scripted phone
  client. It asserts that a session is created, prompted and followed, that a
  question is answered from the phone, and that the turn completes.
- **Refusals in the same test.** A method off the list, a revoked pairing, and
  another member's token are each refused.
- **Revocation timing.** Revoking a pairing closes its socket within one
  second.
- **Manual check before a release.** On a real phone, over a mobile network, a
  member pairs, drives a session, and answers an approval.

### Native Web on a personal computer

See [ADR 0064](../adr/0064-personal-dsh-native-web-relay.md) for the tunnel and
[ADR 0065](../adr/0065-native-web-sessions-and-shell.md) for its sessions, the
Teamwork bar and ending access from the computer.

Set `DESKTOP_WEB_DOMAIN` to a domain on another site than `APP_URL`'s, and
neither inside nor around another domain an edition serves: it may share a
site with one, since every edition subdomain refuses its siblings' requests
by Fetch Metadata (`edition.Host.ServeSubdomains`). Route its wildcard DNS and TLS to the same member-facing gateway
process that accepts `/relay/plugin`. The gateway keeps live host connections,
pending tickets in memory, so the first implementation uses one
process for these routes. Leave the variable empty to disable the gateway.

The owner opts the computer in with the Native DSH Web switch in the Teamwork
plugin's panel, off by default. It applies at once, needs the current DSH
host's loopback Web server, applies to personal computers without a local PIN,
and turns off again when the owner signs out or changes server. The platforms list an entry only while the
opted-in computer is connected. The owner can obtain a minute-long entry
ticket with their web session or mobile Bearer. Redemption is single-use, each connected host keeps at most eight unspent
tickets and can issue thirty per minute. Spending one starts a session the
gateway keeps per computer, at most sixteen, the one idle longest ending for a
seventeenth. The browser receives a sealed host-only cookie naming it. A
session ends, with every request and WebSocket it holds, when:
- a request comes from another User-Agent than the one that entered;
- no byte has moved for it in thirty minutes (an open WebSocket's bytes count);
- eight hours have passed since entry.
A sweep each minute ends lapsed sessions (ADR 0065).

DSH runs inside a shell the gateway serves on the computer's own origin under
`/__dsh/` (`server/relay/web_shell.go`, its files in `server/relay/shell/`,
its words in `server/relay/messages/`). A ticket is spent at `/__dsh/enter`,
which refreshes into the shell. The shell frames DSH below the Teamwork bar,
which shows:
- the computer, whether it is connected, and its traffic per second;
- the last connect time, and how long the session has lasted;
- "Back to Teamwork": to the phone app for a ticket asked with a Bearer, else
  to the console page the ticket request named (`returnTo`, only the member's
  My DSH);
- "End session".

A page opened at the top, by the address bar or a DSH link to a new window, is
redirected into a shell. Proxied pages may be framed only by their own origin
(`frame-ancestors 'self'`, DSH's own `frame-ancestors` and `X-Frame-Options`
removed). The shell is framed by no one, and runs only its own script. Its
status polling is not activity. A request no session admits gets a page
saying so, with a link to Teamwork, where a person opened it. The gateway
admits a proxied request only from the computer's own pages or straight from
its owner (`edition.FromOwnPages`): Fetch Metadata `same-origin` or `none`,
or, where a browser sends none, as Chromium does on a WebSocket handshake,
the exact Origin.
The computer shows when its native Web is in use: the plugin counts the
tunnels it serves and when one last moved, and its panel and
`teamwork dsh status` say "In use". "Disconnect all" in the panel, or
`teamwork dsh web disconnect`, closes the plugin's tunnels and sends
`webRevoke`: the gateway draws a new generation for the computer, so no cookie
opens any more, ends every session and drops unspent tickets, and the control
connection and paired phones stay. Turning the feature off, signing out or
reconnecting closes forwarded streams and requires a fresh ticket too.

The gateway asks for one outbound data socket per upstream connection, and,
once one is used, keeps four more asked for ahead (`desktopWebSpares` in
`server/relay/web.go`): each request takes a tunnel that already came, and
only waits for one when none has. A page's assets each take a tunnel, and one
asked for when needed costs a trip to the computer and a new connection from it
to the relay before any byte moves. A spare is used for eight seconds, since
the plugin closes a tunnel that carried nothing for ten, and no spare is asked
for while nothing is used.
The plugin authenticates to its own DSH with the page launch URL and adds
that cookie and the local Host and Origin on the computer. HTTP and WebSocket
bytes use the same data connection. This is a full native Web interface
with its normal local permissions. The gateway terminates browser HTTPS,
and the existing paired session interface uses a separate encrypted path.

Native Web cannot be installed as an app: a browser fetches the page's manifest
without cookies, so the gateway answers it 404 like any request without its
access cookie, and the console shows that error. An installed app would also
outlive the ticket that opened it.

My DSH offers the entry on the computer's settings page, and opens it in a new
tab without an opener.

**Verified by** `server/e2e`'s native Web test, which runs the plugin's own
relay client and connector in front of a stand-in for DSH's Web server: what
reaches DSH (its Host and sign-in, none of the browser's credentials, no
launch token), an upload DSH reads slowly, a body DSH ends by closing, DSH's
WebSocket, entry through the shell and its frame headers, and a reconnect and
`webRevoke` each ending the browser's access. The relay's own tests
(`server/relay/web_session_test.go`, `web_shell_test.go`) hold the idle and
absolute limits, the User-Agent binding, the seventeenth session's eviction,
status polling not counting as activity, the shell's redirect, headers and
`POST /__dsh/end`.
