# Usage points and team budgets

> **Status:** Current — community metering, budgets, optional atomic model funding and edition meters · **Updated:** 2026-12-03

Community instances measure model usage and enforce team/member/provider
reference budgets without a hosted account, payment service or subscription
([ADR 0021](../adr/0021-community-usage-and-budgets.md)). This document describes
the implementation and its current provider limits.

## Ownership and prices

Optional model funding uses the public transaction described in
[ADR 0024](../adr/0024-atomic-model-funding.md). `edition.Host` registers a
named participant, lends a lifetime-bound SQL executor, and publishes protected
model configurations. Its immutable quote supplies the public request price;
team admins can read that rate but cannot replace it with a BYOK reference rate.
An absent participant refuses the owned route. BYOK never falls back to funded
capacity. Funding owners implement their own monetary records and do not parse
provider responses independently. Operator-only recovery records estimates and
settles both resource sets together; the team API remains limited to BYOK.

A funded route states its own bounds ([ADR 0054](../adr/0054-a-funded-route-states-its-bounds.md)):
the quote's `MaxInput` and `MaxOutput` size the hold through `usage.RouteBounds`,
which keeps the request checks below for every route, and its `Body` adds
fields no caller may send (an aggregator's routing object), never a forwarded
one. Settlement hands the participant the upstream's own price for the call
(`UpstreamCost`, OpenRouter's `usage.cost`) beside the tokens, both read by the
one observer; the participant decides what that price means.

The configuration a funded route publishes carries the bounds the plugin sizes
the model by: `PublishModel` takes an `edition.OwnedModel` and writes its
`contextWindow` and `maxTokens` into the model's `data`, each from 1 to
10,000,000 as every team model's are. The plugin offers no model without a
`contextWindow`. Publishing the same configuration again with another name or
other bounds rewrites it under a new version, so members' plugins sync the
change; an unchanged publication is a no-op, and one into a team that no longer
exists is `edition.ErrTeamGone`. A team's admin removes an owned model as any
other (`DELETE /api/teams/{teamId}/configs/{configId}`, refused while a preset
calls it); its edition hears `edition.ModelRemoved` with the `ConfigID` in the
same transaction and forgets the route, so publishing it again adds it back.
Its name, bounds and rate stay the edition's to change.

An edition that takes a model out of service publishes it with
`OwnedModel.Offline`: the configuration stays in the team, so presets that call
it stay whole, and its `data` carries `"offline": true` under a new version.
The plugin offers it to no session and words a preset on it as not ready; the
console marks it on the models page. Publishing it again without `Offline`
brings it back in every team at once. Only an edition sets the mark: an admin's
model with `offline` is refused. Calls are refused by the edition's own route
check, whatever the mark says.

`server/internal/usage` owns normalization, immutable model rates, usage rows,
policy/window reservations, settlement, recovery and notification work. The
existing authenticated team API and console expose it on SQLite, Postgres and
MySQL. Nothing installs a cap automatically. Admins configure reference rates
in Models, then daily/monthly caps in Budgets; Usage shows the resulting calls.
A rate is required: a model without one for the provider and upstream model it
calls now is refused `model_unpriced` before any hold, budget or none
([ADR 0050](../adr/0050-every-call-needs-a-rate.md)), and the team summary's
`unpricedModels` lists such models by the same rule.

The scale is `1 CNY = 1,000 reference points` and `1 point = 1,000,000,000`
integer accounting units ([ADR 0022](../adr/0022-reference-usage-accounting.md)).
CNY-per-million-token rates accept six decimal places, with checked integer
arithmetic and decimal-string amounts over HTTP. Admins choose estimated cost
or deliberate internal weights. While the basis is estimated cost, the model-rate form can fill in one click from Models.dev or OpenRouter, converting base USD
text-token prices with Frankfurter's latest USD/CNY reference rate; there is no
multiplier, since a rate is a team's own budget share rather than a resale
price. Suggestions round up to two significant digits (at
least one reference point per million tokens for positive costs). Missing rates
remain unchanged; a failed or stale FX lookup disables price application rather
than guessing a rate. Conditional and non-text charges are not represented.
The administrator reviews the values (or undoes the fill) and saves through the existing rate API;
lookups never persist data or create an upstream association.

Prices have immutable revisions tied to effective model/provider identity.
Capture the price before dispatch; changing rates never reprices old calls.
Referenced presets use the effective model's price. Cache subcounts are already
inside input, and reasoning is already inside output. Sum disjoint buckets
once. A missing rate refuses the call, never a zero-price assumption; rows
recorded `unpriced` before that rule remain resolvable. Explicit zero rates are
supported. No prompt or response text is stored.

## Admission and calendar windows

A request resolves current membership and its actual model before entering a
short SQL transaction. A team guard row serializes policy selection across
instances. Reserve all applicable team, per-person and provider point/token
caps together, commit, then dispatch. Each cap requires
`spent + reserved + request_bound <= limit`; conditional counter updates and
append-only events protect/reconstruct the projections (ADR 0023).

Policies support day/month in an explicit IANA timezone, point caps, input,
output and total-token caps. Every enabled applicable cap must pass, including
for admins. The default-member policy creates a separate window per member;
a member override replaces that period's default. An override can be limited,
unlimited, or restored to inheritance. Disabling enforcement retains tracking.
Changing a cap or replacing a default/override never resets consumption.
New policies start counting at activation, without retroactive charges.
`Host.EnsureTeamBudget` reconciles a system team's small team/default-member
point cap through the same service; an identical policy writes no revision or
audit event.

A timezone edit takes effect at the old boundary. DST produces real 23/25-hour
days; new windows cannot overlap the preceding one. Reservations always settle
into their original window, including after a reset. Clock regression fails
closed. Weekly/lifetime windows, request-rate and concurrent-call caps are not
implemented in this slice.

## Supported hard-limit routes

For a team's own (BYOK) budget, the initial bound adapter supports direct `https://api.deepseek.com` (optionally
`/v1`) text/local-function calls to `deepseek-flash`, `deepseek-v4-pro` and
known Flash aliases. Use the documented full 1M-token context as the conservative
input bound; forward an explicit `max_tokens` output bound, translating the
client alias when necessary. An omitted cap stays off the wire and reserves up
to 393,216 output tokens; an explicit lower cap reduces that reservation. A
funded route uses the same checks with the bounds its quote states. A reasoning
model's earlier reply is replayed with its reasoning as the upstream named it (`reasoning_content`, `reasoning`,
`reasoning_text`, or OpenRouter's `reasoning_details` array) and forwarded
unchanged: it is input, which the input bound covers. Custom proxy URLs,
images/files, server tools and unknown billable fields cannot inherit this
contract. See the upstream
[completion contract](https://api-docs.deepseek.com/api/create-chat-completion/)
and [model limits](https://api-docs.deepseek.com/quick_start/pricing/).

Full-context preauthorization can reject a short prompt if the remaining budget
cannot cover a maximum call. This trades availability for a conservative cap;
it does not claim a character heuristic is an accurate tokenizer. Actual
measured consumption releases the unused hold. Other BYOK providers still have
JSON/SSE reporting with enforcement disabled; enabling a hard cap rejects an
unverified route before it reaches the provider.

Protocol replay tests exercise this adapter. No live-provider certification or
paid production rollout is implied by those tests. Supplier contract changes
require a new review before continuing to claim a hard bound.

## Settlement and recovery

The gateway forwards provider bytes while a bounded observer extracts usage and
counts generated text without retaining conversation content. Trust final JSON,
or SSE with transport EOF that ends with `[DONE]` or on its usage frame (MiniMax
sends no `[DONE]`); a frame after the usage leaves it incomplete. A complete,
valid report settles as measured usage. Valid supplier tokens from an
interrupted or otherwise incomplete response settle as an automatic estimate
instead of becoming a team administrator's work item.

When no valid supplier report exists, the observer supplies a conservative local
estimate from the actual request JSON and the generated text, reasoning and tool
arguments received before the failure. The heuristic charges one token per three
UTF-8 bytes, rounded up, plus one for a nonempty input or output; it is not a
provider tokenizer and deliberately overestimates ordinary ASCII. Estimated
input is uncached. Automatic estimates use the call's immutable rates, settle
its public reservations and any edition funding in the same transaction, release
unused holds, and retain the estimate source and transport/observation code. A
late complete supplier report is separate evidence and does not silently replace
an estimate.

Each call has a persisted 15-minute deadline. A maintenance loop every 30 seconds
marks overdue running calls pending after a grace period and automatically
recovers legacy pending model rows that already hold supplier tokens. It never
redispatches an ambiguous request or releases a hold merely because the process
disappeared. A request with neither supplier evidence nor a local estimate stays
pending for operator analysis and is omitted from every team usage, stats,
summary and export read. An edition may offer an operator-only funded recovery;
there is no team usage-resolution route or console.

An observed maximum overrun records actual consumption and the
`usage_bound_exceeded` signal for operations, but does not suspend the route or
ask a team administrator to review it. Unpriceable arithmetic overflow remains
an operator-only pending record. These rules change reference budgets and hosted
settlement, never the supplier's own invoice.

## Edition meters

An edition may register its own kinds of usage, such as a cloud computer's
running time ([ADR 0036](../adr/0036-edition-meters.md)), through
`edition.Host.RegisterMeters` (`server/edition/meter.go`,
`server/internal/usage/meter.go`). A community instance registers none.

- **A meter** has a name, a unit, and labels for both in `en` and `zh-CN`.
  Names are unique on the instance, and an extension registers once.
- **`Reserve`** holds points for one member in every applicable team and
  member window, under the same budget gate and cap checks as a model call,
  and calls the edition's `ReserveMeter` in that transaction. It writes a
  usage row with `meter` set and no config, provider, model or tokens.
  Provider policies and token limits do not apply. A hold lasts at most 24
  hours.
- **`Settle`** records the measured `quantity` and the points the edition
  prices it at, calls `SettleMeter`, spends the points and releases the hold.
  Settling twice changes nothing; more points than were held settle and are
  flagged `usage_bound_exceeded`.
- **Recovery is the model call's:** an unsettled hold past its time is marked
  pending with its points still held, and only the owning edition settles
  it. Model-request operator recovery refuses it (`usage_meter_owned`).
- **Usage and its export show the row** by the meter's labels and quantity
  (`meter` in `UsageEntry`; `meter`, `quantity` and `unit` columns in CSV).

## API and console

| Route under `/api/teams/{teamId}` | Responsibility |
| --- | --- |
| `GET/PUT /model-rates/{configId}` | Read/edit revisioned reference rates; admins write |
| `GET /usage` | Paginated user/config/time-filtered request history |
| `GET /usage/stats` | Same authorization; a period of at most 92 days (30 by default): totals, every day in the caller's IANA zone, each model's and meter's points, each member's (only the reader's when the read is one member's), and each authenticated DSH origin's calls/points/tokens, for My usage and the admin's Usage dashboard |
| `GET /usage/export` | Same authorization/filtering, formula-safe CSV, maximum 10,000 rows; excess fails without partial output |
| `GET/PUT /budgets` | Applicable policies/current windows; admin revision-checked writes |
| `GET /budgets/notices` | Latest notification delivery states, own recipient records for members |
| `POST /budgets/notices/{noticeId}/retry` | Admin retries a failed notice after cooldown |
| `GET /summary` | The home's and the team overview's counts: last 30 days' calls and points, failed notices, windows past a notice threshold, the caller's quota summary and pending reviews; `scope=team` for an admin |

Members see their own calls, per-person policies/windows and notification rows;
shared team/provider limits remain visible. Admins inspect the whole team.
The budget page shows per-member current-period activity, spent/reserved points
and remaining enabled points after reservations. Unknown usage leaves remaining
points unconfirmed; lowered caps clamp availability to zero without hiding
actual consumption. Other scope caps must still pass admission.
Budget reads also return an advisory `summary` for the authenticated member,
including admins. It takes the minimum applicable team/member point allowance
after holds and preserves unknown usage. Token-only caps are flagged separately;
provider caps stay on the detail page. `resetAt` is the earliest policy boundary,
not a guarantee that all exhausted limits reopen then. Reads create no windows.
Companion clients load this independently of configuration sync, clear it on
team/account/server changes and never use it as an admission authorization.
The team summary (`GET /summary`, `usage.Service.Summary`) is what the console's
home and team overview open with (ADR 0049). By default it is the caller's own,
an admin's included: their own calls and the windows that apply to them. With
`scope=team`, which needs an admin, it counts the team's calls, failed notices
and every window past a notice threshold. Its thresholds are the notices'
(80, 95 and 100 % of a point cap), so the overview and the mail agree. Points
sum what the period spent, edition meters included; calls and `unpriced` count
model calls only, since a metered row is settled by its edition (ADR 0036).
`unpriced` says how many calls are still running without points. Pending and
legacy unpriced rows are excluded everywhere team usage is read.
Outsiders retain team-not-found behavior. Typed failures report exhaustion,
unconfirmed usage, missing prices, unsupported bounds and accounting failures;
limit errors include scope/reset time. CSV retains stable user/model ids and
leaves unknown amounts empty. All visible selectors use the custom component.

## Notifications

Insert 80/95/100-percent threshold notices in the accounting transaction. Each
policy selects admins, the affected member, both or none; team/provider scopes
notify admins only. Thresholds use actual spent amounts, not temporary holds.
Unpriced points cannot trigger a claimed points threshold; token thresholds
still work. Notification failure never changes a budget result.

Workers lease outbox rows, recheck current membership/role/preferences, skip
expired windows and suppress obsolete lower pending thresholds. Reuse SMTP,
the one email layout (HTML and a plain-text twin, localized), originating
instance links and stable Message-ID values.
Retry transient failures with bounded backoff/jitter; terminal failures are
visible for administrative retry. Delivery is at least once because an SMTP
acceptance can precede a worker crash. No arbitrary external recipient or
conversation content is included. No SMTP leaves the console usable and queues
unsent notices until a configured sender can handle them.

## Verification and next boundary

Tests cover three-dialect concurrent admission across database clients and the
actual authenticated gateway, exact releases, stale forms, override inheritance,
policy edits, midnight/DST, lost processes, explicit recovery, retained evidence,
notification leases/retries/audience changes, cross-team/member isolation and
CSV injection/oversize refusal. The repository gate checks types, lint, docs,
generation drift, tests and builds; isolated browser walkthroughs verify the
admin/member workflows. Live upstream calls are a separate launch gate.

A later closed wallet participant must reserve and settle in the same SQL
transaction and restrict hosted monetary adjustments independently. It must use
this normalizer/budget engine, without querying open tables from closed code.
Hosted model supply, real prepaid/promotional balances, CNY 10/5 trial grants,
payments, refunds/disputes and financial reconciliation remain separate work.
