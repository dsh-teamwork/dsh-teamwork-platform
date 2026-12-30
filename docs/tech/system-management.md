# System management

> **Status:** Current · **Updated:** 2026-12-30

Platform owns instance administration; editions extend its guarded API and shared console instead of maintaining a second user-management implementation.

## Service roles

`SERVICE_ROLE` is `combined` (default), `user`, or `manage`; any other value fails startup. Community installations use `/manage` for the console in either combined or management mode. `ADMIN_EMAILS` is a comma-separated instance administrator allowlist, independent of team roles; without it no management routes are registered. No first account automatically becomes an instance administrator.

| Role | Serves | Background work |
| --- | --- | --- |
| `combined` | User routes, authentication, and enabled instance management | User maintenance |
| `user` | User routes and authentication; management API and `/manage` return 404 | User maintenance |
| `manage` | Instance management and authentication; no team API, plugin authorization or model gateway | No usage maintenance |

Set `APP_URL` to the actual origin. Separate processes share `DATABASE_URL` and the provider encryption secret, but use distinct `AUTH_SECRET` values and host-only cookies. Run the user service for usage recovery and notification work. Configuration changes require process restart; the process reads its supplied administrator/key provider on every request.

The community administrator can use the configured Google, email-code or local password door. With passwords, the first account is created at `/setup`, which the sign-in page offers to whoever arrives first (ADR 0070), on the combined or user process only (a `SERVICE_ROLE=manage` process neither offers it nor accepts `/api/auth/setup`); add that email to `ADMIN_EMAILS` explicitly. An account required to change its password cannot access management before doing so. Team administrators cannot create initial passwords for allowlisted addresses or reset their passwords. On split community deployments, configure the same `ADMIN_EMAILS` on the user process to reserve those accounts too; `SERVICE_ROLE=user` still refuses all management routes. Only allowlist accounts whose existing credentials the operator trusts.

## Capabilities and boundary

`GET /api/admin/users` and `GET /api/admin/teams` include personal DSH metrics per row. `sort` selects `registered`, `paired` (at least one confirmed, unrevoked pairing), `activeToday` (connected to the relay this UTC day), `online` (live lease), or `lastActiveAt` (latest successful connection in retained history, null if absent). Activity history is retained for 93 days. Counts are distinct hosts, not phones or people. Teams also report `members` and include each current member's hosts, even if counted in another team. Sorting precedes pagination; `direction` defaults to `desc` and also accepts `asc`. Missing timestamps come last. Without a metric, newest accounts or teams come first.

The overview counts all users, seven-day registrations and teams. Users can be searched by email/name and their display names corrected. Teams can be searched by name, exact ID or member email; the detail lists paginated membership. `GET /api/admin/users/{id}` adds memberships, personal DSH version and connection metadata (50 latest), valid mobile app sign-in counts and recent model activity. `GET /api/admin/teams/{id}/usage` reports team Token and workspace metrics over 30 UTC dates including today, plus current DSH inventory for current members; personal DSH can count in multiple teams. These details do not expose knowledge or request content, page titles or contents, device names, credentials, or raw events. System diagnostics show the service role, database dialect and boolean configuration states, never credentials, connection strings or provider keys. The same page lets the current administrator choose English or Simplified Chinese through the existing locale API, which writes the profile and browser cookie. In the sidebar, theme selection sits above the profile divider on desktop and in the mobile drawer.

`GET /api/admin/activity` returns read-time account and team totals, creations, and aggregate model usage for an inclusive range of 1–93 UTC dates ending no later than today. An omitted `to` defaults to today and an omitted `from` defaults to `to`. Model rows are grouped by routing and model, with metered resources excluded.

`GET /api/admin/activity/overview` reports account creations, distinct affected budget routes, and model reliability for the selected UTC day, plus daily and deduplicated seven-day model activity. The console can select today, yesterday, or two days ago. The daily report also counts retained knowledge-document versions, request events, and page publications and updates, including private pages. Current document and shared-page inventory excludes deleted items and is measured at read time; page views are not tracked. Team gateway-key calls contribute to team activity but not to user activity or collaboration; account and team stock is measured at read time. `GET /api/admin/ops/tokens` adds daily/route/provider/model token reports with coverage; `GET /api/admin/ops/dsh` reports personal-DSH registration, lease presence, versions and daily activity. These responses contain no account, host or machine identity and no commercial, Cloud, search or mobile-installation fields. An edition may replace a shared operation at the same method/path to add aggregate fields; the common mount keeps one guarded route rather than registering a duplicate.

The DSH report also counts distinct registered hosts with confirmed, unrevoked phone pairings, now and at each UTC day end, from surviving records. The collaboration and resources reports (`GET /api/admin/ops/collaboration` and `/api/admin/ops/resources`) provide current inventory and daily creations, version updates or loop completions. The console offers 7, 14, 30 and 60 days. Shared-page inventory counts non-private live pages; publication and update flow includes private pages. Resource inventory excludes archived and withdrawn items. Creations count surviving records, not page views or installs.

`GET /api/admin` describes the registered route set. Reads and ordinary writes accept an allowlisted session or `MANAGE_API_KEY`; key writes require `x-agent-id`. A supplied invalid key never falls back to cookies. Cookie writes require same origin and JSON. Management permissions do not grant access to private conversation content or disclose team provider secrets. Ordinary account mutations are attributed in service logs; this is not a full audit-event store.

Account suspension, individual session/token revocation, team lifecycle writes and a searchable audit log are not implemented by this slice.

## Edition composition

`server/manage` owns authentication guards, common routes and embedded community assets. `apps/manage` exports the shell, base-path handling and shared components through `@dsh-teamwork/manage`. `Host.AddAdminRoutes` adds routes under the same guard and index. `GoogleOnly` financial routes require an actual allowlisted Google session even when an automation key is otherwise valid. `Host.SetAdminConsole` selects edition assets, base path and session-door restriction; `Host.SetWebConsole` is its counterpart for the web app (ADR 0041). Editions must disable user-only mounts and workers on the management role; shared financial participants may still register for operator recovery.

The role is a server boundary, not merely a navigation flag. Tests exercise both forbidden surfaces with valid credentials, ordinary administrator authentication, key precedence, CSRF, search and pagination.

`mountAdmin` accepts `teamActions(team)` to place edition-owned navigation beside each team and in its detail header. `extraNavGroups` adds whole task groups before System; an item's `query` defines a saved view and `preserveQuery` names current filters such as `from`/`to` that its link retains. The base groups are Overview, Customers and System. The community default adds no edition group; the shared directory owns search and membership rendering.
