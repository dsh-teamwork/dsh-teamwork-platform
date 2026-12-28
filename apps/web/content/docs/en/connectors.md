---
title: MCP connectors
description: Find external tools by task, review their access and connect your own account for team sessions.
---

MCP connectors let DSH use tools from external services. For example, connect GitHub to list your assigned issues in a repository. Your hosted team needs MCP connectors enabled, and the session must use that team's preset.

## Find a service

Open **MCP connectors** in the team console. **My connectors** lists your own services alongside those added by an admin, marked **Team**.

In the Teamwork plugin, open **MCP connectors → Connector directory**. Select a card to open its details for the current team in your browser. Configure or authorize the service there. Local MCP servers stay in DSH settings.

In the **Directory**, search by a service's name, alias or task, such as “code review” or “meeting notes”. Search recognizes English and Chinese terms regardless of the interface language. Choose a category to narrow the directory; this does not hide your existing connections. Recommendations help you find a service, and do not connect it or change its permissions.

Select a service card to open its details. Review its publisher, data destination, credential requirements, possible vendor charges and setup guide. The read-only example shows a first request to try. Viewing these details creates no connection and sends no credential to the service. The directory lists only the services this instance offers; an unlisted service is not a promise of support.

The directory brings together GitHub, Gitee, Tencent Docs, Feishu, DingTalk, WPS and other services. Each card shows its brand, purpose, publisher and authorization method. Team application cards lead administrators to team configuration; members authorize their own accounts afterwards.

## Connect your account

If an administrator has explicitly configured a team shared key, you can
use that connector directly in a team preset. It has no personal Connect or
Disconnect action; see Team shared keys below.

1. On the card or in its details, choose **Add and connect** to add a personal connector. For an existing team or personal connector, choose **Connect** in its row. If the service uses a customer application, ask a team administrator to configure the team app first, then connect your own account from its team row. **Add → Custom connector** remains available for other remote MCP addresses you already know.
2. Sign in or enter your own key as requested by the service. Review the selected account and grant only the access your task needs. Credentials stay on the server; do not paste keys into chat. Vendor plan requirements or usage charges may apply.
3. Select that team's preset in DSH. Try the preview's read-only example, or a request such as “List the Linear issues assigned to me this week.”

After connecting, use the service in a team session. Start with the preview’s read-only example and check that the selected account has access to the resource you need.

### GitHub sign-in or PAT

GitHub always keeps the personal access token (PAT) option. **Sign in with GitHub** is available only when your instance operator has configured a dedicated connector GitHub App. Teamwork's own login app does not provide this connection.

Review the account, app installation and selected repositories before authorizing. Canceling or failing authorization preserves your current PAT; successful authorization replaces it. You can explicitly switch back by saving a PAT. An expired OAuth grant does not silently restore an old PAT. Verify issue reads and Cloud Git clone/fetch separately: access to MCP tools does not prove Git access. Pushing changes needs its own approval and repository permission.

## Service connection settings

In the **Directory**, choose **View details → Add and connect** for a service to review its official guide, destination, authentication, permissions and possible charges. No connection is created while you browse. Read the disclosure and authorize this Teamwork instance to hold your credentials before choosing **Add and connect**. Enter a token only in the following secure token form, or complete the provider's account authorization page.

These are personal connections for this team. Some use a provider's remote MCP server; others expose a small, read-only Teamwork adapter over the provider's API. An API adapter is not a claim that the provider operates a remote MCP server or that its full API is available. For example, the Apifox read exports the selected project's API documentation; it does not edit or invoke those APIs. Jenkins reads job status and last-build metadata, without starting builds or reading logs. Its credential is your `username:API-token`, never your account password.

Fixed-service setups use the displayed destination. For an instance-owned service such as GitLab, Jenkins or a company-hosted ZenTao MCP server, enter the exact HTTPS MCP/API URL approved by your administrator. This does not enable private-network access or bypass your Teamwork instance's outbound rules. A local-only helper is not a remote service URL. Choose a service offered by this instance, or add a custom remote MCP address.

### Team customer applications

For **Feishu documents**, **Feishu tables**, **Feishu calendar**, **DingTalk** and **WPS Cloud Docs**, a team administrator configures the customer application once under **Team resources → Team connectors**. The admin enters the client ID and a new secret, registers the exact callback shown by the form, obtains the provider's application permissions and confirms that the organization allows this Teamwork instance to hold the app configuration. The secret is never shown again. Members do not need to create an app or copy its secret.

Adding the app connects nobody, including the administrator. Each member opens **MCP connectors → Team connectors**, chooses **Connect**, checks the provider account and grants their own access. The administrator must do the same to use it personally. Sharing an application registration does not share a user's authorization, documents or other private resources. Do not substitute a tenant/app token or Teamwork login credential for a user grant.

Only an administrator can replace or remove the team application. Replacing its client ID/secret invalidates all member grants; everyone must authorize again. A failed replacement leaves the previous configuration and grants intact. Removing the team connector removes its app configuration and all connections. An administrator sees connection counts, not members' tokens, private resources or personal connectors.

Disconnecting your account affects only you. An older pending authorization or refresh cannot restore it, and other members stay connected. Existing personal customer-app connectors remain private and usable; they are not automatically converted. New personal creation of these five customer apps is no longer offered. To move an existing private app, have an administrator create a team app explicitly and authorize it separately, then remove your old personal connector when ready.

Feishu document access reads specified documents. Tables and calendars each require their own connector and user grant; neither reuses or broadens your document grant. The calendar connector lists visible calendars and reads selected events within a bounded date range. Table reads return bounded pages, without bulk export.

DingTalk reads your permitted calendars, selected events, your own to-do items and bounded pages from selected tables when the required application and user permissions are approved. The service derives the task/table operator from your user grant; a tool request cannot choose another person's identity. Adding a capability is not permission to broaden an existing grant silently. Provider application permissions and your own authorization must both allow the resource. Read-only tools can still require broader provider scopes, so review the exact permissions rather than assuming the connection is narrowly scoped. Real-service compatibility remains part of final acceptance.

WPS Cloud Docs uses its documented confidential user OAuth flow and rotating refresh tokens. Its native MCP requires the broad `delegated:kso.mcp_yundoc.readwrite` permission, including writes, and transparently forwards the provider tools. Start with an authorized document read and approve changes separately. The official guide currently requires interface signature verification to be disabled for MCP. This flow does not claim MCP OAuth discovery, PKCE or remote revocation. The older personal raw-token option remains available and requires replacement when its token expires. See the [official MCP setup guide](https://open.wps.cn/documents/app-integration-dev/mcp-server/use-guide).

### Personal keys and application authority

Legacy raw WPS access tokens and ordinary personal keys keep their existing personal connection flow. They are not shared by configuring a team customer app. WeCom and TAPD also stay personal and use **application authority**, rather than a personal user grant. Their token form explains that distinction:

- **WeCom:** enter the corporation ID, application secret and permitted department ID. The read is limited to direct members of that configured department, without recursively listing departments or exposing phone numbers and email addresses.
- **TAPD:** enter the permitted workspace ID, API user and API password issued for the project application. Requirement reads are bound to that workspace; a tool request cannot choose another project.

Use only application credentials you are authorized to entrust to this instance. Each member's saved connection stays separate. Search and map keys also remain on the server; do not put keys or credential-bearing URLs in chat, screenshots or shared configuration.

### Check your connection

After connecting, read a resource needed for your work and confirm the selected account. Read one permitted resource, verify that an inaccessible resource is denied, then disconnect and confirm that the next request is denied. Test each client you intend to use, including Cloud DSH while your desktop is offline. A scheduled task must use its executing member's authority; another member's connection does not authorize it.

Keep status updates as unsent drafts until you approve sending them. Read-only adapters reject unsupported operations, and a successful read does not authorize a later write. Real-account, provider-plan and client checks remain your final acceptance steps; local tests and a saved key do not replace them.

## Team and personal connectors

Admins can add internal services and configure supported customer applications for the team, and choose either member authorization or an explicit team shared key for a custom MCP service. Only an admin can change the team's app registration; no member, including an admin, receives another member's user grant. Only you see your personal connectors, and they apply only to the current team. Adding a service for yourself does not authorize a teammate. A team-owned application stays with the team when its adding administrator leaves.

### Team shared keys

For a custom remote MCP service, an administrator can open **Team resources →
Team connectors → Add → Custom connector**, check its address, then choose
**Team shared key**. Enter the key separately from the URL, set its header
and prefix under **Advanced**, and confirm that the organization allows this
instance to hold the key and every team member to use its service account.
Use a dedicated account with the intended resources and permissions.

Members can use it directly without receiving or entering the key. All
members share that upstream identity, permissions and quota; this is not
individual OAuth authorization or proof that the upstream identifies each
member. This mode does not add per-role/tool restrictions or a call-audit
store. Existing personal keys, customer-app OAuth and directory setups are
unchanged and are not converted automatically.

Only admins can **Configure or rotate shared key**, **Clear shared key** or
remove the team connector. The key is never displayed again. A new key
applies to subsequent calls; older MCP sessions restart. Clear stops team
access and closes streams on their next check. Already dispatched provider
operations may still finish. Local clear/removal does not revoke a key at
the provider; rotate or revoke it there separately. A departing member
loses access while the remaining team keeps its configuration.

If the shared key is missing or refused, ask a team administrator to restore
it. Permission denial or a temporary failure does not erase the stored key.
Configuration does not certify a working service: with two dedicated test
members, try an authorized read, a denied resource, rotation, clear and
member removal. Check each intended client, including Cloud DSH with the
desktop offline. Avoid mutations until separately approved.

## Team and workspace boundaries

DSH attaches team connectors to sessions bound to that team, including a
second session in the same team workspace. A personal workspace outside the
team workspaces does not inherit them. An already bound session keeps its
team when its working directory changes; start a new session in the target
team workspace to work for another team. Check the selected team before
using a same-named connector.

The assistant's conversations and files belong to the member in the selected
team. Your work sessions in that team can reuse your assistant workspace;
another member or the same account in another team cannot read it. A team
shared key shares the upstream service account, not assistant conversations
or files. Upstream resource permissions still need their own acceptance.

## If tools are missing

Check the team and preset, then the connection status and the service's setup guide. A saved key may still lack the permissions your request needs. A timeout or rate limit may be temporary; it does not by itself mean authorization has expired.

Choose **Reconnect** when authorization has expired, or **Disconnect** to stop using a service. Disconnecting forgets the grant here and denies the next request from your sessions on every computer. For team customer applications, your disconnect leaves the team's app configuration and other members' connections intact. It shows as not connected, not as an expired authorization. Only a team admin can remove the application or replace its credentials for everyone. Local removal does not guarantee remote revocation. Members can revoke their own provider authorization separately. A team administrator handles rotation of the team's application secret at the provider and in Teamwork.
