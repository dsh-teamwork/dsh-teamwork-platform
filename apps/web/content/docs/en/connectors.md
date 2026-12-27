---
title: MCP connectors
description: Find external tools by task, review their access and connect your own account for team sessions.
---

MCP connectors let DSH use tools from external services. For example, connect GitHub to list your assigned issues in a repository. Your hosted team needs MCP connectors enabled, and the session must use that team's preset.

## Find a service

Open **MCP connectors** in the team console. **Team connectors** lists services added by an admin; **My connectors** lists the services you added for yourself.

In the **Directory**, search by a service's name, alias or task, such as “code review” or “meeting notes”. Search recognizes English and Chinese terms regardless of the interface language. Choose a category to narrow the directory; this does not hide your existing connections. Recommendations help you find a service, and do not connect it or change its permissions.

Choose **View details** before adding a service. Review its publisher, data destination, credential requirements, possible vendor charges and setup guide. The read-only example shows a first request to try. Viewing these details creates no connection and sends no credential to the service. The directory lists only the services this instance offers; an unlisted service is not a promise of support.

## Connect your account

1. In a directory preview, choose **Add and connect** to add a personal connector. For an existing team or personal connector, choose **Connect** in its row. **Add → Custom connector** remains available for a remote MCP address you already know.
2. Sign in or enter your own key as requested by the service. Review the selected account and grant only the access your task needs. Credentials stay on the server; do not paste keys into chat. Vendor plan requirements or usage charges may apply.
3. Select that team's preset in DSH. Try the preview's read-only example, or a request such as “List the Linear issues assigned to me this week.”

**Key saved** means the server stored your key. It does not mean that tool discovery or a call has succeeded. OAuth authorization also grants access without verifying a first call. Confirm the connection by trying a read-only request in a session; setup and authorization alone are not a live test.

## Team and personal connectors

Admins can add internal services for everyone, but each member connects their own account. Only you see your personal connectors, and they apply only to the current team. Adding a service for yourself does not authorize a teammate.

## If tools are missing

Check the team and preset, then the connection status and the service's setup guide. A saved key may still lack the permissions your request needs. A timeout or rate limit may be temporary; it does not by itself mean authorization has expired.

Choose **Reconnect** when authorization has expired, or **Disconnect** to stop using a service. Disconnecting removes that grant from your sessions on every computer.
