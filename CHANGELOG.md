# Changelog

Every key change to DSH Teamwork, newest first, by date. An agent starting a
task reads the top of this file to learn what moved recently; git holds the
detail. What counts as key, the entry format and how old entries are compacted
are in `CLAUDE.md`, "The changelog".

## 2026-12-31 — Open conversation references in the session sidebar

- **What:** Knowledge documents and shared pages open as tabs alongside files. Long documents scroll inside the sidebar.
- **Why:** Keep the composer in view and avoid covering the conversation when the sidebar opens.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/session-sidebar.tsx`

## 2026-12-31 — Remember the home page language

- **What:** Temporarily redirect English visitors from `/` to `/en/` and remember the first supported browser language for a year. Keep profile and manual choices ahead of browser detection.
- **Why:** Show the preferred home page without changing explicit language links.
- **Breaking:** None
- **Upgrade:** Rebuild the web pages and server together.
- **Refs:** `CLAUDE.md` (Locale)

## 2026-12-31 — Publish separate Chinese and English URLs for the AI workspace

- **What:** Serve public pages in Chinese at the original paths and English under `/en/`. Link both versions in navigation, metadata and the sitemap. Clarify the home and guide search titles and permanently redirect `/docs/admins` to the team setup guide at `/docs/models`.
- **Why:** Make both languages discoverable without cookies or browser language headers.
- **Breaking:** English links to bilingual public pages need the `/en` prefix to keep showing English. Console and legal URLs are unchanged.
- **Upgrade:** Rebuild the web pages and server together. Check the public sitemap and indexing reports as described in `docs/ops/analytics.md`.
- **Refs:** `server/internal/web`, `apps/web/src/public`, `docs/ops/analytics.md`

## 2026-12-31 — Align the public web footer with the homepage

- **What:** The shared footer now describes Teamwork as the team AI workspace for DeepSeek Harness in both languages.
- **Why:** Keep the product description consistent across public pages.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/messages/`

## 2026-12-30 — Focus local branch checks on critical Postgres paths

- **What:** Run the closed edition's critical Go tests on Postgres for local branch pushes including main. Use UTC, limit local worker contention and retain full remote CI on main and full local release checks.
- **Why:** Avoid local timezone failures, client worker timeouts and long full-suite runs on each branch update.
- **Breaking:** None
- **Upgrade:** Use `PUSH_GATE=1 git push` for the full local suite on any branch.
- **Refs:** `.husky/pre-push`, `CLAUDE.md`

## 2026-12-30 — Shorten the English session button in the hero demo

- **What:** Use “New” beside the session list heading in the English walkthrough.
- **Why:** Keep the heading and button on one line on the phone.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/report-demo.tsx`

## 2026-12-30 — Reuse the home page hero frames for session recordings

- **What:** Use the hero browser toolbar, phone status bar and device frames around the existing recordings.
- **Why:** Keep the devices visually consistent across the home page.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/devices.tsx`

## 2026-12-30 — Strengthen the browser frame in the device preview

- **What:** Add a thicker navy outline to the browser beside the phone on the home page.
- **Why:** Match the phone bezel without resizing either preview.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/devices.tsx`

## 2026-12-30 — Explain why teams need an AI workspace

- **What:** Pair the existing overview diagram with three numbered benefits in English and Chinese.
- **Why:** Show how shared knowledge, reusable skills and centralized AI budgets help teams work together.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-30 — Use a connected company CRM in the Q3 walkthrough

- **What:** Replace the sample CSV with a CRM connection, order lookup and CRM source labels in both walkthroughs.
- **Why:** Show how an agent can use a company's existing system as the source for a shared report.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/report-demo.tsx`, `apps/web/content/docs/zh-CN/connectors.md`

## 2026-12-30 — Show the Q3 report loading on both devices

- **What:** Show a brief shimmering placeholder and spinner before the report appears in each walkthrough.
- **Why:** Give the report card click or tap immediate visual feedback while keeping the shared page header in place.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/report-demo.tsx`, `apps/web/src/globals.css`

## 2026-12-30 — Show the full Q3 report workflow on both devices

- **What:** Walk through separate web and phone sessions from a typed request through order checks to opening the published report.
- **Why:** Show how to complete the task from either device without implying a handoff between them.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/report-demo.tsx`, `apps/web/src/public/client.ts`

## 2026-12-30 — Turn the foreground whale to the right

- **What:** Swim right from the same starting position just below the surface.
- **Why:** Keep the foreground whale moving in the same direction as the distant swimmers.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Keep the foreground whale just underwater

- **What:** Swim left at a shallow depth while the two distant whales continue their original surface cycles.
- **Why:** Keep the large whale below the waves without losing its gentle swimming stroke.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Restore the full whale profile on the home page

- **What:** Restore the original whale proportions, swim and translucent waves from `90ee82a7`, keeping two distant whales.
- **Why:** Show the main whale's full silhouette as it swims below the surface.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `90ee82a7`

## 2026-12-30 — Tilt the main whale into its dive

- **What:** Pitch the main whale head-first during descent instead of lifting only the tail.
- **Why:** Show the slope of the dive across the visible back even when the tail is offscreen.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Let the main whale's tail follow the dive

- **What:** Add a slight upward tail motion during the main whale's descent.
- **Why:** Let the tail settle after the shoulders without a separate flukes-up pose.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Keep two distant whales on the home page

- **What:** Remove the swimmer clipped by the right edge at the start of the animation.
- **Why:** Leave more open water behind the main whale.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Bring back the original large whale and layered sea

- **What:** Restore the engraved whale artwork and slow surface swim from `8ca33b89` alongside the current cross-device demo.
- **Why:** Keep the broad back close to the waterline and let the submerged body fade into the waves.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `8ca33b89`

## 2026-12-30 — Restore the quiet surface glide

- **What:** Let the home page whale swim level and sink as one silhouette with its tail underwater.
- **Why:** Keep the background motion subtle without a separate tail flourish.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Shorten and reverse the surface whale

- **What:** Turn the whale to the right, lower its body continuously and finish the dive with two curved, asymmetric flukes.
- **Why:** Keep the whale in proportion with the sea and separate the body's descent from the tail stroke.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Follow the changing waterline of a blue whale dive

- **What:** Move the crest from the long back to the hindquarters, then raise a broad tail stock and lower the nearly level flukes in a thirty-second cycle.
- **Why:** Convey the whale's weight and changing perspective without bending the entire silhouette or adding bright spray.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`

## 2026-12-30 — Quiet the home page dive

- **What:** Draw the back, tail stock and flukes as one low-contrast silhouette and slow the dive.
- **Why:** Keep the whale connected and solid without drawing attention away from the demo.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/tide.ts`, `apps/web/src/public/sea.tsx`

## 2026-12-30 — Follow one mobile session through a report update

- **What:** Keep one phone thread in view as the agent checks the team's sales rules and updates the chart. Show a single whale turning and diving flukes last.
- **Why:** Connect each execution step to its result and keep the ocean quiet behind the work.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/report-demo.tsx`, `apps/web/src/public/tide.ts`

## 2026-12-30 — Shorten the home page tour

- **What:** Show shared reports, knowledge, usage and mobile DSH sessions in twelve seconds with console icons and a larger surfacing whale.
- **Why:** Show the first handoff immediately and convey the whale's scale without showing its full outline.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/report-demo.tsx`, `apps/web/src/public/tide.ts`

## 2026-12-30 — Show a quarterly review across devices

- **What:** Illustrate a shared report updated from a phone, with a layered ocean and a new humpback engraving in the background.
- **Why:** Show a complete handoff without making visitors read a scaled-down console or follow several simultaneous animations.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/report-demo.tsx`, `apps/web/src/public/tide.ts`

## 2026-12-30 — Connect the browser and phone in the hero

- **What:** Show a pausable weekly report review across devices and let the whales swim along the waves instead of jumping.
- **Why:** Demonstrate a single team workflow while keeping the surface scene calm.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`, `apps/web/src/public/tide.ts`

## 2026-12-30 — Show the team workspace in the home page hero

- **What:** Introduce the team AI workspace, shared knowledge and centralized controls alongside a weekly report, phone preview and actions to create a team, self-host or download the app. Show the edition's community link next to plugin installation instead of GitHub.
- **Why:** Show what teams can do before asking visitors to install a plugin.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-30 — Unify management table headers

- **What:** Apply the Users table header style to all operator tables in both themes.
- **Why:** Keep column labels consistent across lists and reports without changing data alignment.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** [Design](docs/design.md)

## 2026-12-30 — Show personal DSH activity in user and team lists

- **What:** Add sortable registered, paired, active today and last active DSH metrics to both management lists, and member counts to teams. The list APIs also return online counts.
- **Why:** Operators can compare accounts and teams without opening each detail page.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** [System management](docs/tech/system-management.md)

## 2026-12-29 — Bring web and mobile together on the homepage

- **What:** Show side-by-side mobile and web workspace previews with independent playback, group Web, iOS and Android links, clarify local DSH setup and shorten the FAQ and deployment section.
- **Why:** Make it easier to choose where to continue working.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/devices.tsx`

## 2026-12-29 — Show scheduled write scope and confirm resume

- **What:** Display named task destinations and keep sensitive operations behind confirmation.
- **Why:** Avoid repeated decisions for routine dashboard and knowledge updates.
- **Breaking:** Existing task instructions can qualify for automatic writes. Review named destinations before rollout.
- **Upgrade:** Rebuild web and update the DSH plugin.
- **Refs:** `docs/tech/automation-tasks.md`

## 2026-12-29 — Compact Teamwork reviews on web

- **What:** Show the target and note first, with longer details available on demand.
- **Why:** Keep confirmation actions within reach when reviewing long reports.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/tech/relay.md`

## 2026-12-29 — Show DSH 0.4.0-rc.1 on the homepage

- **What:** Update the DSH version in both plugin installation hints.
- **Why:** Keep the hero and the lower installation section consistent.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `DSH_VERSION`

## 2026-12-29 — Give the sign-in page its own subtitle

- **What:** Highlight shared knowledge, tools and teamwork on the sign-in page in both languages.
- **Why:** Keep the welcome message independent of the homepage introduction.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `BrandPanel`

## 2026-12-29 — Identify the models in the homepage usage preview

- **What:** Show DeepSeek V4 Pro and Flash model IDs with the console's provider marks.
- **Why:** Match the models shown in the product guide.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/scripts/docs-shots/seed.mjs`

## 2026-12-29 — Loop full-frame collaboration demos in a compact layout

- **What:** Replace zooming GIFs with silent, pausable full-screen captures in one responsive scene selector.
- **Why:** Keep the whole interface visible and avoid scrolling past four separate walkthroughs on phones.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/design.md`

## 2026-12-29 — Turn the team overview into a visual table of contents

- **What:** Pair the overview question and three numbered points on collaboration, administration and mobile follow-up with the interactive DSH diagram on the right, stacking them on smaller screens.
- **Why:** Show how the team works together and link directly to each chapter.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/design.md`

## 2026-12-29 — Connect team pain points to the workspace overview

- **What:** Link devices, shared work, governance, models and hosting in the overview above five before-and-after examples.
- **Why:** Explain what changes at handoff and how teams control credentials and costs.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/design.md`

## 2026-12-29 — Restore quick plugin setup in the hero

- **What:** Emphasize long-term productivity and team control. Replace the hero’s team creation and self-hosting buttons with quick plugin setup, compatibility guidance and the configured community link.
- **Why:** Let DSH users connect without scrolling to the comparison table.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/design.md`

## 2026-12-29 — Show how teams reuse AI work and track spending

- **What:** Reframe the homepage around shared returns, annotate all four walkthroughs, show usage by member and model and restore the two-line closing headline.
- **Why:** Help team leads assess reuse and budget control before choosing a deployment.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/design.md`

## 2026-12-29 — Demonstrate agent workflows and show plan costs up front

- **What:** Show model controls, example usage, app download codes and the full edition comparison along a continuous ocean gradient.
- **Why:** Make shared work, budget decisions and deployment options visible at a glance.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/design.md`, `apps/web/src/public/home.tsx`

## 2026-12-29 — Show how people and agents share work

- **What:** Compare workflows, explore four collaboration examples and distinguish local agents from hosted trials on the bilingual homepage.
- **Why:** Show how to reuse team resources and choose a deployment before comparing features.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/design.md`, `apps/web/src/public/home.tsx`

## 2026-12-29 — Lead homepage chapters with customer questions

- **What:** Six bilingual questions introduce workspace value, collaboration, devices, governance, open source and getting started.
- **Why:** Help readers find answers while keeping navigation labels short.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-29 — Keep tool errors in the step details

- **What:** Web session activity titles no longer repeat a single step's failure.
- **Why:** A command can fail while the agent continues working.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `SessionSteps`

## 2026-12-29 — Explain the shared workspace through a weekly handoff

- **What:** Lead with hosting choices and show collaboration, devices and governance in that order. Replace the small-screen diagram with chapter links.
- **Why:** Show what a teammate can reuse before explaining how to configure DSH.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/public/home.tsx`, `docs/design.md`

## 2026-12-29 — Match the web composer to mobile

- **What:** Choose a model and its reasoning effort together and use the same stop button as on mobile.
- **Why:** Keep one model control and make stopping a turn familiar across devices.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** [My DSH](apps/web/content/docs/en/my-dsh.md)

## 2026-12-28 — Present DSH Teamwork as the team's AI workspace

- **What:** Show the workspace promise, self-hosting path and real collaboration screens on the home page. Aligned English and Chinese sign-in, README and product guide copy.
- **Why:** Explain collaboration, governance and cross-device access together.
- **Breaking:** None
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/messages`, `README.md`

## 2026-12-28 — Keep session navigation clear of the sidebar

- **What:** Compact the turn rail gradually as the transcript gutter narrows.
- **Why:** The previous breakpoint moved the rail against the divider while ample space remained.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/globals.css`

## 2026-12-28 — Restore conversation layout when reopening a session

- **What:** Keep folded activity, timing and passive file cards in local previews and retain recent reading state in memory.
- **Why:** Returning to a session should not insert missing steps or jump to the latest reply during refresh.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/lib/session-preview.ts`, `packages/relay-client/src/conversation.ts`

## 2026-12-28 — Keep console navigation in place behind dialogs

- **What:** Opening a dialog or modal menu on a scrolled content page keeps both sidebars anchored to the viewport.
- **Why:** The locked body became a scroll container and displaced sticky navigation by the page scroll offset.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/globals.css`

## 2026-12-28 — Fold live session steps into activity summaries

- **What:** Group consecutive steps behind a single live summary that replaces the initial progress hint.
- **Why:** Keep progress visible without repeating thinking labels or crowding out replies.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/session-work.tsx`

## 2026-12-28 — Soften the web session stop button

- **What:** Give the stop button a tinted background and a smaller rounded square.
- **Why:** Distinguish stop from send without shrinking the click target.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`

## 2026-12-27 — Explain the unified connector catalog

- **What:** Describe one branded catalog for service connections and team applications in English and Chinese help, replacing the separate experimental setup entry point.
- **Why:** Members should find and configure services from the same directory while administrators retain application configuration authority.
- **Breaking:** None.
- **Upgrade:** Rebuild the help content; account permissions and credentials keep their existing behavior.
- **Refs:** [Connector help](apps/web/content/docs/en/connectors.md).

## 2026-12-27 — Explain connector team and workspace boundaries

- **What:** Clarify DSH session team binding, personal-workspace exclusion and the assistant's member/team file boundary in English and Chinese connector help. Explain that shared upstream authority does not share private assistant files.
- **Why:** Members need to distinguish a second session in the same team from a different team or personal workspace during connector acceptance.
- **Breaking:** None.
- **Upgrade:** Rebuild the help content; no server configuration or credential change.
- **Refs:** [Connector help](apps/web/content/docs/en/connectors.md).

## 2026-12-27 — Explain explicit team shared keys for custom MCP

- **What:** Document administrator-created shared-key mode, team-wide rotation/clear, direct member use, shared upstream authority, unchanged personal authorization and final two-member acceptance in both connector guides.
- **Why:** A service-account key must be configured once without being distributed to member computers or confused with individual OAuth.
- **Breaking:** None; existing member-token and customer-app connections keep their authentication.
- **Upgrade:** Publish matching English/Chinese help with the corresponding shared-key interface and service. Real credentials and provider/client validation remain separate.
- **Refs:** `apps/web/content/docs/en/connectors.md`, `apps/web/content/docs/zh-CN/connectors.md`.

## 2026-12-27 — Explain team application setup and separate member consent

- **What:** Both connector guides distinguish administrator-owned Feishu/DingTalk/WPS app configuration from each member's private authorization. Explain team-wide application replacement, member-only disconnect, private legacy apps and unchanged personal keys/application-authority connections. Disclose WPS confidential user OAuth, broad read/write scope, the required signature setting and its preserved legacy raw-token option.
- **Why:** Members should authorize their own account without creating enterprise apps or receiving app secrets, and administrators need to understand rotation's effect on every member.
- **Breaking:** New native customer apps are configured by team administrators; legacy personal app connections remain private and usable.
- **Upgrade:** Rebuild the published help with the corresponding team-app UI and service. No account configuration or secret is included.
- **Refs:** `apps/web/content/docs/en/connectors.md`, `apps/web/content/docs/zh-CN/connectors.md`.

## 2026-12-27 — Explain experimental connector setup and final acceptance

- **What:** Both connector guide languages explain experimental personal setups, customer user applications, bounded application authority, read-only API adapters, GitHub OAuth with PAT fallback and final account/client acceptance.
- **Why:** Members need to review hosted credential custody, identity and resource permissions before configuring a connection, without mistaking a preset or saved credential for live verification.
- **Breaking:** None.
- **Upgrade:** Rebuild the published help pages with the experimental setup UI. No real credentials are included.
- **Refs:** `apps/web/content/docs/en/connectors.md`, `apps/web/content/docs/zh-CN/connectors.md`.

## 2026-12-27 — Let editions check a member's verified email in process

- **What:** Editions can look up a verified address by account ID without changing API responses.
- **Why:** A previously verified address no longer counts after the member changes it.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `server/app/users.go`

## 2026-12-27 — Explain connector discovery and access checks

- **What:** Both connector guide languages describe task search, category filters, connection previews, personal authorization and a first read-only request.
- **Why:** Members should review access before connecting and distinguish a saved credential from a verified call.
- **Breaking:** None.
- **Upgrade:** Rebuild the published help pages with the connector discovery UI.
- **Refs:** `apps/web/content/docs/en/connectors.md`, `apps/web/content/docs/zh-CN/connectors.md`.

## 2026-12-27 — Restore running controls for long DSH turns

- **What:** Recheck the session list on open or reconnect when a partial history cannot establish whether the agent is running.
- **Why:** Long tool runs could hide Stop and disable Steer now despite a running sidebar indicator.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `packages/relay-client/src/dsh-sessions.ts`.

## 2026-12-26 — Complete the Linux DSH installation guide

- **What:** Both installation guide languages specify Node compatibility, explicit npm release tags, user-local installation, foreground startup, SSH browser access and the separate CLI authorization command.
- **Why:** A Linux server setup should work without a desktop or a terminal multiplexer, with a clear way to verify plugin loading and finish sign-in.
- **Breaking:** None.
- **Upgrade:** Rebuild and deploy the web pages.
- **Refs:** `apps/web/content/docs/en/install.md`, `apps/web/content/docs/zh-CN/install.md`.

## 2026-12-26 — Center the scrollable web turn rail

- **What:** Show only turn marks, with the turn number first in each preview. Long lists scroll within the middle of the conversation and fade at edges with more turns to browse.
- **Why:** Keep navigation compact without a separate jump button.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/content/docs/en/my-dsh.md`.

## 2026-12-26 — Defer turn indexing until after the live conversation opens

- **What:** The web client waits briefly before requesting the turn directory and cancels pending requests on navigation before dispatch.
- **Why:** Prioritize live messages and avoid indexing sessions visited only briefly.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/session-turns.ts`.

## 2026-12-26 — Preview and open indexed DSH turns on the web

- **What:** Open the turn list on narrow screens, enter a turn number or preview a distant prompt and jump to its surrounding messages.
- **Why:** An indexed jump avoids repeated page probes and leaves live history intact.
- **Breaking:** None. Older plugins retain page-based navigation. Phone paging and follow requests are unchanged.
- **Upgrade:** Use a Teamwork plugin supporting the directory and window reads for indexed previews.
- **Refs:** `apps/web/content/docs/en/my-dsh.md`.

## 2026-12-26 — Seek earlier DSH turns on the web

- **What:** The web rail offers numbered turns beyond the opening window and reads historical excerpts separately from the live conversation.
- **Why:** Long sessions should not require replaying every intervening message, and folded steps need a visible destination.
- **Breaking:** None. The app's history cursor and the plugin's page protocol are unchanged.
- **Upgrade:** Rebuild the web client.
- **Refs:** `apps/web/src/pages/team/session-turns.ts`, `packages/relay-client/src/dsh-sessions.ts`.

## 2026-12-26 — Isolate direct conversation previews

- **What:** Direct conversations can use the encrypted, short-lived preview store independently of computer inventories.
- **Why:** Keep recent display rows scoped to the account, team and session without storing raw events.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** [Session previews](apps/web/src/lib/session-preview.ts)

## 2026-12-26 — Stabilize cached conversation layout

- **What:** Cached DSH messages use the live conversation's scrollport, typography, bubbles and action spacing.
- **Why:** Avoid rewrapping messages and shifting the reading position as the session opens.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** [Session view](apps/web/src/pages/team/dsh-session.tsx)

## 2026-12-26 — Restore compact actions above the web composer

- **What:** Clearing a goal and removing a queued message use trash icons with localized tooltips again.
- **Why:** Match neighboring controls and leave more room for the goal and message text.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** [Goal dock](apps/web/src/pages/team/dsh-goal.tsx), [Queued messages](apps/web/src/pages/team/dsh-session.tsx)

## 2026-12-25 — Manage loop references together in the web console

- **What:** New loops and drafts show a single list of removable cards with one document and artifact picker.
- **Why:** Keep the originating version and passage intact without asking senders to classify references.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** [Loops](docs/tech/loops.md)

## 2026-12-24 — Simplify community QR cards

- **What:** Both home page cards open above their buttons and use the caption as the only link below the QR code.
- **Why:** Avoid repeated labels and keep the code clear of content below the button.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** 12d4d7b1, c37225a9.

## 2026-12-24 — Render cached replies as Markdown when reopening a session

- **What:** The web console formats cached replies before the live snapshot arrives, keeping links and images inactive during preview.
- **Why:** Completed replies briefly showed raw Markdown on reopening.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`

## 2026-12-24 — Format replies as they stream in the web console

- **What:** Replies preview unfinished inline formatting and hold a possible table header until its delimiter arrives.
- **Why:** Readers saw raw Markdown flash before the formatted reply.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console.
- **Refs:** `packages/relay-client/src/markdown.ts`
## 2026-12-24 — Share Teamwork request builders

- **What:** Classify the assistant in the operation inventory and share request builders for knowledge, artifacts, page records and loops.
- **Why:** Keep the same wire behavior across in-process clients.
- **Breaking:** None.
- **Upgrade:** Use the matching operation inventory and server package.
- **Refs:** `docs/tech/harness-access.md`.

## 2026-12-24 — Normalize Teamwork operation names

- **What:** Align names across seven clients, with distinct tools for artifact creation and updates, dictionary and record reads, and request and reply drafts.
- **Why:** A name should identify the same effect, including whether a write is reversible or still pending.
- **Breaking:** Old action names and implicit state operations are retired. Access, approval and review rules are unchanged.
- **Upgrade:** Update clients together, refresh MCP discovery, re-export CLI skills and migrate saved prompts using the operation inventory.
- **Refs:** `api/agent-operations.json`, `docs/tech/harness-access.md`.

## 2026-12-24 — Rename knowledge documents from MCP and the CLI

- **What:** Editors with write grants can use MCP `knowledge_rename` or CLI `knowledge rename` where agents may edit directly. Tool help explains how to set the icon in YAML front matter.
- **Why:** A Markdown heading alone leaves the old name in the tree.
- **Breaking:** MCP clients using the interim `knowledge_update_metadata` name must switch to `knowledge_rename`.
- **Upgrade:** Refresh the MCP tool list after updating the server.
- **Refs:** [ADR 0128](docs/adr/0128-document-titles-for-external-agents.md)

## 2026-12-23 — Compact artifact and loop headers

- **What:** Artifact and sample titles fit beside their actions, with icon buttons on narrow screens. Only older versions show a version label in the header. Loop titles leave room for the status, with deadlines beside the owner.
- **Why:** Long titles no longer push actions onto another row or run off the screen.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** Web artifact and loop detail pages

## 2026-12-23 — Single-line web document header

- **What:** Long titles now shorten to fit beside the actions. Version, update time and origin remain in the details and history instead of repeating in the header.
- **Why:** Keep actions on one line and leave more room for reading.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** Web knowledge document page

## 2026-12-23 — Knowledge search beyond the first page

- **What:** The web console, mobile app and plugin panel now surface matches beyond the first 30. Shared client checks cover all three interfaces as well as agent actions.
- **Why:** A document could appear to be missing when it was on a later page.
- **Breaking:** None.
- **Upgrade:** Update the affected clients. No database migration is required.
- **Refs:** `api/agent-operations.json`, `docs/tech/harness-access.md`.

## 2026-12-23 — Consistent agent actions and draft recipients

- **What:** MCP resolves draft recipients by team handle before saving. The four agent interfaces now agree on archived loops, default record ordering and folder name limits. Both guides compare available actions.
- **Why:** A draft addressed by handle could fail to save, and changing interfaces could change which results an agent could request.
- **Breaking:** None. Use a member handle, not an internal ID, for MCP draft recipients.
- **Upgrade:** Update the server and plugin together. No migration is needed.
- **Refs:** `api/agent-operations.json`, `server/e2e/parity.mjs`.

## 2026-12-23 — Group pricing features and add row icons

- **What:** The comparison follows the product menu's three groups, includes member roles and shows icons for features, operations and payment.
- **Why:** Make each capability easy to find across editions.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-23 — Report team capabilities and simplify Teamwork in sessions

- **What:** Team details and configuration show the edition, grant access and enabled features, including `assistant`. Knowledge search returns a total and a next cursor. MCP can browse shared pages separately and follow cursors. The session picker offers `/teamwork` for tasks, not a second command shell.
- **Why:** Agents can choose an available method and distinguish partial lists from complete results without inferring permissions from the server address.
- **Breaking:** Describe tasks after `/teamwork`; run standalone CLI commands in a terminal. Old commands are not forwarded as chat messages by the console.
- **Upgrade:** Update the plugin and CLI with the server, re-export the CLI skill and refresh MCP tools.
- **Refs:** `api/openapi.yaml`, `apps/web/content/docs/en/commands.md`

## 2026-12-23 — Group core features in the product menu

- **What:** Each product menu heading pairs “Core features” with its group on one line. Links cover roles, budgets and remote access to local DSH.
- **Why:** Help visitors find features by task on desktop and mobile.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-23 — Open MCP and CLI results in the web console

- **What:** Content reads and writes return web links, including individual search hits, pending proposals and the page behind a shared record.
- **Why:** Members can open the right result without looking up identifiers or guessing whether a change was approved.
- **Breaking:** None. Links do not change access.
- **Upgrade:** Update the server and CLI and re-export the Teamwork skill.
- **Refs:** [Harness access](docs/tech/harness-access.md).

## 2026-12-23 — Read and update shared page data from MCP and CLI

- **What:** On servers with shared page data, agents can inspect fields, query records and create or replace one record with write permission.
- **Why:** Refresh a report without publishing a new page version.
- **Breaking:** None. Existing grants still require the selected team, access level and page permissions.
- **Upgrade:** Update the server and CLI together. Export the Teamwork skill again and start a new session, or refresh the MCP tool list.
- **Refs:** ADR 0127.

## 2026-12-23 — Rename the landing page product menu

- **What:** The header now says “Product” in English and uses the Chinese term for “Product overview”.
- **Why:** Shorten the English label and clarify what the Chinese menu offers.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-23 — Keep command and team previews ready on reopen

- **What:** Slash menus share unfinished preview reads and retain command names and the confirmed team label within a composer. A refreshed list keeps the keyboard choice by command name. A quick send waits for team verification and leaves the draft intact if its destination changed.
- **Why:** Reopening a menu on a slow computer should not restart the same lookup or grant permission to execute from stale data.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** Session composer and command catalog

## 2026-12-23 — Show local reference matches while the computer searches

- **What:** The session picker offers visible recent sessions and scoped previews immediately, refreshes groups independently and retires superseded searches.
- **Why:** Slow computers should not hold up choosing an already visible reference or move a keyboard selection when files arrive.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** [Composer references](docs/tech/composer-references.md)

## 2026-12-23 — Use consistent Chinese labels for Loops

- **What:** Chinese page actions, knowledge guidance and help use the same wording as the Loops list.
- **Why:** Readers should recognize the same collaboration feature across entry points.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** Web console and knowledge UI

## 2026-12-23 — Name session actions in the reader's language

- **What:** Session steps now name goal changes, subagents, jobs, schedules, terminals and other built-in actions in English and Chinese. External tools retain their provider identity.
- **Why:** Tool identifiers made it hard to follow what an agent did.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** Shared step names and web session history

## 2026-12-23 — Describe the product in search and localized link previews

- **What:** The home page names DeepSeek Harness and AI collaboration in search, describes the software to crawlers and uses distinct social copy. Public pages use localized product cards and document-specific metadata.
- **Why:** Explain the product before a visitor opens a link without changing the landing page layout.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** Public page rendering and share card routes

## 2026-12-23 — Open a completed web turn in one click

- **What:** Completed turns show elapsed time when recorded. Opening one reveals all actions, with individual details still folded.
- **Why:** Avoid two consecutive summaries of the same steps.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** Web session view and relay conversation rows

## 2026-12-22 — Switch languages from the docs header

- **What:** The shared public header places the language menu beside the theme control.
- **Why:** Readers can switch language without scrolling to the footer.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/controls.tsx`

## 2026-12-22 — Simplify landing page navigation

- **What:** Removed the standalone Cloud hosting link from desktop and mobile navigation.
- **Why:** Plans and pricing already covers hosting.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-22 — Move web conversation navigation to the left

- **What:** Message markers sit on the left of the conversation and previews open to their right.
- **Why:** Keep quick navigation separate from the scrollbar and right sidebar.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/globals.css`

## 2026-12-22 — Recall prompts in the session composer

- **What:** Up and Down browse sent prompts from the current session and return to the unsent draft.
- **Why:** Members can revise a prior request without scrolling back and copying it.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `packages/relay-client/src/conversation.ts`

## 2026-12-22 — Keep step outcomes off session group headers

- **What:** Web and mobile show activity on the group header and keep failures, denials and stops on individual steps. Turn errors remain visible.
- **Why:** One unsuccessful attempt does not mean the whole task failed.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `packages/relay-client/src/conversation.ts`

## 2026-12-22 — Verify online knowledge reads alongside the pinned plugin

- **What:** The knowledge guide describes online access. End-to-end tests verify document versions and attachment bytes with both plugin generations, including read-only file checks for the older client.
- **Why:** The current plugin reads online rather than maintaining a local mirror.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `docs/tech/knowledge.md`, `server/e2e/plugin.mjs`

## 2026-12-22 — Compare versions within the document

- **What:** Version comparisons replace only the document content, keeping the header, sidebar and original version in place.
- **Why:** Readers can compare another version without reopening the history or losing their place.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/knowledge/document.tsx`

## 2026-12-22 — Document history in Details and clickable related loops

- **What:** The full-height document sidebar lists versions in Details. Related loop cards open the loop on both documents and artifacts; citations still open their source versions.
- **Why:** Keep version controls next to the document and give each request a larger click target.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/knowledge/history.tsx`, `apps/web/src/pages/team/knowledge/collaboration.tsx`

## 2026-12-22 — Page sidebars and private questions

- **What:** Documents and artifacts share a collapsed sidebar for details and related loops. Questions open a private draft directly. Document outlines stay with the text until the sidebar opens.
- **Why:** Review a citation or ask about a version without a second question form.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/page-handoff.ts`, `docs/tech/artifacts.md`

## 2026-12-22 — Group artifact actions in the header

- **What:** The top-right menu holds link copying, opening a new tab and permitted archive, restore and permanent delete actions.
- **Why:** These actions stay accessible with the details panel closed, just as in Knowledge.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/artifact-stage.tsx`

## 2026-12-22 — Keep DSH handoff in loop details

- **What:** Open a loop to work in DSH instead of choosing a computer from its table row.
- **Why:** The queue stays focused on reviewing requests and managing reminders.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/loops.tsx`

## 2026-12-22 — Restore the Loops member sidebar

- **What:** Member search is back beside the Loops table on wide screens and remains below it on narrow screens.
- **Why:** Members can start a loop without scrolling past the current queue.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/loops.tsx`

## 2026-12-22 — Consistent workspace tables

- **What:** Knowledge, Loops and Artifacts align titles, member avatars, details and times in tables. Narrow screens put the member and details below the title.
- **Why:** Members can scan updates across pages without hunting for the person or time.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/components/team/team-table.tsx`

## 2026-12-22 — Space cards on the Knowledge home

- **What:** Knowledge now shows space cards with document counts above recent updates, with search, mentions, proposals, reviews and archived documents in reach.
- **Why:** Members can open a space directly and tell which space a recently edited document belongs to.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/knowledge/spaces.tsx`

## 2026-12-22 — Name the feature MCP connectors

- **What:** Use MCP connectors consistently in feature names and page references.
- **Why:** Readers can distinguish MCP tools from other integrations.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/content/docs`

## 2026-12-22 — Compare core features across plans

- **What:** Product overview, Plans and pricing, and the documentation sidebar share the same core feature order, including Cloud DSH. Remote access to a local computer is covered under cross-platform access.
- **Why:** Teams can check what each edition offers before choosing where to run it.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-22 — Product access and feature guides

- **What:** Product overview groups the plugin, mobile downloads, Teamwork Cloud and web community edition beside core feature guides, including Cloud DSH, the team agent and connectors. Docs and Plans and pricing follow it in the header.
- **Why:** Visitors can choose how to use Teamwork or go straight to a feature guide.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`, `apps/web/content/docs/`

## 2026-12-22 — Direct downloads in Products

- **What:** Products shows the plugin sidebar glyph and describes the mobile app with iOS and Android links beside its name. The plugin repository and both app stores open in new tabs. The phone section links to the same stores.
- **Why:** Visitors can install the app without going through another page.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-22 — Products menu on the home page

- **What:** Desktop and mobile navigation now link to the DSH plugin, mobile app, open-source community and self-hosting guide.
- **Why:** Visitors can find installation and pairing instructions directly from the header.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`

## 2026-12-22 — Check plugin compatibility and isolate database tests

- **What:** CI checks the plugin at 136c696a, current main and any matching branch. Database tests copy an empty migrated SQLite file and the HTTP suite clones a Postgres template. Migration tests still start from scratch.
- **Why:** Keep the integration target reproducible across merges and avoid replaying every migration for each request test.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `.github/workflows/ci.yaml`, `server/internal/testdb`.

## 2026-12-22 — Ask privately or discuss a knowledge document in a loop

- **What:** Ask about a space, document or saved passage. Start a loop with a versioned citation, return to that version and keep document review separate. Space descriptions explain scope. An agent can request review of an existing document even where direct editing is allowed.
- **Why:** A private question should not notify readers. A request for a decision belongs with its recipients and conclusion.
- **Breaking:** Document comments, their routes and stored history are removed without conversion. Editing content no longer grants management of space settings or access; owners and team admins manage them.
- **Upgrade:** Back up first. Apply `knowledge_space_description_retire_comments` at server startup and update clients and the shared editor together. No notification or loop is generated for old rows.
- **Refs:** ADR 0125, `docs/tech/knowledge.md`, `docs/tech/loops.md`.

## 2026-12-22 — Ask your DSH or start a loop about an artifact

- **What:** Open a personal DSH draft or a loop from the displayed page version. Loops and drafts can cite a version and passage. The list accepts an artifact subject filter.
- **Why:** A private question should not notify teammates. A request for review needs a stable reference without changing who can read the page.
- **Breaking:** None. Existing links without a version still open the page.
- **Upgrade:** Apply the `loop_page_location` migration on server startup, then use the matching web build.
- **Refs:** ADR 0121, `docs/tech/loops.md`, `docs/tech/artifacts.md`.

## 2026-12-22 — Simplify workspace navigation

- **What:** The account opens a second column with Profile and My usage. Computers share a list, Knowledge folds, and an available assistant follows Knowledge with Alt+T to switch back and forth.
- **Why:** Keep everyday work visible without mixing it with account settings.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/components/team/console-shell.tsx`

## 2026-12-21 — Help members give the hosted assistant project context

- **What:** Both help languages explain how to supply a project brief, review grouped lookups and ask for public research separately.
- **Why:** A default template or a public project with the same name is not evidence of the team's work.
- **Breaking:** None. No change to self-hosted services.
- **Upgrade:** Rebuild the web app to publish the updated help.
- **Refs:** `apps/web/content/docs/{en,zh-CN}/my-dsh.md`.

## 2026-12-21 — Explain how the hosted assistant uses files and the web

- **What:** Both help languages explain offline file analysis without a skill, web search and one-command approval for online scripts.
- **Why:** Members need to know what can leave a conversation and how to work offline instead.
- **Breaking:** None. No change to self-hosted services.
- **Upgrade:** Rebuild the web app to publish the updated help.
- **Refs:** `apps/web/content/docs/{en,zh-CN}/my-dsh.md`.

## 2026-12-21 — Keep a proposed new knowledge document pending review

- **What:** Requests to propose a new knowledge document can set `reviewOnly: true` to require an editor's decision even when the author can save directly.
- **Why:** Confirming a proposal must not publish a document if the space starts allowing direct writes before the request arrives.
- **Breaking:** None. Omitting the field keeps the existing behavior. Changes to existing documents are unaffected.
- **Upgrade:** Update the server before relying on review-only creation.
- **Refs:** `api/openapi.yaml`.

## 2026-12-21 — Explain team assistant creation and recovery in both languages

- **What:** English and Chinese help now explains how to review a new page or knowledge document on the hosted service and what to check when a turn stops.
- **Why:** A new page starts private, but a knowledge document is visible to its space. Checking the destination can prevent duplicate work after an uncertain save.
- **Breaking:** None. This is a documentation change only.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/content/docs/` (`artifacts`, `knowledge`, `my-dsh`).

## 2026-12-21 — Search personal loops by title

- **What:** The loop list accepts a title filter, a result offset and a personal `involved` view across states.
- **Why:** Members can find a request beyond the first hundred without searching another member's work.
- **Breaking:** None. Existing lists and tab counts are unchanged.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/loops.md`, ADR 0106.

## 2026-12-21 — Reuse the web reference picker without a computer

- **What:** A conversation can supply its own `@` search, labels and links in the web composer. Computer sessions keep their existing file, folder, session and team references.
- **Why:** Picking a resource in a conversation that runs without a computer should not open a DSH session or require a plugin.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console. No plugin update required.
- **Refs:** `docs/tech/composer-references.md`.

## 2026-12-21 — MCP works on the twin host, and no page answers as OAuth metadata

- **What:** `/mcp` and its protected-resource document are served on APP_URL's www/apex twin instead of redirected, and there name the twin's `/mcp` as the resource (either name is accepted as `resource` at `/oauth/authorize` and `/oauth/token`); an unknown `/.well-known/` path is a 404 rather than the console.
- **Why:** ChatGPT, given `https://dshteamwork.com/mcp`, followed the 308 to www without its Bearer token, so every call after consent was a 401 and the connector reported "We couldn't confirm the connection"; served there, it still refused a document naming www's `/mcp` rather than the address it was given (RFC 9728 §3.3). It also probes `/.well-known/openid-configuration`, which answered 200 with the console's HTML.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/web/canonical.go`, `server/internal/web/web.go`.

## 2026-12-21 — ChatGPT can connect to Teamwork's MCP server

- **What:** A client ID metadata document is admitted when `none` is among its `token_endpoint_auth_methods_supported`, even if it prefers another method, and may weigh 16 KB; `/oauth/token` reads the client from a `client_assertion`'s `sub` when no `client_id` is sent. A tool with no required argument (`list_teams`) no longer sends `"required": null` in its input schema, which ChatGPT refused with the whole tool list.
- **Why:** ChatGPT's connector names itself by `https://chatgpt.com/oauth/client.json`, which prefers `private_key_jwt`, so the consent page answered "invalid_client".
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/httpapi/oauth_routes.go`, `docs/tech/harness-access.md`, ADR 0108.

## 2026-12-21 — The consent page shows who is connecting to Teamwork

- **What:** `/oauth/authorize` and `teamwork login`'s `/plugin` page are one full consent page: the client's mark (a known provider's, a terminal for the CLI, else its initials) joined to Teamwork's, a centred title, "Authorize <client>" as the button, and the account and return address in the card's footer.
- **Why:** The person should see at a glance which app is asking for what.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console.
- **Refs:** [ADR 0108](docs/adr/0108-mcp-over-oauth.md)

## 2026-12-20 — Teamwork is a remote MCP server; agents' sign-ins have a scope

- **What:** Each instance serves `/mcp` (Streamable HTTP, stateless) and is its own OAuth 2.1 server for MCP clients such as Claude's and ChatGPT's connectors: metadata at `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server`, client ID metadata documents and dynamic registration (`/oauth/register`), the consent page at `/oauth/authorize`, and `/oauth/token` with rotating refresh tokens. Its tools are the Teamwork CLI's routes, run with the client's own token. A CLI or MCP sign-in is read only or read and write, for every team or the teams its person checks; `POST /api/auth/plugin/code` takes `access` and `teams` for the CLI, `GET /api/grants` answers `access` and `teams` and the `mcp` client, and the CLI's token also opens `GET /api/teams`. `/plugin` starts from the `access=read` and `teams=` a `teamwork login --read-only --team …` link carries. `teamwork login` asks on the same consent card as an MCP client. The devices page shows an agent's scope.
- **Why:** Chat clients have no shell for the CLI, and a person should be able to hand an agent less than everything.
- **Breaking:** None. Existing grants read as read and write, for every team.
- **Upgrade:** Apply the `oauth_grants` migration: `plugin_grants` gains `access`, `team_scope`, `oauth_client` and `refresh_hash`, and the tables `grant_teams` and `oauth_clients` are new. `APP_URL` must be the address MCP clients reach, as it already is for sign-in. Rebuild the web console.
- **Refs:** [ADR 0108](docs/adr/0108-mcp-over-oauth.md), [Harness access](docs/tech/harness-access.md), [Other coding agents](apps/web/content/docs/en/coding-agents.md)

## 2026-12-19 — Select page extensions per team and viewer

- **What:** Editions can decide runtime eligibility before conditional requests, select tabs per page, distinguish interactive attention readers, check an app grant without extending it and send idempotent requests.
- **Why:** Ordinary pages must work without optional controls or cached scripts after an access change.
- **Breaking:** Editions supply eligibility when registering a runtime, use `useRail` and accept the interactive argument in attention readers.
- **Upgrade:** Rebuild the server and console together. No database change.
- **Refs:** `docs/tech/artifacts.md`, ADR 0111.

## 2026-12-19 — Reference context in a session with @

- **What:** The web composer offers workspace paths, other sessions, knowledge documents and artifacts. References travel in the message, not as uploads.
- **Why:** Members can point the agent at existing work without copying paths or pasting other conversations.
- **Breaking:** None. A reference does not extend access to other teams or folders.
- **Upgrade:** Update the computer plugin and DSH for native discovery, and rebuild the clients.
- **Refs:** [Composer references](docs/tech/composer-references.md), `packages/relay-client`.

## 2026-12-18 — Say why a file outside the session's folder is not shown

- **What:** Opening a file outside a session's working directory in the web console's sidebar now says the file is outside that directory and should be opened in DSH on that computer, instead of saying it was deleted or that the machine or session cannot be reached. The plugin answers such a path with the new relay error `outside_workspace` (whether or not the file exists); `not_found` now means only a missing file inside the directory. The boundary itself is unchanged.
- **Why:** The old wording sent members looking for a deleted file or a lost connection when the file was simply outside what the console may read.
- **Breaking:** None. An older plugin still answers `not_found`, and the console words it as before.
- **Upgrade:** Rebuild the web console; update the plugin for the clearer message.
- **Refs:** [Relay protocol](docs/tech/relay.md), `apps/web/src/pages/team/session-files.tsx`, `packages/relay-client`, the plugin's `src/phone-files.ts`.

## 2026-12-18 — Remove team presets and the team assistant

- **What:** A team no longer publishes presets, and new teams get no assistant. A session works for the team whose workspace it starts in, or the one it is bound to once at `/teamwork`'s team question, and runs on the member's own DSH preset; the web console's new session offers DSH's presets, its default first, and binds the session to the console's team. `GET /api/configs` and the catalogue carry models, plugins and skills only; `GET /teams/{teamId}/starter`, the preset editor, the console's Presets page and the `builtin` mark are gone, and so is a session preset's `tools` and `missing_tools` in the relay's session configuration.
- **Why:** Choosing a team workspace and a team preset for every session was one choice asked twice (ADR 0112); the session's team now brings the team's skills and knowledge on whatever preset the member already uses (ADR 0113).
- **Breaking:** Every team's presets, their installs, revisions and pending submissions are deleted. A plugin from before this change keeps cached presets and shows none new; the plugin and the phone app update together with the server.
- **Upgrade:** Apply the migration `remove_presets` (deletes preset rows, drops `team_configs.builtin` and `config_revisions.builtin`). Update the DSH plugin and the phone app.
- **Refs:** `docs/adr/0112-a-sessions-team-is-its-workspace.md`, `docs/adr/0113-a-session-is-bound-to-a-team-once.md`, `docs/tech/session-team.md`, `docs/tech/shared-resources.md`.

## 2026-12-18 — An edition may extend artifacts

- **What:** `Host.SetArtifactRuntime` makes `/a/` put one `<script src="/_rt/{digest}.js">` after an HTML artifact entry's doctype, and serves that script beside `/a/`. `Host.Artifact` reads an artifact as a member may and `Host.ArtifactFile` one file of one of its versions, `Host.SubscribeArtifacts` hears each change in its transaction, `Host.RegisterArtifactWriteGuard` may refuse a write the open rules admit, `Identity.Client` names the client of a request, `Host.CLIRoute` opens one edition route to the CLI's token, and `mountWeb({ artifacts })` lets an edition wrap the artifact frame and add rail tabs and a header item; an edition's attention count under `artifacts` is an action on the artifacts section. With none registered, as in the community edition, every file is served as stored, `/_rt/` is a 404 and every write is as before.
- **Why:** The hosted edition's live artifacts reach their host through a script that must run before anything the page wrote, and keep comments and roles beside artifacts they do not own.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** ADRs 0110 and 0111, `docs/tech/artifacts.md`

## 2026-12-18 — Fill short conversation openings before showing the live history

- **What:** The console and phone request twenty recent messages and two turns, then fill unused space with up to two earlier pages within 800 ms.
- **Why:** Folded steps could leave most of the screen empty. Showing the opening together avoids repeated jumps.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `docs/tech/relay.md`

## 2026-12-18 — Offer Full access for repeated approval requests

- **What:** When the computer offers it, a member can explicitly switch the current session to Full access while approving a repeated request.
- **Why:** Avoid repeated interruptions without changing the default permission or other sessions.
- **Breaking:** None
- **Upgrade:** Use a Teamwork plugin that offers session permission changes during approval.
- **Refs:** `packages/relay-client`, `apps/web/src/pages/team/dsh-session.tsx`

## 2026-12-18 — Share the Home row with an available assistant

- **What:** An edition can put an icon-only assistant shortcut beside Home and link to it from Ask the team assistant.
- **Why:** Both entries follow the same team availability check. Without that page the preset still opens in My DSH.
- **Breaking:** The unused generic placement option `after` is replaced by `homeAssistant`.
- **Upgrade:** Update the edition page registration when rebuilding the console.
- **Refs:** ADR 0043

## 2026-12-17 — Opening a document clears just its mention

- **What:** Aligned sidebar dots point to spaces and documents with updates. Reading a document acknowledges its current mention across devices. The Mentions summary still clears its whole snapshot.
- **Why:** Readers can follow a dot without losing track of mentions in other documents or of direct agent edits.
- **Breaking:** None
- **Upgrade:** Automatic migrations add `knowledge_mentions.seen`. Deploy the server before clients that send a document ID.
- **Refs:** `docs/tech/architecture.md`, `docs/tech/knowledge.md`, `docs/design.md`

## 2026-12-17 — Only actions raise global badges

- **What:** Amber identifies requests, approvals and edition actions. Direct shares, mentions and direct edits have separate synchronized marks. Narrowing team access and editing a pre-join mention do not notify readers. Owners can compare every new agent edit from a direct-edit space.
- **Why:** Viewing updates cannot settle work, and drafts, budget warnings and later edits should not repeat notifications.
- **Breaking:** The attention response now has `actions`, `fresh` and `extensions`; seen areas are `artifactShares`, `knowledgeMentions` and `knowledgeEdits`.
- **Upgrade:** Upgrade the server, plugin and clients together. Automatic migrations carry over seen marks and initialize mention relations.
- **Refs:** ADR 0109, `docs/tech/architecture.md`, `docs/design.md`

## 2026-12-15 — An edition reads a team's recommended skills

- **What:** `edition.Host.TeamSkills` lists a team's recommended skills, each at the version an admin recommends, for one of its members; `GET /api/teams/{teamId}/skill-archives/{id}/download` accepts a computer token for its own team.
- **Why:** An agent that is no computer's, such as a closed edition's team assistant, offers the team's skills and reads their archives as its member.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `server/internal/team/skills.go` (`RecommendedSkills`), `server/edition/edition.go`, ADR 0038

## 2026-12-15 — A computer token reads its team's members and its member's budget

- **What:** `GET /api/teams/{teamId}` and `GET /api/teams/{teamId}/summary` accept a computer token for its own team: the members without emails, and the member's own summary (never `scope=team`).
- **Why:** A cloud computer's agent drafts a loop to members by handle, which needs the team's members, and an edition's agent answers what its member has left to spend.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `server/internal/httpapi/identity.go` (`requirePluginTeam`), ADR 0038

## 2026-12-15 — Count an edition's Team resources on the team overview

- **What:** `TeamPage.count` lets an edition's page in Team resources say how many it holds; the team overview's resources card shows it beside the models, presets, plugins and skills, opening the page. The community edition has no such page, so its card is unchanged.
- **Why:** The closed edition's team connectors are a team resource, and the overview counted every other one.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/lib/edition.ts`, `apps/web/src/pages/team/overview.tsx`

## 2026-12-15 — Name an edition's page in the phone's Team management bar

- **What:** At phone width, the bar above Team management names the page an edition added there (such as the closed edition's Connectors or Balance) by its own label, instead of *Team overview*.
- **Why:** Every page an edition put in a management group read as the overview.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/components/team/console-shell.tsx`

## 2026-12-14 — Remove team MCP servers

- **What:** The `mcp` kind of a team configuration is gone: the server refuses `kind: mcp`, `GET /api/configs` and every catalogue read carry no MCP server, `McpData` leaves the API, and Team management loses its MCP servers page, form and history filter. Migration `20261214155312_no_mcp_kind` deletes every `mcp` configuration with its revisions, installs and submissions, and MySQL's two `kind` enums lose the value. The server no longer asks an MCP server for its icon, the CLI may publish skills alone, the relay client's catalogue item has no `mcp` state, and the `/docs` pages say MCP servers are added in each member's own DSH.
- **Why:** A template shared an address but left every member to make and paste a key on every computer, and could not hold servers that sign in with OAuth. Running servers for a team with each member's grant is the closed edition's connectors (ADR 0108).
- **Breaking:** Published MCP templates are deleted on upgrade, with no export (they held no secret). An older plugin or CLI finds no MCP server to install, and `teamwork mcp publish` is refused `cli_forbidden`.
- **Upgrade:** The migration runs at start. Ship the plugin release that drops its templates with this one.
- **Refs:** `docs/adr/0108-team-mcp-templates-are-removed.md`, `docs/tech/team-catalogue.md`

## 2026-12-14 — Editions hear a member leave, open computer tokens and check addresses

- **What:** `edition.Host` gains `AgentBearer`, which opens a plugin's token or a computer token and names a computer token's one team in the new `Identity.Team`; `Bearer` is unchanged. `SubscribeTeams` handlers hear `MemberLeft` when a member leaves, an admin removes one, or the trial team is left on joining another, inside that transaction. `CheckAddress` and `OutboundClient` hold an address a person gave to the providers' rule (ADR 0006), and `editiontest.Options.AllowPrivateProviders` sets `ALLOW_PRIVATE_PROVIDERS` for a test.
- **Why:** A closed edition's routes for an agent's DSH (team connectors) must accept a cloud computer's token, must delete what a member kept in a team when they leave it, and must reach only the addresses a team's providers may.
- **Breaking:** None. A handler that does not know `MemberLeft` ignores it.
- **Upgrade:** Nothing
- **Refs:** `server/edition/edition.go`, `server/internal/httpapi/identity.go`, `server/internal/team/members.go`

## 2026-12-13 — Show preset names without repeating the team on the web

- **What:** The new-session picker shows each preset name and any reason it is unavailable.
- **Why:** The list is already scoped to the current team.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`

## 2026-12-12 — Answer open-ended session questions on the web

- **What:** Session questions accept selections, written replies, explicit skips and later replies to timed questions. Decision cards show the supplied details and subject before offering the original actions. New questions and approvals stay in view when following the conversation; readers of earlier messages can jump to them instead.
- **Why:** A waiting session should not require switching to the desktop to answer.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console.
- **Refs:** The web session page and relay client.

## 2026-12-11 — My DSH shows computers enabled for the current team

- **What:** Turning off a team on a computer hides the computer and its bookmarked session pages in that team’s web console. Turning it on restores the pages without a reload. The phone app and other enabled teams’ consoles are unaffected.
- **Why:** A team’s computer list should reflect the teams enabled on each computer without changing a member’s remote access or pairings.
- **Breaking:** None. Older plugins omit `teams` and their computers remain visible in all of the member’s team consoles.
- **Upgrade:** Apply the database migration adding the nullable `relay_hosts.teams` column. The relay accepts `teams` on plugin hello and live `teams` frames, and returns `RelayHost.teams` in the existing per-person `GET /relay/hosts` response. Update the plugin to report local team choices.
- **Refs:** [Relay protocol](docs/tech/relay.md), [My DSH](apps/web/content/docs/en/my-dsh.md), [plugin PR #173](https://github.com/dsh-teamwork/dsh-teamwork/pull/173).

## 2026-12-11 — Remote sessions distinguish workspace restrictions from credential checks

- **What:** Remote clients explain where to allow a workspace and keep reads refreshable after verification or a settings change, and distinguish a cancelled request from an expired action. A write that may already have reached the computer asks the member to check its outcome before resending. The My DSH guide explains remote session directories and the restriction on running automation tasks immediately.
- **Why:** A denied workspace is not a connection outage, and resending a prompt without checking the session can run it twice.
- **Breaking:** None.
- **Upgrade:** Nothing. The specific guidance appears when the computer reports the corresponding reason.
- **Refs:** [Plugin PR #173](https://github.com/dsh-teamwork/dsh-teamwork/pull/173), [My DSH](apps/web/content/docs/en/my-dsh.md).

## 2026-12-11 — Members can read a teammate's shared work history

- **What:** The member activity API returns dated loop actions, published document revisions and artifact changes. Both people must still belong to the team and be able to open the resource.
- **Why:** A teammate can find work to follow up on without exposing private drafts or inaccessible resource titles.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `api/openapi.yaml`, member activity.

## 2026-12-11 — An artifact may be a film's player

- **What:** An artifact version may hold 64 MiB, and one file 32 MiB (were 16 MiB and 5 MiB). An artifact's scripts may fetch its own folder, `<CONTENT_URL>/a/{token}/`, besides the CDNs: `connect-src` names it, and every response under `/a/` carries `Access-Control-Allow-Origin: *`, since the sandboxed page's origin is `null`. Any other path on the server, the API included, is still refused by `connect-src`.
- **Why:** A film's web player (OpenMotionStudio's) reads its clips with `fetch`, and its clips are larger than 5 MiB; a team could not watch a film as an artifact.
- **Breaking:** None.
- **Upgrade:** Nothing. The DSH plugin (0.30.9 and earlier) refuses a folder past the old limits before uploading it, until its next release; the Teamwork CLI does not check.
- **Refs:** `docs/tech/artifacts.md`.

## 2026-12-10 — Activity words sharing, settings and access changes

- **What:** The activity rail beside a shared page shows a sharing change in the reader's language, "Private → 1 member", instead of the server's own values, `private → members: 1`; the knowledge home words a space's settings and access changes the same way (the owner by name, "Reviewed first", "Chosen members · 1 reader, 2 editors") instead of `owner: <user id>`, `edits: review` or `members, 1 readers, 2 editors`. `ArtifactActivity.before` and `KnowledgeActivity.before` say what those values are.
- **Why:** A Chinese member read English internal values in the middle of a Chinese page.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console.
- **Refs:** `apps/web/src/pages/team/artifacts-deleted.tsx`, `apps/web/src/pages/team/knowledge/deleted.tsx`, `api/openapi.yaml`.

## 2026-12-10 — `/teamwork` in DSH is for team content; signing in is the panel's

- **What:** The DSH plugin's `/teamwork` gains `members`, `knowledge`, `artifact` and `loop`, with the Teamwork CLI's words and options, acting as an agent of the session (loops are drafted only), and loses `login`, `authorize`, `status`, `sync`, `logout` and `pin reset`, which the Teamwork panel and `teamwork dsh` do. The plugin authorization page now shows the code only where it is pasted, alone, for the panel or `teamwork dsh authorize`: a link with no return address shows it, and so does the app's in case it does not open, while a loopback return to DSH or the CLI shows none, since that page is left or fails onto the browser's error page; the panel then offers to sign in with a code instead, and the CLI's `teamwork login` asks for `--paste`. the console's connect card, the locked-PIN hint and the `/docs` pages say so.
- **Why:** The slash command is the content-collaboration entry; account and device steps already had the panel and a shell.
- **Breaking:** A member who typed `/teamwork login` and the rest gets an unknown-command error naming the panel; one on an older plugin pastes the code alone into its panel, which takes it, but its loopback sign-in's paste fallback now finds no code on the page: sign in with the browser on the same computer, or update the plugin.
- **Upgrade:** Rebuild the web console; update the plugin.
- **Refs:** `apps/web/src/pages/plugin.tsx`, `apps/web/content/docs/*/commands.md`, the plugin's `src/team-commands.ts`.
## 2026-12-10 — The Teamwork CLI proposes a new document

- **What:** The CLI's token opens `POST /api/teams/{teamId}/knowledge/proposals` in place of `POST …/knowledge/documents`, and the plugin repository's `teamwork knowledge add` sends a new-document proposal: made at once where the member's agent writes directly, held for an editor everywhere else.
- **Why:** `knowledge add` was refused (`403 knowledge_space_reviews`) in every space that reviews its agents' changes, and in every space the member only reads, although ADR 0092 lets any reader propose a new document.
- **Breaking:** A CLI older than the plugin's matching release can no longer add a document; it upgrades with `npm i -g @dsh-teamwork/cli`.
- **Upgrade:** Nothing.
- **Refs:** ADR 0092, ADR 0097, `docs/tech/harness-access.md`.

## 2026-12-10 — Self-hosting documents docker run, npx and the release binaries

- **What:** The `/docs` self-hosting page (en, zh-CN), both READMEs and the runbook offer `npx @dsh-teamwork/server` and the GitHub release's binaries, checked against `SHA256SUMS`, beside the image: port 3800, data in `~/.dsh-teamwork`, backup and upgrade without Docker. The `/docs` page opens with a choice of the three ways (the Docker image with `docker run`, recommended; from the GitHub repository with Docker Compose; and without Docker) and gives `docker run` of `ghcr.io/dsh-teamwork/server` its own section, on the volume Compose uses, with `ALLOW_PRIVATE_PROVIDERS` left off.
- **Why:** `v0.1.2` published both, and both start the server as released; `docker run` needs no file kept beside it.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/content/docs/en/self-hosting.md`, `docs/ops/self-hosting.md`.

## 2026-12-10 — npm releases publish on the tag, with no approval

- **What:** The release workflow publishes the npm packages with `npm publish` through Trusted Publishing, as the image and the GitHub release are published. Each package's trusted publisher must allow `npm publish`; npm creates one that allows staging only. `v0.1.1` was the one release that staged its packages for a maintainer's 2FA approval instead.
- **Why:** Approving six staged versions with 2FA on every release was more work than the release is worth; a tag on `main` is the gate.
- **Breaking:** None.
- **Upgrade:** Allow `npm publish` on the trusted publisher of each of the six packages on npmjs.com. Approve or reject `v0.1.1`'s staged versions.
- **Refs:** `.github/workflows/release.yaml`, `docs/tech/community-edition.md`.

## 2026-12-10 — Self-hosting pulls the prebuilt image

- **What:** `compose.yaml` names `ghcr.io/dsh-teamwork/server:latest`, so the file alone, downloaded into an empty folder, starts an instance from the released image, and `docker compose pull` upgrades it; in a checkout, `docker compose up -d --build` still builds from source. The release workflow pushes the image before the npm packages, and publishes those through npm's Trusted Publishing (OIDC, with provenance) instead of an `NPM_TOKEN` secret. The README, the `/docs` self-hosting page and the runbook lead with the image.
- **Why:** Installing needed Git and a source build of the console and server, minutes of work for every instance.
- **Breaking:** None. An instance built from a checkout keeps its volume and secrets whichever way it is started next.
- **Upgrade:** Before the first release, publish a placeholder for each of the six npm package names and make this repository's `release.yaml` its trusted publisher on npmjs.com (`.github/workflows/release.yaml` header). Then push a `v<version>` tag on `main`, and make the `server` package on ghcr.io public once.
- **Refs:** `compose.yaml`, `.github/workflows/release.yaml`, `docs/ops/self-hosting.md`.

## 2026-12-09 — Management reports paired hosts, team collaboration and resources

- **What:** Operations shows distinct paired personal DSH hosts and daily stock, plus current inventory and daily creations for three collaboration and four resource categories over 7–60 days.
- **Why:** Operators can distinguish device adoption from team publishing without viewing individual activity or content.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/manage`, `apps/manage`.

## 2026-12-09 — Knowledge's tree marks only what is new or the reader's to decide

- **What:** A document in the web console's Knowledge tree and on a space's home carries the amber dot for a pending proposal the reader may decide and did not write, and for a mention newer than their seen mark as the page opened, until they open it. Before, every document that ever mentioned them and every pending proposal, their own included, kept the dot for good.
- **Why:** A dot that looking cannot clear says nothing.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console.
- **Refs:** `docs/tech/architecture.md` ("Attention"), `apps/web/src/pages/team/knowledge/attention.ts`.

## 2026-12-09 — One attention read lights every amber dot, and seen syncs across devices

- **What:** `GET /api/attention` says, for every team of the caller, what waits on them until it is dealt with (loops, proposals to decide, budget windows near their limit, and for an admin applications to join and the overview's problems) and what is new since they looked (shared artifacts, mentions, agents' changes in their spaces), with when they last looked so a list can mark each new row. `POST /api/teams/{teamId}/seen` marks an area seen in a new `seen_marks` table. The web console draws a dot on Loops, Artifacts, Knowledge, My usage, Members, Overview, the management entry and the team switcher, read every 20 seconds and on focus. Opening Knowledge or Artifacts' shared tab marks them seen.
- **Why:** Each client kept its own rules and its own read state, so a dot cleared on the phone stayed in the browser, and applications to join had no dot.
- **Breaking:** None.
- **Upgrade:** The server applies `seen_marks` at start. Rebuild the web console.
- **Refs:** ADR 0107, `docs/tech/architecture.md` ("Attention"), `api/openapi.yaml`.

## 2026-12-09 — Signed-in devices can be filtered by client

- **What:** The account devices page shows counted tabs for all grants, DSH plugins, Teamwork CLIs and phone apps. Signing out everywhere still revokes every grant.
- **Why:** A member can find one type of device without scanning unrelated sign-ins.
- **Breaking:** None.
- **Upgrade:** Rebuild the web console.
- **Refs:** `apps/web/src/pages/account/devices.tsx`.

## 2026-12-09 — Claude Code, Codex and other agents get the Teamwork skill

- **What:** The CLI's `teamwork skill export <skills folder>` writes the Teamwork skill as `teamwork/SKILL.md` into any agent's skills folder, with no sign-in. A new `/docs/coding-agents` page, in both languages, gives a prompt to paste into an agent that installs the CLI and the skill, and explains authorizing and signing out the CLI.
- **Why:** `connect` only targets OpenCode, so agents such as Claude Code and Codex could run the CLI but had no skill telling them when to.
- **Breaking:** None.
- **Upgrade:** Nothing on the server; the command ships in the next `@dsh-teamwork/cli` release.
- **Refs:** `docs/tech/harness-access.md`, the plugin repository's `cli/src/skill.ts`.

## 2026-12-09 — The /docs site rewritten around tasks, with screenshots

- **What:** `/docs` is twelve pages in five groups: Overview and Install and sign in; Use your team in DSH, My DSH and the phone app, Knowledge, Loops, Artifacts; Models and budgets, Team resources, Members and settings; Commands and CLI; Self-hosting. Each page is numbered steps with screenshots and recorded GIFs, in both languages, under `apps/web/public/docs-media/`. `/docs/admins` is gone (its content is in the three admin pages); `/docs/members` is now Members and settings. `apps/web/scripts/docs-shots/make.mjs` draws the pictures from a real server and DSH.
- **Why:** The two long pages described every feature in prose and had fallen behind the screens; people look for a task, not a feature list.
- **Breaking:** Links to `/docs/admins` now 404; the console and the footer link the new pages.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/content/docs/`, `apps/web/scripts/docs-shots/README.md`.

## 2026-12-09 — A trial team is exclusive, except for operators; editions open loops

- **What:** A member of another team may no longer join an edition's trial team (`trial_formal_member`), and joining or creating another team still leaves it, except for an instance operator (a verified email on `ADMIN_EMAILS`), who keeps both. `edition.Host` gains `IsPlatformAdmin`, `CanJoinTrial` and `OpenLoop`, which opens an ordinary ask as a member outside their hourly limit; `TeamChange.TrialAccessRetained` marks an operator's change. `TeamSeed.PreservePublishedContent` makes a reset replace configurations, installs, submissions and skill archives only.
- **Why:** The hosted trial team keeps its content and asks each newcomer for feedback from a named operator, through the existing loops.
- **Breaking:** None for the community edition, which registers no trial team.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/architecture.md`, `docs/tech/loops.md`.

## 2026-12-09 — Workspace lists are a member's view, an admin's too

- **What:** The team-wide lists are gone: `GET …/artifacts?list=all` and `GET …/loops?box=all` answer `invalid_request`, artifacts' `counts.all` and loops' `all` count are dropped, and an admin's artifact archive and `box=archived` hold only what they own. The console, the plugin and the phone app show no **Whole team** tab. Admins still open, narrow, archive and delete any artifact or loop from its link.
- **Why:** Admins read **Whole team** as "shared with the team" and took a private page for published; Workspace is a member's own work.
- **Breaking:** A client or agent that listed `all` is refused; the console, the plugin and the app no longer ask for it.
- **Upgrade:** Rebuild the server; update the plugin and the app with it.
- **Refs:** ADR 0106, `docs/tech/artifacts.md`, `docs/tech/loops.md`, `api/openapi.yaml`.

## 2026-12-09 — Permanent deletion requires its revision

- **What:** `DELETE` on `…/artifacts/permanent/{id}`, `…/artifacts/deleted/{id}`, `…/knowledge/documents/{id}/permanent`, `…/knowledge/deleted/{id}` and `…/loops/{id}` now refuses a request without `revision` as `invalid_request`; an older one stays `resource_changed` (loops: `loop_state_changed`).
- **Why:** A deletion that cannot be undone is only taken against the state the person confirmed; an omitted revision used to skip that check.
- **Breaking:** A client that deleted for good without `revision` is refused; the console, the plugin and the app already send it.
- **Upgrade:** Rebuild the server.
- **Refs:** ADR 0102, `api/openapi.yaml`.

## 2026-12-09 — Archive and permanently delete team content

- **What:** Shared pages, knowledge documents and loops can be archived, restored and deleted for good, in the console, the plugin and the phone app. Archiving hides an item from lists, search and inboxes but its links still open, read-only; permanent deletion names the `revision` the person confirmed and queues stored objects in `object_cleanups`. `DELETE` on an item's own path now archives. Recently deleted and its 30-day collector are gone; open pages refresh every 20 seconds and on focus.
- **Why:** Putting something away and removing it are different needs; a timer that deletes on its own lost what people only meant to tidy.
- **Breaking:** Items in Recently deleted become archived and their links open again to their readers. Clients that called `DELETE` to remove an item for good now archive it; they call the permanent route instead.
- **Upgrade:** The server applies `content_archive` (`loops.archived_at`, `object_cleanups`) at start. Update the plugin and the app with the server.
- **Refs:** ADR 0102, `docs/tech/artifacts.md`, `docs/tech/knowledge.md`, `docs/tech/loops.md`.

## 2026-12-09 — Prefix Teamwork environment variables with DSH_TEAMWORK_

- **What:** The gateway key variable the console and the Teamwork CLI write into OpenCode's configuration is `DSH_TEAMWORK_<TEAM>_KEY` (was `TEAMWORK_<TEAM>_KEY`), and a team MCP server's credential in OpenCode is `DSH_TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>`. The CLI reads `DSH_TEAMWORK_HOME` and `DSH_TEAMWORK_SERVER`. DSH's own credential store keeps its `TEAMWORK_…` names, so values members already entered there stay.
- **Why:** One prefix for everything Teamwork reads from the environment, apart from other tools' variables.
- **Breaking:** Members who connected OpenCode run `teamwork connect` (and `teamwork mcp install` for each MCP server) again and rename the variables in their shell; `TEAMWORK_HOME` and `TEAMWORK_SERVER` are no longer read.
- **Upgrade:** Nothing on the server; update the plugin's CLI together with the console.
- **Refs:** dsh-teamwork/dsh-teamwork#148, `docs/tech/harness-access.md`.

## 2026-12-09 — Sort Team management's resource pages

- **What:** The four resource pages in Team management sort by recently updated (the default), most installed, name or recommended first, chosen beside the list's title, instead of one fixed order (waiting first, then recommended, then by installs). Each row puts its description on a line of its own above its facts.
- **Why:** Admins asked to order a long list the way they are looking for something.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/assets.tsx`, `apps/web/content/docs/*/admins.md`.

## 2026-12-09 — Keep workspace loops in the member view

- **What:** Web and plugin workspaces show only personal loop tabs, including for team admins. Old team-wide workspace URLs open the waiting list.
- **Why:** Keep the workspace focused on the member’s own work.
- **Breaking:** None; API permissions are unchanged.
- **Upgrade:** Rebuild the web app and plugin.
- **Refs:** `docs/tech/loops.md`, `apps/web/src/pages/team/loops.tsx`.

## 2026-12-09 — Confirm all loop sends in dialogs

- **What:** The web console and plugin use confirmation dialogs for opening a loop, sending a draft, handing over or declining, as well as replying, following up and closing. The dialog shows the contents and applicable recipients or access warnings.
- **Why:** Keep editing separate from the final action and make it clear when work will be sent.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app and plugin.
- **Refs:** `docs/tech/loops.md`, `apps/web/src/pages/team/loops.tsx`.

## 2026-12-08 — Remember the language at registration

- **What:** Accounts created by email code, Google or first-instance setup store the browser's chosen or matched language in the profile, so the console follows the account rather than each browser until the person picks another language. An unsupported language leaves the preference empty; accounts an admin creates start empty.
- **Why:** Account mail can use the language the member registered in, and the console matches it.
- **Breaking:** None.
- **Upgrade:** Rebuild the server.
- **Refs:** `server/internal/web/locale.go`, `server/internal/auth/accounts.go`.

## 2026-12-08 — Confirm replies, follow-ups and conclusions in a dialog

- **What:** The web console and plugin preview replies, follow-ups and conclusions in a confirmation dialog. Going back keeps the draft.
- **Why:** Make it clear when a message is still being edited and when it will be sent.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/loops.tsx`.

## 2026-12-08 — One icon for each of Teamwork's concepts

- **What:** Loops, knowledge, artifacts, presets, plugins, skills and MCP servers each have one glyph that the console, the phone app and the DSH plugin's panel draw wherever the concept appears. Loops show a person with a check and an AI spark instead of `Repeat`; presets, plugins and skills take DSH's own glyphs instead of `Layers`, `Puzzle` and `FileText`; MCP servers a plug instead of `Server`. The glyphs no library has are in `@dsh-teamwork/shared`'s `concept-icons`, which the plugin copies byte for byte and the end-to-end suite holds equal.
- **Why:** One concept was drawn three ways across the clients, and one glyph meant two things: a skill looked like a knowledge document, an MCP server like the server a client connects to, and the plugin's loops like its sync button.
- **Breaking:** None.
- **Upgrade:** Copy `packages/shared/src/concept-icons.ts` to the plugin's `ui/src/`; rebuild the web app and the plugin.
- **Refs:** `docs/design.md` ("Icons"), `packages/shared/src/concept-icons.ts`, `apps/web/src/components/concept-icon.tsx`, `server/e2e/avatars_test.go`.

## 2026-12-08 — Remove automatic AI reply summaries

- **What:** Loop detail no longer shows AI reply progress or offers to fill a conclusion from an AI digest. The server no longer generates digests after replies or declines. Original events, manual closure, and DSH handoffs remain.
- **Why:** Let owners conclude work directly from teammates' replies.
- **Breaking:** None; the retired `digest` response field is always null.
- **Upgrade:** Rebuild the server and clients.
- **Refs:** `docs/tech/loops.md`, `server/internal/loops/assist.go`.

## 2026-12-08 — The console asks before revoking a key and names a package already pinned

- **What:** Revoking a gateway key asks first. Pinning an npm package the team already has, as a member's shared or withdrawn item included, names those entries before it adds another card. A credential made from a pasted MCP header is labelled with the header's name instead of its reference, as the DSH panel does.
- **Why:** A revocation cannot be undone and stops every harness at once, and a second card of one package was easy to make without noticing.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/gateway-keys.tsx`, `apps/web/src/pages/team/plugins.tsx`.

## 2026-12-08 — Skills in more shapes, and refusals that name the field

- **What:** A skill's `name` and `description` may be folded (`>`) or literal (`|`) blocks or run on over indented lines, read alike by the server and the plugin. The console's **Publish a skill** takes the folder itself or a `.zip`, packed into the `.tgz` the server takes in the browser. A refused archive answers `invalid_skill_format`, `invalid_skill_name` or `invalid_skill_description` instead of one `invalid_skill`, and a file that is not a gzipped tar is no longer called unsafe.
- **Why:** Skills written for other harnesses commonly fold their description, and a refusal did not say which field to fix.
- **Breaking:** None.
- **Upgrade:** Rebuild the server and the web app.
- **Refs:** `docs/tech/team-catalogue.md`, `server/internal/team/skills.go`, `apps/web/src/lib/skill-archive.ts`.

## 2026-12-08 — Install hints say where installing happens

- **What:** The console no longer tells a member to install from a computer's settings in My DSH: publishing and the home page's recent updates say members install from their own DSH's Teamwork panel. The team assistant's row and details say it is on every member's DSH instead of offering a recommendation and counting nobody. The members guide describes the panel's new **Stay on vN**.
- **Why:** The settings page only reads what a computer has (ADR 0103), and the assistant is on every DSH without asking.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/tech/team-catalogue.md`, `apps/web/src/pages/team/assets.tsx`.

## 2026-12-08 — The Teamwork CLI writes the catalogue only as its member

- **What:** A CLI token's skill or MCP server is always the signed-in person's own, even when they are a team admin, and the CLI can no longer edit the team's own items. Before, an admin's CLI published into the team's name and was installed nowhere.
- **Why:** ADR 0099 gives the CLI a member's powers and no admin's; the code let an admin's role through.
- **Breaking:** An admin who edited a team-owned skill or MCP server from the CLI does it in Team management instead.
- **Upgrade:** Nothing.
- **Refs:** `docs/adr/0099-the-cli-publishes-and-installs-skills.md`, `server/internal/team/publications.go`.

## 2026-12-08 — Pinning a plugin and sharing an MCP server ask for less

- **What:** The console's **Add from npm** dialog takes one field, the package with its version (`@scope/name@1.0.0`); name, description and provided tools move under More options. A plugin saved with an empty description gets its `package.json` description, read from the same archive or npm tarball as its icon. The **Share an MCP server** dialog asks for an address, which also takes a pasted configuration, a name and optional headers; the server name is derived from the name or the address's host, and it and the credentials' wording move under More options.
- **Why:** Both dialogs asked for fields the package or the address already answers.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/plugins.tsx`, `apps/web/src/pages/team/library-upload.tsx`, `server/internal/team/icons.go`.

## 2026-12-08 — Team presets depend on no plugin, skill or MCP server

- **What:** A team preset is its prompt and the tools it asks for. `PresetData` loses `pluginDependencies`, `skills` and `mcpServers`, the `AssetRef` schema goes, and `GET /api/configs` no longer sends `pluginVersions`; a write naming any of them is `invalid_request`. The server drops the reference checks (`plugin_dependency_invalid`, `reference_invalid`), the block on deleting a pinned plugin (`plugin_in_use`), installing a preset's skills and servers with it, and dependencies in a preset's export. The console's preset editor offers only tools and the read-only sandbox, an item's details no longer list the presets that use it, and the version diff no longer reads plugin pins. The relay client's phone presets lose `dependencies` and the `missing_plugins` code.
- **Why:** Shared presets are prompts; plugins, skills and MCP servers are each installed on a computer by its member (ADR 0098), so references only added rules.
- **Breaking:** A phone app built before this requires `dependencies` in a computer's preset list, so it refuses the list of a plugin from this change on; the closed edition's app takes the change at its next merge. A plugin older than this reads presets without dependencies and works. A stored preset that still holds one of the fields is read without it.
- **Upgrade:** Nothing.
- **Refs:** `docs/adr/0105-team-presets-depend-on-nothing.md`, `docs/tech/team-catalogue.md`.

## 2026-12-08 — Connect loop events in a timeline

- **What:** The web loop detail connects the request and later events in a timeline, simplifies the reply editor, and explains what Work in DSH puts in the unsent draft.
- **Why:** Make progress easier to follow and remove repeated instructions while composing a reply.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `docs/tech/loops.md`, `apps/web/src/pages/team/loops.tsx`.

## 2026-12-08 — Prepare loop handoffs in DSH

- **What:** Work in DSH replaces the responder's separate AI advice button. It prepares an evidence-backed starting plan when available and opens an unsent DSH draft with the original request, its ID, and relevant context.
- **Why:** Give responders one place to start without requiring them to move suggestions by hand.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app and server.
- **Refs:** `docs/tech/loops.md`, `apps/web/src/pages/team/loops.tsx`.

## 2026-12-08 — Add customer usage to instance management

- **What:** User detail links memberships with DSH and mobile sign-in metadata and recent model activity. Team detail shows member DSH counts and 30-day Token, knowledge, request, and page metrics alongside membership.
- **Why:** Let operators assess adoption without reading member or team content.
- **Breaking:** None.
- **Upgrade:** Rebuild the server and management app together.
- **Refs:** `docs/tech/system-management.md`, `server/manage/customer_usage.go`.

## 2026-12-08 — Make loop requests and next actions clearer

- **What:** The web loop detail separates the original request, progress, and role-specific actions. Reply, handover, and decline are directly visible, and DSH handling is labeled explicitly. Opening a loop no longer generates a one-line AI brief; on-demand guidance and reply digests remain.
- **Why:** Make the original request and next step easy to find without an automatic paraphrase.
- **Breaking:** None; the retired `brief` response field is always null.
- **Upgrade:** Rebuild the web app and server.
- **Refs:** `docs/tech/loops.md`, `apps/web/src/pages/team/loops.tsx`.

## 2026-12-08 — Add workspace usage to the operations overview

- **What:** The UTC day picker includes two days ago. The overview shows document creation and updates, request activity, page publishing and current sharing totals.
- **Why:** Show how teams use collaboration features beyond model calls.
- **Breaking:** None.
- **Upgrade:** Rebuild the server and management app together.
- **Refs:** `docs/tech/system-management.md`, `server/manage/activity_insights.go`.

## 2026-12-08 — Make workspace home statuses easier to scan

- **What:** Start work uses labeled status badges with icons, and connected DSH hosts have online or offline indicators.
- **Why:** Make work and connection states distinguishable at a glance without relying on color alone.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/overview.tsx`, `apps/web/src/pages/team/connect-dsh.tsx`.

## 2026-12-08 — An item's icon is read from its source

- **What:** Publishing a plugin, skill or MCP server reads its icon and stores it as `data.icon`, a data URL of an SVG, PNG, JPEG, WebP or ICO image up to 64 KiB, written by the server alone. A plugin's comes from its package as DSH reads it (`package.json` `icon`, else the `./icon` export), from the uploaded archive or, for an npm pin, the registry's tarball of that version; a skill's from its folder (`SKILL.md` `icon`, `agents/openai.yaml` as Codex reads it, or an `icon.*` beside `SKILL.md`); an MCP server's from its `initialize` answer, asked with no credential, else its site's `/favicon.ico`, then its registrable domain's. The console and the DSH panel draw them.
- **Why:** A team's items all looked alike; DSH already shows each package's own icon.
- **Breaking:** None. `PluginData`, `SkillData` and `McpData` gain an optional `icon`; a value a caller sends is replaced.
- **Upgrade:** The server must reach `registry.npmjs.org` for npm pins' icons, and each MCP server and its site for theirs; without them items save without one. Update the DSH plugin to draw them.
- **Refs:** `docs/adr/0104-an-items-icon-is-read-from-its-source.md`, `server/internal/team/icons.go`.

## 2026-12-08 — Restore the saved view in DSH session previews

- **What:** Cached Web sessions use the same saved grouping and sort as live sessions, with the workspace registry kept in the encrypted preview cache.
- **Why:** Avoid showing a flat list briefly when reopening a computer with a grouped view.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/lib/session-preview.ts`.

## 2026-12-08 — One catalogue page per kind; members use it in DSH

- **What:** Team management gives DSH presets, DSH plugins, skills and MCP servers a page each (`presets`, `plugins`, `skills`, `mcp`), every member's items beside the team's own, to recommend or withdraw. The console's Workspace catalogue page is gone: members install, update and remove from DSH's Teamwork panel, which also gives each kind its own page, and share from the panel or the Teamwork CLI. A computer's settings in My DSH list what it has installed, by kind, and no longer install, remove or take an MCP server's credentials; the relay carries only `teamwork/catalogue`, so a paired browser or phone cannot change what a computer runs. The panel now shares a skill from DSH's skills folder and a pasted remote MCP server with its secrets taken out.
- **Why:** A member could only act on a computer, so the catalogue belongs where they work; an admin manages each kind without tabs.
- **Breaking:** Links to `/teams/{teamId}/presets` and `/teams/{teamId}/assets?tab=…` no longer resolve. A member can no longer write a preset in the console's editor or publish a skill archive or an MCP form there; they share from DSH or the CLI. `teamwork_share_preset` no longer returns a console link.
- **Upgrade:** Rebuild the web app; update the DSH plugin for the four panel pages and skill and MCP sharing.
- **Refs:** `docs/adr/0103-the-catalogue-is-used-in-dsh.md`, `docs/tech/team-catalogue.md`, `apps/web/src/pages/team/assets.tsx`.

## 2026-12-08 — Streamline operations metrics

- **What:** Operations metrics put range presets and refresh in the header, omit the range selector on the daily overview, and show chart scales and daily values. DSH activity and day-start inventory have separate scales.
- **Why:** Reduce header space and make changes in daily activity easier to see.
- **Breaking:** None.
- **Upgrade:** Rebuild the management app.
- **Refs:** `apps/manage/src/pages/metrics.tsx`, `apps/manage/src/components/metrics.tsx`.

## 2026-12-08 — Use browser scrolling on management pages

- **What:** Team management (including Team Usage) and instance management pages use the browser scrollbar instead of a separate content scrollbar.
- **Why:** Let pages scroll naturally while keeping their navigation in view.
- **Breaking:** None.
- **Upgrade:** Rebuild the web and management apps.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `apps/manage/src/app.tsx`.

## 2026-12-08 — Match the web workspace picker to mobile

- **What:** The new-session composer lists team workspaces first and other folders below without repeating team paths. A selected team workspace shows its team icon and name; directory paths stay in the menu.
- **Why:** Make the single active workspace easy to recognize on either device.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-12-08 — Bring the app's launch scene to web sign-in

- **What:** The desktop sign-in panel replaces the corner logo and static bands with a bobbing fluke above a leftward-drifting sea. The artwork stays still under reduced motion. The English headline is the product name; the Chinese headline adds the team workspace descriptor. When an edition credential is shown, the Google button sits closer to it.
- **Why:** Identify the workspace and carry the app's launch artwork through to web sign-in.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/sign-in.tsx`.

## 2026-12-08 — Use paired sessions from several browser tabs

- **What:** Same-account tabs share an authenticated relay connection and session updates, retain independent drafts and can act concurrently. The queue occupies its own strip above the input; a successful submission no longer opens a toast. The composer uses one primary button: Stop for an empty running draft, Send for text or attachments.
- **Why:** Opening another view should neither displace the first one nor cover the composer.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app and refresh existing tabs. SharedWorker is required for multi-tab paired sessions.
- **Refs:** `apps/web/src/lib/relay-worker.ts`, `docs/tech/relay.md`.

## 2026-12-08 — Assistant avatar and direct DSH links on home

- **What:** Find team assistant shows its preset avatar on web and in the plugin. Quick starts omit the footer hint, and the connected DSH card lists each computer with a direct link and online status.
- **Why:** Make the assistant recognizable and let members open the intended computer in one click.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app and Teamwork plugin.

## 2026-12-08 — Session list previews respect the saved view

- **What:** Cached session lists open without a cache notice and use the saved ordering and archive filter.
- **Why:** Reopening a computer should not briefly show a different list while it connects.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`

## 2026-12-08 — Assistant-led quick starts for an empty workbench

- **What:** Web and plugin Start work sections replace an empty table with team-progress, next-step and daily-planning shortcuts. Find team assistant replaces the all-loops action. Shortcuts prefill an unsent question, retain existing drafts and use the actual team assistant; missing assistants and unpaired browsers are explained. The web reads current-browser pairing information before choosing a computer.
- **Why:** Offer a concrete next step when there are no active requests, without automatically sending anything or choosing an unrelated preset.
- **Breaking:** None.
- **Upgrade:** Rebuild web and the Teamwork plugin.
- **Refs:** `apps/web/src/pages/team/overview.tsx`, `apps/web/src/pages/team/connect-dsh.tsx`, plugin `src/web/LoopWorkspace.tsx`.

## 2026-12-08 — Account sign-out and deletion placement

- **What:** Account navigation ends with Sign out. Delete account moves to the bottom of Sign-in and security, still opening the existing deletion checks and confirmation flow.
- **Why:** Keep the everyday exit easy to find and the destructive action with security settings.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/account/layout.tsx`, `apps/web/src/pages/account/security.tsx`.

## 2026-12-08 — Native pending input in remote sessions

- **What:** Remote sessions display DSH's durable pending inbox above the composer, synchronized from snapshots and live splices. Pending text can be edited and messages withdrawn through native `session/updateQueue`; consumed input is rejected without replacing a running instruction. The dock follows native DSH: a direct single row, a collapsed count for several, icon actions, inline editing and running-only steering of the same occurrence. Attachment messages cannot be edited as plain text, preventing file loss.
- **Why:** Continue giving instructions while DSH runs without losing visibility or control of queued work.
- **Breaking:** None.
- **Upgrade:** Rebuild web and update the computer's Teamwork plugin for the queue mutation allow-list.
- **Refs:** `packages/relay-client/src/dsh.ts`, `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-12-08 — Unified team list and application cancellation

- **What:** The teams page shows one card list with role badges and moves applications below it. Applicants can cancel their own pending requests through `DELETE /api/team-join-requests/{id}`; the conditional deletion cannot also win against approval. Original invitation links remain spent.
- **Why:** Keep all teams together and let applicants withdraw requests they no longer want reviewed.
- **Breaking:** None.
- **Upgrade:** Rebuild server and web; no migration. Applying after cancellation requires a fresh invitation.
- **Refs:** `server/internal/team/invites.go`, `api/openapi.yaml`, `apps/web/src/pages/teams.tsx`.

## 2026-12-08 — Personal loops lead the web workspace home

- **What:** Start work now combines My loops and Loops to finish in one table instead of preset cards: one row per request, merging overlapping categories and reply drafts. Up to ten rows prioritize waiting work, with row-level category labels, direct detail links, loading, empty and retry states; separate category counters are omitted.
- **Why:** Put the member's work and next steps at the start of the web workspace, as in the plugin, rather than configuration choices.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/overview.tsx`, `apps/web/src/pages/team/overview.test.tsx`.

## 2026-12-08 — PIN rings show verification in place

- **What:** The four PIN rings breathe in sequence while verification or saving is pending, replacing the separate spinner. The hint announces the operation, and reduced motion keeps the rings still.
- **Why:** Keep progress feedback at the input without shifting the prompt layout.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/components/ui/code-entry.tsx`, `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-12-08 — Home-page account avatar

- **What:** The signed-in home header shows the current person's avatar beside an outlined Enter console button, linking directly to account settings without an avatar hover-ring effect. Public HTML contains no personal data; the browser reads the current session to draw the avatar, with the console's face fallback.
- **Why:** Let signed-in visitors reach their account without entering a team first.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app and its prerendered public pages.
- **Refs:** `apps/web/src/public/home.tsx`, `apps/web/src/public/client.ts`.

## 2026-12-08 — Opaque loop recipient picker

- **What:** The new-loop recipient picker uses the existing card background and foreground colours in both themes.
- **Why:** Undefined popover colour tokens left the popup transparent, letting composer text show through.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/loops.tsx`, `apps/web/src/pages/team/loops.test.tsx`.

## 2026-12-08 — Model prices and a unified BYOK manager

- **What:** Team model rows display all four token prices in two compact lines (input/cache read, output/cache write), with the points-per-million-token unit in the table header and an inline price-edit icon. The separate provider/upstream-ID column is removed; the plugin-visible model ID appears below each model name with a copy button. The provider mark spans both lines beside left-aligned names and IDs, which stay unwrapped to keep rows at two lines. The BYOK window places new connections on the left and existing provider management on the right, stacking on narrow screens. With no connected providers, the right column is omitted and the window uses a compact single-column layout; provider cards no longer occupy the model page. Provider actions sit at each card's top right as labelled icon buttons, without a redundant saved-key badge.
- **Why:** Make prices visible without opening every rate dialog and keep provider management in one place.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/models.tsx`, `apps/web/src/pages/team/model-rate.tsx`.

## 2026-12-08 — Metered reference rates for BYOK plans

- **What:** BYOK subscription models import and refresh token rates from the same vendor's metered offering in the same region. Automatic imports retain plan capabilities and identify the metered pricing reference; missing references never fall back to a plan's zero costs.
- **Why:** A subscription's zero marginal supplier cost is not the team's reference token price.
- **Breaking:** Existing saved rates are unchanged; refresh them explicitly to apply the new reference.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/lib/model-metadata.ts`, `apps/web/content/docs/en/admins.md`.

## 2026-12-08 — Loops in the plugin navigation

- **What:** The Teamwork plugin has a dedicated Loops workspace, with the web console's counted tabs, due-first tiers, searchable people rail, solo introduction and invitations, full threads, draft editing and reviewed request/action composers. Home's all-loops entry stays in the panel.
- **Why:** Members can work through the same workflow in DSH without switching to the web console.
- **Breaking:** None.
- **Upgrade:** Rebuild and reload the Teamwork plugin; no migration or environment change.
- **Refs:** `docs/tech/loops.md`, plugin `src/web/LoopWorkspace.tsx`, `src/team-api.ts` and `ui/tests/loops.test.tsx`.

## 2026-12-08 — Bordered collaboration invitation panel

- **What:** The solo collaboration page's invitation panel has a subtle border using the shared theme colour.
- **Why:** Make the invitation section's edges easier to distinguish from the page background.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/loops.tsx`.

## 2026-12-08 — Modals preserve conditional viewport scrollbars

- **What:** Opening a modal or menu keeps the viewport scrollbar on overflowing content pages without forcing one onto short pages. Dialogs also dim the reserved root gutter so it does not appear as a white strip beside the overlay.
- **Why:** The modal scroll-lock override used unconditional scrolling, making a scrollbar appear when opening New space on a short page.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/globals.css`, `apps/web/src/__tests__/scroll-lock.test.ts`.

## 2026-12-08 — /docs gives a prompt that has an agent install the Teamwork CLI

- **What:** The members' page gains "Let your coding agent use the team" (en, zh-CN): what the Teamwork CLI does and a prompt to paste into OpenCode, Claude Code or Codex that checks what is installed, installs `@dsh-teamwork/cli`, signs in and connects. The gateway-key paragraph before it now says a key's calls spend the team's points and only an admin revokes it, as ADR 0101 has it.
- **Why:** `@dsh-teamwork/cli` is on npm, and an agent sets it up faster from one prompt than a member does from a page of commands.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/content/docs/{en,zh-CN}/members.md`, `docs/tech/harness-access.md`.

## 2026-12-08 — A DSH on a server is driven by `teamwork dsh`, in the Teamwork CLI

- **What:** The plugin's `dsh-teamwork` command (server, login, authorize, status, sync, logout, pin, web, device) is now `teamwork dsh …` in the Teamwork CLI (`@dsh-teamwork/cli`), with the same subcommands; the plugin's package installs no command. The plugin's release workflow stages the CLI beside it. `/docs` (Commands, Install) says so in both languages.
- **Why:** Three names said "teamwork" — `/teamwork` in DSH, `dsh-teamwork` and `teamwork` in a shell — and `teamwork login` signed in something other than the DSH beside it. One command whose two sign-ins are named by what they act for (`teamwork dsh login` for the DSH, `teamwork login` for another agent) is learnt once.
- **Breaking:** Anyone running `dsh-teamwork` on a server: install `npm install -g @dsh-teamwork/cli` and type `teamwork dsh` where they typed `dsh-teamwork`, once the plugin release that drops it is out.
- **Upgrade:** `@dsh-teamwork/cli` needs its npm trusted publisher before the plugin release that drops `dsh-teamwork`.
- **Refs:** `docs/tech/harness-access.md`; the plugin's `src/dsh-commands.ts` and `cli/src/main.ts`.

## 2026-12-08 — A new knowledge document can be proposed

- **What:** `POST /api/teams/{teamId}/knowledge/proposals` takes `spaceId`, `folders` (names from the space's root), `title`, `text` and `note` from any reader of the space and records a new document's proposal; accepting it makes the document as version 1 under the proposer's name. An editor's agent in a `direct` space has it made at once. Proposals gain `folderId`; a new document's has an empty `documentId` and `baseVersion` 0 until accepted. The console's proposal page shows it as a new document.
- **Why:** The DSH plugin's `teamwork_knowledge` `create` action called this route, which did not exist, so every new document an agent proposed failed with 404; and in a `review` space, or for a reader, an agent had no way to add a page at all.
- **Breaking:** None. A client reading proposals sees an empty `documentId` on a pending new document's.
- **Upgrade:** The binary applies the `knowledge_new_document_proposals` migration (three columns on `knowledge_proposals`).
- **Refs:** ADR 0092, `docs/tech/knowledge.md`, `server/internal/knowledge/proposals.go`, `server/e2e/plugin.mjs`.

## 2026-12-08 — Gateway keys are the team's, issued by admins and metered on their own; the gateway lists its models

- **What:** A new `GET /api/llm/teams/{teamId}/models` lists a team's model ids in OpenAI's shape (`{object: "list", data: [{id, object, created, owned_by}]}`), for a harness that asks `/models`; a gateway key opens it beside chat completions, as does anyone who may call the gateway, never the Teamwork CLI's sign-in. Gateway keys move from Workspace to Team management (after Budgets): only a team admin makes, lists and revokes them, at most 50 live keys per team, and members see none. A key's call is no member's: no membership is read, its usage row has an empty `user_id` and names the key in the new `usage_requests.gateway_key_id`, and it is held by the team's and the provider's budgets and by a new budget scope `key`, never a member's. `GatewayKey` has `createdBy` instead of `userId`; `GET …/gateway-keys` loses `?all=1`; `UsageStats` gains `keys` and `computers` no longer lists `key:<id>`; `UsageEntry` gains `gatewayKeyId`; budget and window scopes gain `key` (`gateway_key_not_found` for an unknown key). Team usage shows each key's line and names its calls by the key; Budgets sets a key's limit. Removing a member no longer revokes keys. The Teamwork CLI tells a member to ask an admin for a key. The CLI's authorize page lists everything its token opens, and the account and devices pages name the Teamwork CLI.
- **Why:** The harnesses a key is for (CI, a shared OpenCode setup) are the team's; a member's key charged their budget for work that was not theirs and let any member mint a long-lived credential spending the team's money (ADR 0101).
- **Breaking:** Keys made under ADR 0096 are dropped with the unreleased table they lived in; an admin issues new ones. Clients reading `GatewayKey.userId`, `?all=1` or keys in `UsageStats.computers` change with this commit.
- **Upgrade:** Migration `2026120807581x_gateway_keys` in each dialect (replaces the unreleased `20261208010100_gateway_keys`).
- **Refs:** `docs/adr/0101-gateway-keys-belong-to-the-team.md`, `docs/tech/harness-access.md`.

## 2026-12-08 — The Teamwork CLI reads loops and drafts them

- **What:** The CLI's token opens `GET …/loops`, `GET …/loops/{id}`, `GET`/`POST …/loop-drafts`, `PUT …/loop-drafts/{id}` and `GET /api/teams/{teamId}` (for the handles a draft names, without the members' emails it shows an admin), never a step or sending a draft. A CLI caller is an agent whatever `Teamwork-Actor` says, which before let it be recorded as its person, and so skip a space's review of its agents' changes. The CLI gains `teamwork loop list | read | drafts | open | reply`, and the Teamwork skill says when to use them.
- **Why:** Loops reached production; an agent in another harness takes the part DSH's agent does (ADR 0094), drafting for its person to send.
- **Breaking:** None.
- **Upgrade:** Nothing; reconnect OpenCode (`teamwork connect --target opencode --yes`) to write the new skill.
- **Refs:** `server/internal/httpapi/identity.go`, `server/internal/httpapi/origin.go`, `server/internal/httpapi/cli_test.go`, `docs/tech/harness-access.md`, `docs/tech/loops.md`.

## 2026-12-08 — Built-in presets, and presets that start read-only

- **What:** The starter set gains three presets in English and Chinese: progress report (reads a repository's recent history with git and publishes a private report artifact), experience capture (turns a session or notes into proposals to the team's knowledge) and team knowledge Q&A (answers only from the team's knowledge with citations, read-only). `PresetData` gains `sandbox`, `read-only` or absent (`400 invalid_config` for anything else); the DSH plugin starts a session that first takes such a preset in DSH's read-only sandbox through the session's `sandbox/mode` event, which the member may relax with `/permission`. The console's preset editor sets it on the tools tab, and the catalogue's needs list shows it.
- **Why:** The last milestone of the catalogue's execution plan: presets a team can import for the work Teamwork already supports, and a way for a preset to promise it changes nothing (`docs/tech/team-catalogue.md`, `docs/tech/harness-access.md` M7).
- **Breaking:** None. A plugin that predates the field ignores it, and a sandbox mode the plugin does not know is dropped.
- **Upgrade:** Update the Teamwork plugin for the sandbox.
- **Refs:** `server/internal/team/starter.json`, `server/internal/httpapi/starter_test.go`, `docs/tech/team-catalogue.md`, `docs/tech/harness-access.md` (M7).

## 2026-12-08 — Teams share MCP servers as templates

- **What:** A new configuration kind, `mcp` (`McpData`: `serverName`, `transport` `streamable-http`, `url`, `headers`, `credentials`, `description`), a remote MCP server published as a template: every header value that carries a secret is a `${credential:REF}` reference, and a literal secret, a URL with a user, password or secret-named query parameter, or a reference without its credential is refused (`400 invalid_config`). `PresetData` gains `skills` and `mcpServers` (`{configId, version}` each, `400 reference_invalid` when one names no such item); installing a preset on a computer installs what it references that the computer lacks, pinned. The console's catalogue pages, renamed *Presets, plugins, skills and MCP servers*, gain an MCP tab whose form a pasted `mcpServers` or OpenCode entry fills, literal secrets stripped in the browser; My DSH's computer settings take a server's credentials and confirm a held version through the relay (`teamwork/credential`, `teamwork/confirmMcp`). The DSH plugin registers an installed server once its credentials are set, under `TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>` in DSH's credential store, and holds a version whose origin or credential headers changed until the member confirms it. The Teamwork CLI gains `teamwork mcp list | install | uninstall | publish`, writing OpenCode's `mcp` entry with `{env:…}` headers; its token also publishes `mcp` configurations.
- **Why:** A team's MCP servers are the second kind another coding agent takes as DSH does; a template keeps every member's credential on their own computer (ADR 0100, `docs/tech/team-catalogue.md`).
- **Breaking:** None. `team_configs.kind` and `config_revisions.kind` gain `mcp`; a preset published before it reads as one with no skills or servers.
- **Upgrade:** Migration `mcp_servers` (applied at start). Update the Teamwork plugin and the CLI.
- **Refs:** `docs/adr/0100-team-mcp-servers-are-templates.md`, `docs/tech/team-catalogue.md`, `docs/tech/harness-access.md` (M6), `server/internal/httpapi/mcp_test.go`, `apps/web/src/lib/mcp-template.ts`, `server/e2e/plugin.mjs`, `server/e2e/opencode.mjs`.

## 2026-12-08 — Teams share skills

- **What:** A new configuration kind, `skill` (`SkillData`: `archiveId`, `sha256`, `name`, `description`, `files`), published from an uploaded archive: `POST /api/teams/{teamId}/skill-archives` (a gzipped tar with `SKILL.md` at its root, whose name does not start with `teamwork`, at most 5 MiB packed, 20 MiB and 200 files unpacked, no link, path outside the root or private file; `400 unsafe_skill` or `invalid_skill`) answers a `SkillArchive`, and `GET …/skill-archives/{id}/download` serves it to the team once published (`404 skill_not_found` before, but to its author and the admins). A publication must name an archive of the team and repeat its digest, name and description (`skill_mismatch`); a skill revision's export holds its archive as `skills/{id}.tgz`. The console's catalogue pages, renamed *Presets, plugins and skills*, gain a Skills tab that publishes an archive; the DSH plugin installs a skill per computer like a preset, unpacks it read-only beside its cache and registers it with DSH's skills; the Teamwork CLI gains `teamwork skill list | install | uninstall | publish`, installing into OpenCode's `skills/<name>/`. The CLI's token also opens a team's `configs` (`GET`, `POST`, `PATCH`, writing skills alone) and the two skill archive routes.
- **Why:** Skills are the first catalogue kind another coding agent takes as DSH does, so the team's reach OpenCode too (`docs/tech/team-catalogue.md`, ADR 0099).
- **Breaking:** None. `team_configs.kind` and `config_revisions.kind` gain `skill`; a client that reads every kind sees skills in `GET /api/teams/{teamId}/configs` and, where installed, in `GET /api/configs`.
- **Upgrade:** Migration `skill_archives` (applied at start). Update the Teamwork plugin for DSH's skills and the CLI.
- **Refs:** `docs/adr/0099-the-cli-publishes-and-installs-skills.md`, `docs/tech/team-catalogue.md`, `docs/tech/harness-access.md` (M5), `server/internal/team/skills.go`, `server/internal/httpapi/skills_test.go`, `server/e2e/plugin.mjs`, `server/e2e/opencode.mjs`.

## 2026-12-08 — The preset templates are the server's starter set

- **What:** New route `GET /api/teams/{teamId}/starter` (any member) returns the starter set, `server/internal/team/starter.json`, in the reader's language (profile, cookie, then `Accept-Language`): the writer, data analyst, research analyst and presentation master presets, each ready to publish (`StarterItem`). Team management's Presets and plugins gains *Starter set*, which imports one as the team's own preset at version 1 and may recommend it in the same step; Workspace's templates read the same set. The console's `lib/preset-templates.ts` and the `team.templates` messages are gone (`DSH_TOOLS` moved to `lib/preset-tools.ts`).
- **Why:** What the server ships is the team catalogue's first import source; one copy lets an admin import it without the console carrying its own (`docs/tech/team-catalogue.md`).
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/team-catalogue.md`, `docs/tech/harness-access.md` (M4), `server/internal/team/starter.go`, `server/internal/httpapi/starter_test.go`.

## 2026-12-08 — Presets and plugins are installed per computer

- **What:** A preset or plugin is on a computer only where it was installed there, following its latest version or pinned; only the team's models and the team assistant reach a DSH unasked, and a recommendation (`team_configs.recommended_version`) is a label naming a version that installs nothing. New routes `GET /api/teams/{teamId}/catalogue`, `PUT`/`DELETE …/installs/{configId}` (from a computer's plugin only; a browser gets `409 host_unknown`) and `PUT …/recommendations/{configId}` (`{version}`) replace `asset-choices` (with `…/hosts` and `…/here`) and `asset-defaults`; `Config` gains `recommendedVersion`. The DSH panel's "More from the team" installs here and follows the latest; the console's computer settings in My DSH list the team's presets and plugins and install or remove them through the relay (`teamwork/catalogue`, `teamwork/install`, `teamwork/uninstall`); Presets and plugins no longer installs, renames for the team or pins. Publishing from a computer's DSH installs on that computer.
- **Why:** A recommendation installed itself on every member's computer, a new one included; the catalogue cannot grow into the team's configuration store while that holds (ADR 0098).
- **Breaking:** Every client of the removed routes, the closed phone app's library included. A computer the relay has not seen syncs models and the assistant alone. An admin can no longer rename an item for the team.
- **Upgrade:** Migration `asset_installs` (applied at start) writes, for each member's known computer, what it received under the old rules, then drops `asset_selections` and `asset_exclusions`. Update the Teamwork plugin for the panel and the console's computer settings.
- **Refs:** `docs/adr/0098-installs-are-per-computer.md`, `docs/tech/shared-resources.md`, `docs/tech/team-catalogue.md`, `server/internal/team/asset_installs.go`, `server/internal/httpapi/installs_test.go`.

## 2026-12-08 — The Teamwork CLI signs in with a token that opens an allow-list

- **What:** `POST /api/auth/plugin/code` takes `client: "cli"`, and the code buys the Teamwork CLI's own token: a `plugin_grants` row with `client` `cli`, listed on the devices page as the Teamwork CLI. It opens only `cliRoutes` (the configuration, reading a team's knowledge, proposing to a document and adding one, the member's own artifacts) and answers `403 cli_forbidden` everywhere else, the gateway included; an edition's routes and the relay read it as nobody. `/plugin?client=cli` words the page for the terminal. The CLI itself (`teamwork`, `cli/` in the plugin repository) signs in, reads and proposes knowledge, publishes artifacts, and connects OpenCode: the Teamwork skill and a provider per team, merged into `opencode.json` and undone key by key.
- **Why:** A coding agent other than DSH can use what the team knows and give back what it learned without holding a credential that spends points or administers anything (ADR 0097).
- **Breaking:** None. The grant's `client` gains the value `cli`.
- **Upgrade:** Nothing on the server. CI and the end-to-end suite build the plugin checkout's CLI (`node cli/build.mjs`) before `server/e2e/opencode_test.go`, which now drives it.
- **Refs:** `docs/adr/0097-what-the-cli-opens.md`, `docs/tech/harness-access.md`, `server/internal/httpapi/identity.go`, `server/internal/httpapi/cli_test.go`, `server/e2e/opencode.mjs`.

## 2026-12-08 — Tighter session-list spacing

- **What:** My DSH session and Workspace lists have 4px narrower outer gutters. Workspace rows use 4px right padding and session rows 6px, with the new-session action aligned to the count slot.
- **Why:** Reduce unused space without changing the column width or its header controls.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-12-08 — Invitations apply before admission

- **What:** Every member can invite colleagues from an in-place workspace dialog. All links, including admin-issued and historical links, submit applications only. Members management shows applicant identity and requires the current admin's explicit approval before creating membership. Rejection, revocation and inviter removal cannot grant access. Solo Loops starts with an introduction and an invitation, preserving existing work below. Applicants see waiting/rejected status outside the team.
- **Why:** Anyone who knows a forwarded link can use it; the admin must confirm the actual person's identity, not just authorize link creation.
- **Breaking:** Invitation redemption now always returns a pending application, never admission. API clients must wait for approval before entering the team.
- **Upgrade:** Rebuild server and web. Startup applies the appended member-invitation and all-invitations-review migrations. No new environment variables or password registration; existing sign-in doors remain unchanged.
- **Refs:** `docs/adr/0096-invitations-apply-before-admission.md`, `docs/tech/architecture.md`, `server/internal/team/invites.go`, `apps/web/src/pages/team/invite-colleagues.tsx`.

## 2026-12-08 — Management content keeps its natural height

- **What:** Shared content-page columns prevent their sections from flex-shrinking inside bounded management scrollers.
- **Why:** The overview statistics panel used overflow-hidden for its corners and could shrink below its contents, clipping calls, points and budget figures instead of scrolling.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/components/page.tsx`, `apps/web/src/__tests__/page-layout.test.ts`.

## 2026-12-08 — Workspace headers show session counts

- **What:** Each Workspace header in My DSH shows its current filtered session count, including folded and not-yet-expanded rows; empty Workspaces show zero. Where creation is available, the new-session action replaces the count in the same slot on hover or keyboard focus without moving the label.
- **Why:** Members can see how many sessions a Workspace contains without expanding it.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-12-08 — Modal scroll locks preserve page width

- **What:** Content pages retain their visible viewport scrollbar and stable gutter when a modal dialog or menu opens, without the scroll-lock library adding a second right margin. The body lock and background wheel/touch interception remain enabled. Browsers without stable-gutter support keep the library's compensation.
- **Why:** The team menu and New space dialog shifted the background horizontally by reserving the same scrollbar gap twice.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/globals.css`, `apps/web/src/__tests__/scroll-lock.test.ts`, `docs/design.md`.

## 2026-12-08 — Loop tabs show their full counts

- **What:** Every visible Loops tab shows its full total, including zero, retaining counts while switching tabs. `GET .../loops` returns `counts` for waiting, mine and done, plus all only for an admin. Waiting includes private drafts and snoozed loops; totals share the list filters and are not capped at 100 rows.
- **Why:** Members can see where work is before opening each list, as with artifacts, without leaking other members' private loops.
- **Breaking:** None.
- **Upgrade:** Rebuild the server and web app; no migration.
- **Refs:** `server/internal/loops/loops.go`, `api/openapi.yaml`, `apps/web/src/pages/team/loops.tsx`, `docs/tech/loops.md`.

## 2026-12-08 — Loop actions share the AI-first composer

- **What:** Requests, current actions and history use a bounded left column at the existing page width. Reply, follow-up, conclusion, handover and decline share one intent-driven editor with separate buffers, review and explicit confirmation. New events invalidate review, failures preserve text, and AI suggestions remain unsent. Saved drafts use the compact composer, retain their send path and provenance, and ask before discard. Completed loops lead with the recorded outcome.
- **Why:** Side panels and simultaneous forms made the lifecycle harder to follow and could mix a follow-up, reply and closing note.
- **Breaking:** None; permissions, platform AI configuration and server routes are unchanged.
- **Upgrade:** Rebuild the web app; no migration.
- **Refs:** `apps/web/src/pages/team/loops.tsx`, `docs/design.md`, `docs/tech/loops.md`.

## 2026-12-08 — Create knowledge spaces from any team page

- **What:** The team shell owns the New space dialog instead of the knowledge page. The sidebar action opens it over the current route; cancel preserves the page and other query parameters, and success updates the sidebar before opening the new space.
- **Why:** New space previously only changed a query parameter and did nothing outside Knowledge.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `docs/tech/knowledge.md`.

## 2026-12-08 — New loops use a single AI-first composer

- **What:** New loop keeps the workspace page's width and left edge, leaving space to the right of its bounded composer. It has one natural-language editor with a compact recipient picker. AI shapes it into an editable preview in place; title appears only in review, and type/deadline are secondary settings. Only Confirm and send sends it. Direct preview works without AI, after a failure or for long descriptions; Keep writing preserves edits. Empty teams get an invitation link, not a zero-member checkbox.
- **Why:** A separate AI prompt above a full form duplicated the work and obscured the next action.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app. Existing platform model configuration and API are unchanged.
- **Refs:** `apps/web/src/pages/team/loops.tsx`, `docs/design.md`, `docs/tech/loops.md`.

## 2026-12-08 — Collapsible primary sidebar

- **What:** The primary sidebar collapses to a 60px icon rail, following Router9 Studio's header control and hover-to-expand mark. The browser remembers its state. Labels and nested lists hide, account and theme controls stay available, and the management column is unaffected. The team header no longer displays a role badge.
- **Why:** Give the working page more room without losing primary navigation.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `docs/design.md`.

## 2026-12-08 — Loops lead with next actions and people

- **What:** Loops has an action-first main column and a searchable teammate rail with one-click recipient preselection. Empty lists explain the workflow and offer four editable examples without creating records. The composer leads with the request and people, with secondary settings folded; AI filling preserves a recipient when none is named. Detail actions sit beside the request on desktop and before history on phones; rare actions and participants are disclosures.
- **Why:** Members arrive to answer someone, finish a conversation or ask a teammate, not to manage status fields.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app; no server configuration or migration.
- **Refs:** `apps/web/src/pages/team/loops.tsx`, `docs/design.md`, `docs/tech/loops.md`.

## 2026-12-08 — Team management gets its own navigation column

- **What:** Team management opens a neutral second sidebar with a deeper background than the primary sidebar. Its full-width primary entry shares that background on management routes; the selected second-level item has a brighter surface and a fine navy marker. Navigation remembers each team's last section in the browser tab; narrow layouts use separate workspace and management drawers. Alt+M enters management or focuses its navigation, and Escape only dismisses overlays.
- **Why:** Management navigation stays visible without a folding panel crowding the workspace sidebar.
- **Breaking:** None; existing management URLs and permissions are unchanged.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `docs/design.md`.

## 2026-12-08 — Evidence-backed loop actions and closing checks

- **What:** Open loops offer on-demand action advice to responders and a closing check to their owner, through `POST .../loops/{id}/guidance`. Actions, possible gaps and conclusion drafts cite validated excerpts linked to events. Follow-up and conclusion buttons fill editable inputs without sending, closing or replacing existing text. Changed histories invalidate advice. The detail response carries `assist`.
- **Why:** A brief says what a loop is about; readers also need to understand their action and notice unanswered questions before closing, without handing decisions to AI (ADR 0095).
- **Breaking:** None.
- **Upgrade:** Rebuild the server and web app. Uses the existing optional `PLATFORM_MODEL*` configuration and member AI allowance; no migration.
- **Refs:** `docs/adr/0095-loop-guidance-is-evidence-backed-advice.md`, `docs/tech/loops.md`, `server/internal/loops/assist.go`, `apps/web/src/pages/team/loops.tsx`.

## 2026-12-08 — A computer stays online while any of its DSHs runs

- **What:** The plugin's relay hello takes `standby: true`. The relay refuses such a hello with 4409 while another socket holds the computer, instead of replacing it, and admits it once none does. `sharedRead` takes `changed`, so a read pending when the resource changed reads once more for every consumer, and the console's computer lists use it on each `presence` frame.
- **Why:** Two DSHs on one home share a computer id. The second to connect replaced the first, which then stayed off for good, so the computer showed offline as soon as the second quit while the first still ran. A `presence` frame that arrived while a list read was pending was answered with that older read, leaving a computer that left and came back shown offline.
- **Breaking:** None. A plugin that sends no `standby` is replaced and replaces as before.
- **Upgrade:** Nothing; the plugin that waits on standby is `dsh-teamwork`'s next release.
- **Refs:** `server/relay/relay.go`, `packages/relay-client/src/shared-read.ts`, `apps/web/src/lib/relay.ts`, `docs/tech/relay.md`.

## 2026-12-08 — Loops in the console: tiers, drafts, one sentence and a conclusion

- **What:** The console's waiting list is in tiers (drafts to send, due within a day, the rest, and what the member put off, folded), each row with its AI brief, its due time, one action (I'll handle it, which replaces Handle in DSH, or Read replies) and a snooze menu. New loop takes a due time and, where the platform model is on, one sentence that fills the form. A draft has its own page to edit, send or discard, and an agent's reply draft fills the loop's reply box. The owner closes with a conclusion, which the AI digest can start. `POST .../loops/read` answers the `LoopReading` schema.
- **Why:** A member should see what needs them and act on it in one step, with the agent's work and the platform's summaries in front of them (ADR 0094).
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/loops.tsx`, `docs/tech/loops.md`.

## 2026-12-08 — Loops: agents draft, due times, snoozes and the platform's model

- **What:** An agent no longer opens or replies in a loop: it keeps a draft (`loop_drafts`, routes under `/api/teams/{teamId}/loop-drafts`) that its member edits and sends, and whose events keep the agent's origin; every step from an agent's credential is `loop_needs_person`. Loops take a `dueAt`, a member may snooze one in their own list (`snooze`, `until`), and `box=waiting` lists what is due first and what is snoozed last. An optional platform model (`PLATFORM_MODEL_URL`, `PLATFORM_MODEL_KEY`, `PLATFORM_MODEL`) writes a loop's `brief` and its owner's `digest`, and `POST .../loops/read` reads one sentence into a loop's fields; it is charged to the member, 200 calls a day, never to a team's usage. The plugin's `teamwork_loop` keeps drafts instead of sending after an approval. A reply draft is deleted when its member replies, declines or forwards, and every reply draft to a loop when it closes.
- **Why:** An approval dialog could only accept or refuse an agent's text; a draft can be fixed before it is sent. Briefs, digests and due times let a member see what a loop needs without reading all of it (ADR 0094).
- **Breaking:** A client that opened or replied with an agent's credential gets `loop_needs_person`: the DSH plugin from before this change. `GET .../loops` answers `assist`, a loop `snoozedUntil`, `dueAt`, `brief` and `digest`.
- **Upgrade:** The binary applies the `loop_drafts_due_ai` migration on start. Optionally set the three `PLATFORM_MODEL*` variables; update the DSH plugin.
- **Refs:** `docs/adr/0094-agents-draft-loops-and-the-platform-briefs-them.md`, `docs/tech/loops.md`, `server/internal/assist`, `server/internal/loops`, `../dsh-teamwork/src/loop-tool.ts`.

## 2026-12-08 — Loops in DSH

- **What:** The DSH plugin's panel shows Waiting for you on its home (Handle in DSH, decline, bring into a session, close, and the knowledge proposals the member may decide), and its `teamwork_loop` tool lists, reads, opens and replies in loops, each open and reply held for the member's approval of the full text. The plugin's end-to-end test runs a loop each way.
- **Why:** Loops are worked on in DSH; the panel and the agent reach them where the work is (ADR 0093).
- **Breaking:** None.
- **Upgrade:** Update the DSH plugin.
- **Refs:** `docs/tech/loops.md`, `server/e2e/plugin.mjs`, `../dsh-teamwork/src/loop-tool.ts`, `../dsh-teamwork/src/web/Loops.tsx`.

## 2026-12-08 — Loops in the console

- **What:** A Loops page in the workspace (waiting for me, opened by me, closed, and every loop for an admin), a loop's page with its steps and what the reader may do, New loop to named members or everyone, and Open a loop about it in a knowledge document's menu. Handle in DSH claims the loop and opens a new session on the member's computer with the loop in its input, unsent; Bring into a session does the same with the replies for its owner. The sidebar marks Loops and the home's waiting card lists them when one waits on the reader.
- **Why:** The first way to use loops (ADR 0093).
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/loops.tsx`, `docs/tech/loops.md`, `apps/web/content/docs/*/members.md`.

## 2026-12-07 — Gateway keys let other coding agents call a team's models

- **What:** A member makes, names and revokes gateway keys (`dshtw_…`) under Workspace → Gateway keys, each for one team and at most a year, and copies the settings OpenCode reads. A key opens only `POST /api/llm/teams/{teamId}/chat/completions` for its team; its calls are the member's, under the same budgets, and usage names the key as it names a DSH (stats `computers`, usage entries' new `source`/`sourceName`, CSV `source`/`source_name`). Admins list and revoke every key on Team usage. Keys are managed from a browser session only. New routes `GET`/`POST /api/teams/{teamId}/gateway-keys` and `DELETE …/{keyId}`.
- **Why:** Members using a coding agent other than DSH can spend the team's models instead of personal keys the team cannot see, limit or revoke (ADR 0095).
- **Breaking:** None. The usage CSV gains two trailing columns.
- **Upgrade:** Migration `gateway_keys` (applied at start). CI and the pre-push end-to-end suite now need OpenCode 1.19.6 on `PATH` (`npm i -g opencode-ai@1.19.6`) or at `OPENCODE`.
- **Refs:** `docs/adr/0095-teamwork-serves-other-harnesses.md`, `docs/adr/0096-gateway-keys.md`, `docs/tech/harness-access.md`, `server/e2e/opencode_test.go`.

## 2026-12-07 — Loops: the server

- **What:** Three tables (`loops`, `loop_participants`, `loop_events`) and the routes under `/api/teams/{teamId}/loops`: a member opens a loop to named members or to everyone in the team; a responder claims, replies, forwards or declines it; its owner follows up or completes it. An agent's credential may only open and reply. A loop lists who may not read what it links and grants nothing. Deleting a team deletes its loops.
- **Why:** A request that needs an answer had nowhere to live but a chat; loops keep it open until its owner closes it, with every step a person's (ADR 0093).
- **Breaking:** None.
- **Upgrade:** The binary applies the `loops` migration on start.
- **Refs:** `docs/tech/loops.md`, `docs/adr/0093-loops-are-driven-by-people.md`, `server/internal/loops`.

## 2026-12-07 — Open session lists and conversations faster, with authorized previews

- **What:** The relay client asks for a computer's list and a conversation's snapshot alongside the waiting-event subscription instead of after it, shares concurrent inventory reads between the list and configuration, and lets a follow ask DSH for a turn-aligned opening window (`turnWindow`) before paging older messages. The web console opens a conversation with at least eight messages and two turns, and on a repeat visit shows recent list rows and message text from an encrypted local preview once the computer confirms access, until the live read replaces it.
- **Why:** A slow event stream held up the first rows, several screens read the same inventory, and a whole default history window came before the first reply showed.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `packages/relay-client/src/dsh-sessions.ts`, `packages/relay-client/src/session-reads.ts`, `apps/web/src/lib/session-preview.ts`, `docs/tech/relay.md`.

## 2026-12-06 — Link the published mobile apps from DSH connection steps

- **What:** The phone step in the team's DSH connection guide links directly to the iOS App Store and Android Google Play listings, alongside instructions to sign in and pair with a computer.
- **Why:** Members can install the published apps without searching the stores themselves.
- **Breaking:** None.
- **Upgrade:** Rebuild the web app.
- **Refs:** `apps/web/src/pages/team/connect-dsh.tsx`, `apps/web/src/messages/en.json`, `apps/web/src/messages/zh-CN.json`.

## 2026-12-06 — Team home adds clickable presets and model services

- **What:** Web preset cards open a session from anywhere on the card, use three columns on desktop and omit author/time metadata. Both web and plugin homes add a compact model-service table with provider icons, readable model ids, context sizes and capabilities. A web `?model=` link selects the requested team model for the new session; unavailable models are disabled.
- **Why:** The home's work and model choices now share one compact, scannable layout without hiding the model that a row will start.
- **Breaking:** None. The model query is additive and takes effect only for a model the current team provides.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/overview.tsx`, `dsh-session.tsx`, `docs/design.md`.

## 2026-12-06 — Entity lists share identity, provenance and time layout

- **What:** Knowledge documents, shared pages, presets and plugins show their own icon, the responsible member and publication version in a consistent order, with update time at the row's far right. Knowledge notices no longer overlap a document cover, and `PageIcon` has an editor-free entry for lightweight lists.
- **Why:** Members could not reliably identify a document or its latest updater, and activity icons, package descriptions and times used inconsistent positions across the console and its clients.
- **Breaking:** None. The lightweight `@dsh-teamwork/knowledge-ui/page-icon` export is additive.
- **Upgrade:** Nothing.
- **Refs:** `docs/design.md`, `apps/web/src/pages/team/overview.tsx`, `packages/knowledge-ui/src/page-icon.tsx`.

## 2026-12-05 — Web knowledge trees share the plugin's view filters

- **What:** The web knowledge column moves Recently deleted and space actions into one View options menu with grouped radio choices. The deleted view remembers the current space, lists and title-filters its deleted documents beside the page, and scrolls to a chosen card; both sides share one answer and refresh after restore or purge.
- **Why:** Match the DSH plugin's sidebar strategy (plugin commit `14a2043`) instead of keeping separate toolbar shortcuts and no deleted-document tree.
- **Breaking:** None. Document title/text search, folder actions and permissions are unchanged.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/knowledge/tree.tsx`, `shared.tsx`, `deleted.tsx`, `index.tsx`, `docs/tech/knowledge.md`.

## 2026-12-05 — Editions can authenticate a primary member credential

- **What:** `Host.AuthenticateMember` issues a normal member session after an in-process credential verifier identifies an existing account. `EditionSecurity.signIn` adds its primary sign-in door to the shared sign-in page. The old `SignInGate`, pending-login cookies and phone-only proof path are removed.
- **Why:** Passwordless authentication must create a normal session without pretending a password or email first factor already happened; a local app lock is not account-wide MFA.
- **Breaking:** Editions using `SignInGate`, `PendingLogin`, `CompleteLogin`, `AppLogin` or `EditionSecurity.authorizeApp` must move to primary authentication or an explicit server-side MFA policy. Session responses no longer contain `pendingVerification` or `appChallenge`; legacy pending cookies are cleared. Default community sign-in and operator authentication are unchanged.
- **Upgrade:** Rebuild editions against the new extension point and regenerate API types.
- **Refs:** `docs/adr/0091-primary-member-credentials.md`, `docs/tech/architecture.md`, `server/internal/httpapi/primary_credential_test.go`.

## 2026-12-05 — Web Session rows use native DSH status indicators

- **What:** The web Session list and search results share a native-shaped StateDot: a muted 14px ongoing track with a rotating and breathing arc, plus native-sized amber waiting and green unread-completion dots. Reduced motion holds the arc still.
- **Why:** The old spinning Lucide loader and bare dots did not match native DSH, and the two web row paths repeated the status rendering.
- **Breaking:** None; status priority and accessible labels are unchanged.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/session-status.tsx`, `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/globals.css`.

## 2026-12-05 — Phone messages attach videos as ordinary files

- **What:** The phone's photo library accepts images and MP4, MOV, M4V, WebM and 3GP videos. Videos keep their format in app-owned cache copies and use the existing bounded file-receipt transport; the desktop plugin advertises and accepts the video extensions.
- **Why:** The transport already supported ordinary files, but the phone picker and desktop extension allowlist kept videos out.
- **Breaking:** None. Existing file-count and byte limits are unchanged.
- **Upgrade:** Update the phone app and desktop Teamwork plugin together.
- **Refs:** `docs/tech/relay.md` ("File attachments"), the DSH plugin's `src/phone-uploads.ts`.

## 2026-12-04 — The knowledge package's dark styles follow the host's theme

- **What:** `packages/knowledge-ui/scripts/build.mjs` defines Tailwind's `dark:` variant as under `.dark` or `[data-ds-dark-theme]`, as the console's `globals.css` does, so `dist/style.css` no longer applies `dark:` utilities by `prefers-color-scheme`. The one such utility dims a document's cover.
- **Why:** In DeepSeek Harness's light theme on a system set to dark, the plugin's covers were drawn at 70% brightness, much darker than the console's.
- **Breaking:** None.
- **Upgrade:** The DSH plugin syncs the package again.
- **Refs:** `packages/knowledge-ui/README.md`

## 2026-12-04 — A document's page parts join the knowledge package

- **What:** A knowledge document's icon and cover (`PageTop`, `PageIcon`, `coverLook`), its properties (`PropertiesRow`, `PropertiesForm`), its outline (`Outline`, `headingsOf`) and a folder as a table (`KnowledgeTable`, with `readRows` and `queryRows`) move from `apps/web/src/pages/team/knowledge` into `@dsh-teamwork/knowledge-ui`, with package-local copies of the console's input and select. They take the team's `members` and a `link` for titles instead of the console's `Team` and router; the console still fetches a table's rows. `AvatarArt` moves to `@dsh-teamwork/knowledge-ui/art`, `@dsh-teamwork/shared/avatars` is exported on its own, `configureKnowledgeUI` takes `coverUrl`, and the package (not `dist/format.js`, which stays free of YAML) re-exports the properties helpers (`readProperties`, `writeProperties`, `parseOwner`, `ownerMention`). An empty space's starter (`SpaceStarter`, `STARTERS`, `useStarterDocuments`) moves too, giving the guide and first document to make rather than making them, and `dist/format.js` gains `fillTemplate`. `team.knowledge.document.top`, `team.knowledge.document.outline`, `team.knowledge.properties`, `team.knowledge.table` and `team.knowledge.starter` leave the console's messages for the package's. The console looks as before.
- **Why:** The DSH plugin's knowledge pages are to lay out as the console's, from the same parts rather than copies.
- **Breaking:** None for an instance. In code, import these from `@dsh-teamwork/knowledge-ui` and `AvatarArt` from `@dsh-teamwork/knowledge-ui/art`.
- **Upgrade:** Nothing.
- **Refs:** `packages/knowledge-ui/README.md`, `docs/tech/knowledge.md` ("Architecture")

## 2026-12-03 — The knowledge editor is a package of its own

- **What:** `packages/knowledge-ui` (`@dsh-teamwork/knowledge-ui`) holds the knowledge editor, its blocks, menus and comments, and the comparison of two versions, with their words in English and Chinese (`KnowledgeUIProvider`); the console imports its sources. Its build (`scripts/build.mjs`) writes ESM for the DSH plugin (`dist/index.js`, and `dist/format.js` with only the format and tree helpers, `planSave` and how an attachment is named), its declarations (`dist/types`) and a stylesheet scoped to `.kui`, mapped to DeepSeek Harness's tokens. `team.knowledge.editor` and `team.knowledge.diff` leave the console's messages for the package's.
- **Why:** ADR 0090's plugin views draw documents as the console does, from one copy rather than a second editor.
- **Breaking:** None for an instance. In code, `@/components/knowledge-*` are `@dsh-teamwork/knowledge-ui`, and the console's `@milkdown/kit` and `mermaid` dependencies are the package's.
- **Upgrade:** Nothing.
- **Refs:** `packages/knowledge-ui/README.md`, `docs/tech/knowledge.md` ("Architecture")

## 2026-12-03 — A member's agent acts as they do, and deletions wait 30 days

- **What:** Every write in knowledge and artifacts records its origin: `actor` (`person` or `agent`), `client` (`console`, `app`, `plugin`, `computer`), `computer` and an agent's `sessionId`, on versions, proposals and their decisions, comments, attachments and artifact versions. The plugin and a computer say who acts in `Teamwork-Actor` (an agent when absent) and `Teamwork-Session`; the computer is the plugin grant's relay host, else `Teamwork-Computer`, or the computer token's host. Every knowledge and artifact route takes the plugin's and a computer's tokens, and an agent may do what its member may except in a space that reviews agents' changes, which answers `knowledge_space_reviews`. Deleting a document or an artifact moves it to Recently deleted for 30 days (`GET`, `POST …/restore`, `DELETE` under `…/knowledge/deleted` and `…/artifacts/deleted`), and an hourly collector deletes the rest. `team_activity` records renames, moves, deletions, restores, access, settings, sharing and decisions for 180 days (`GET …/knowledge/activity`, `GET …/artifacts/{id}/activity`). The console shows all of it on the Knowledge home, an artifact's rail and two Recently deleted pages.
- **Why:** ADR 0090: an agent is a member's hands, so it may do what they may, and the platform says who did what from where instead of forbidding it; a deletion by anyone, an agent's included, can be undone.
- **Breaking:** `source` is gone from knowledge versions, changes and proposals: read `actor` (the phone app is updated with it). `knowledge_agent_proposes` is replaced by `knowledge_space_reviews`. A plugin sends `computer` and `sessionId` as headers (the plugin is updated with it); those in a proposal's or an artifact upload's body, as a plugin from before this sends them, are still read where the headers leave them out.
- **Upgrade:** Three migrations on each dialect (provenance with a backfill, soft delete and activity, dropping `source`); nothing to configure.
- **Refs:** `docs/adr/0090-a-members-agent-acts-as-they-do.md`, `docs/tech/knowledge.md`, `docs/tech/artifacts.md`, `server/internal/origin`, `server/internal/activity`

## 2026-12-03 — A person shuffles to another drawn face

- **What:** Under the avatar on the profile, a person without a picture has a "Shuffle" link that picks another of the seventy-two drawn faces at random and saves it, so teammates see it too. `users.image` holds it as `pf:{plate}.{hair}.{facing}`, set by `PUT /api/profile/face`; a face replaces an uploaded picture, and a Google sign-in never replaces a face. `@dsh-teamwork/shared` reads it with `personAvatar`; `pickPersonAvatar` is replaced by `pickPersonFace` and `personFaceArt`.
- **Why:** A person who disliked the face their id picked could only escape it by uploading a photo.
- **Breaking:** A client that loads `image` as an address must first read `pf:`: the DSH plugin's panel (`account/shuffle-avatar` there, with its copy of `person-avatars.ts`) and the phone app are updated with it. `pickPersonAvatar` is gone from `@dsh-teamwork/shared`.
- **Upgrade:** Nothing.
- **Refs:** `docs/adr/0089-a-person-chooses-a-drawn-face.md`, `packages/shared/src/person-avatars.ts`, `server/internal/team/avatar.go`

## 2026-12-03 — The DSH plugin's panel draws each team's icon and each person's face

- **What:** The plugin's Teamwork panel shows each team's icon (ADR 0086) where it shows the team, and the signed-in account as the console does (ADR 0087): its picture, or its initial over the face its id picks. Its sync reads team icons from `GET /api/teams`, since `GET /api/configs` carries none, and keeps a team's last one when that read fails; a picture's `/api/avatars/{id}` path is loaded from the server the plugin signs in to. The plugin keeps byte-for-byte copies of `team-icons.ts` and `person-avatars.ts` (`src/web/` in its repository), and the plugin end-to-end suite here now fails when either differs, as it does for `avatars.ts`.
- **Why:** The panel drew teams as plain letters and an account without a picture as a generic glyph, and could not load a picture the server now names by path, so a member looked different in DSH from the web console.
- **Breaking:** None.
- **Upgrade:** Nothing. A change to `packages/shared/src/team-icons.ts` or `person-avatars.ts` is copied to the plugin in the same working session.
- **Refs:** `server/e2e/avatars_test.go`, `packages/shared/src/team-icons.ts`, `packages/shared/src/person-avatars.ts`, `docs/design.md` ("Team icons").

## 2026-12-03 — Every email shares one layout

- **What:** The sign-in code and the budget alerts are HTML in one layout (`server/internal/auth/mail.html`): the mark, a white card with the title, the code or the figures with their bars, the one button, and under it why the address received it, each with a plain-text twin from the same fields (`auth.Email`). The sign-in code is worded in the sign-in page's language (`en`, `zh-CN`). The mark is a PNG inside the message (`mail-logo.png`, written by `pnpm assets:icons`), so no image is fetched to read it. `usage.NoticeMessage` is gone: notices are `auth.Message`.
- **Why:** The plain-text code and alerts read as raw and unbranded; one layout gives every later notification the same shape for free.
- **Breaking:** None for an instance. In code, `auth.Mailer.SendCode` takes the locale, and `auth.Message` carries an `Email` instead of `Text`.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/auth/mail.go`, `server/internal/usage/notices.go`, `docs/tech/architecture.md`

## 2026-12-03 — A member's email reaches no teammate

- **What:** `KnowledgePerson` and `ArtifactPerson` carry `handle` in place of `email`. A member's `email` in `GET /api/teams/{teamId}` is filled for the team's admin alone and null for every other caller, and that response is `no-store`. The console names every teammate by name, else `@handle`, and finds them by either (`personName`, `personMatches` in `apps/web/src/lib/utils.ts`); the members page shows the admin each member's email beneath their handle. A budget notice names the member the same way, and an owner picked for a document is written with their name or handle.
- **Why:** Any member could read every teammate's email, though only signing in and mail need it.
- **Breaking:** A client reading `email` from a knowledge or artifact person, or from a team member as a non-admin, gets none: the phone app and the DSH plugin read `handle` instead. A document whose text already names an owner by email keeps it until edited.
- **Upgrade:** Nothing.
- **Refs:** `docs/adr/0088-a-members-email-is-theirs.md`, `server/internal/team/members.go`, `api/openapi.yaml`

## 2026-12-03 — A team seed carries a knowledge base, and a trial team's members edit it

- **What:** `edition.TeamSeed` now describes knowledge spaces with folders, a templates folder and `Edits` (`direct` or `review`), documents with a folder, a version history, comment threads and a pending agent proposal, and artifacts with several versions. Seeded versions are numbered from the seed's `Version` upward. `Host.JoinMember` makes the joiner an editor of every knowledge space of the team, and `Host.ResetTeamContent` makes every ordinary member an editor of the seeded spaces. The front-matter icon parser moved to `internal/knowledge/frontmatter`, so the reset derives a document's icon as the knowledge service does.
- **Why:** The hosted demo team could show only flat, single-version documents and artifacts that its visitors could read and nothing more. Showing what knowledge and artifacts do needs their history, threads and review, and a visitor who can try the review.
- **Breaking:** An edition's seed names each space's `Edits`; a seed without it is refused.
- **Upgrade:** Nothing.
- **Refs:** `server/edition/team.go`, `server/internal/team/reset.go`, `docs/tech/architecture.md`, ADR 0081.

## 2026-12-03 — A knowledge document says who last wrote it

- **What:** A knowledge document summary, in the tree (`GET /api/teams/{teamId}/knowledge`), a folder's rows and a document's read, carries `updatedBy`: the `KnowledgePerson` (with their picture) who wrote its current version. The tree reads every author in one query per space.
- **Why:** A list of documents could say when each changed but not by whom, without reading every document.
- **Breaking:** None. `updatedBy` is a new field.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/knowledge/spaces.go` (`summaries`), `api/openapi.yaml`

## 2026-12-03 — Google's picture is kept here, a person without one gets a drawn face, and the handle has its own cards

- **What:** Signing in with Google copies the picture Google names into the account's avatar storage, on the account's first sign-in and on one whose picture still points at Google; `users.image` no longer holds Google's address for a new account, so no client loads a picture from Google. A person without a picture is drawn as their initial over an abstract head in profile on a team icon's plate, picked from their account id (`packages/shared/src/person-avatars.ts`). The account page shows the handle in two cards below the name and email: the handle as teammates use it, and a form that previews a new one and says what changing it does.
- **Why:** Loading Google's address told Google who was looking at whom, broke when the person changed their picture and showed nothing where Google cannot be reached. The handle was a small field edited in place, with nothing saying what a change does to mentions, agents and bots.
- **Breaking:** None. An account made before this keeps Google's address until its owner next signs in with Google.
- **Upgrade:** Nothing.
- **Refs:** ADR 0087, `server/internal/auth/google.go`, `server/internal/httpapi/doors.go`, `apps/web/src/pages/account/profile.tsx`.

## 2026-12-03 — Knowledge and artifacts name people with their picture

- **What:** The person a knowledge document, comment, proposal or change names (`KnowledgePerson`) and an artifact's owner or version author (`ArtifactPerson`) carry `image`, the account's picture as `GET /api/auth/session` returns it (ADR 0085), or null.
- **Why:** Clients drew those people as initials only, while the team's member list already carried each picture.
- **Breaking:** None. `image` is a new field; a reader that ignores it is unchanged.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/knowledge/documents.go`, `server/internal/artifacts/read.go`, `api/openapi.yaml`, `docs/adr/0085-an-account-uploads-its-avatar.md`

## 2026-12-02 — The management console can change its language

- **What:** `POST /api/locale` is served in every `SERVICE_ROLE`, `manage` included, so the language setting on `/manage`'s system page works in an isolated management process.
- **Why:** The route sat among the user business routes a management process leaves out, so the picker failed with `not_found`.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/httpapi/server.go`, `docs/tech/system-management.md`

## 2026-12-02 — The devices page names each sign-in

- **What:** `POST /api/auth/plugin/token` takes an optional `device` (at most 64 characters), what the client runs on, kept in the new `plugin_grants.device`. `GET /api/grants` returns it, and `computer`, the name of the DSH the relay last saw connect with that sign-in. The console's devices page titles each row by the computer or the device, with the kind of client and how it signed in beneath.
- **Why:** Every row read "DSH plugin" or "Phone app", so nobody could tell which one to sign out.
- **Breaking:** None. `device` and `computer` are new fields, null for a sign-in that named neither, and `device` is optional in the exchange.
- **Upgrade:** Migration `grant_device` (all three dialects).
- **Refs:** `server/internal/auth/auth.go` (`Grants`), `server/internal/httpapi/grants.go`, `docs/adr/0060-plugin-tokens-are-revocable-grants.md`

## 2026-12-02 — A knowledge document has a Save button

- **What:** While a knowledge document holds an unsaved change, the header's status is a **Save** button that makes it a version at once and shows its shortcut, Ctrl+S (⌘S on a Mac). Saved, saving and a conflict read as before, and the minute's wait, the draft in the browser and saving on leaving are unchanged.
- **Why:** Ctrl+S was the only way to save at once and nothing on the page said so, so "Unsaved changes" could sit for a minute with no way to act on it.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/knowledge/document.tsx`, `docs/tech/knowledge.md`

## 2026-12-02 — The artifacts sample is a full report that opens

- **What:** The sample on an empty Artifacts list is a complete weekly report (figures, a daily trend, a breakdown by channel, a table and highlights, with values on hover) and opens at `/teams/{teamId}/artifacts/sample` on a stage laid out as a real artifact's, with a made-up provenance and three versions. It is still drawn in the browser, stored nowhere and read by no agent.
- **Why:** A thumbnail that could not be opened did not show what an artifact is like to read.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/artifacts.tsx`

## 2026-12-02 — The workspace home is a place to work from

- **What:** `/teams/{teamId}/home` leads with work rather than configuration: what waits on the reader shows only when something does, and now also lists knowledge proposals to review and documents that mentioned them in the last week; then the team's presets, each starting a session on their DSH with it chosen (`/my-dsh?preset={configId}`, chosen once that computer has and can run it); the knowledge changed lately, one row a document, with a search that opens on the knowledge page (`/knowledge?q=`); and the artifacts they made or were shared. Their last 30 days, their DSH and the team's recent publications move to a column beside. The team overview is unchanged.
- **Why:** A member opening the console saw counts of calls and presets; what they work on, and what waits on them, was a click away on other pages.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/overview.tsx`, `apps/web/src/pages/team/dsh-session.tsx`, `docs/adr/0049-the-admin-lands-on-the-team-overview.md`

## 2026-12-02 — One footer for the docs and the pages outside a team

- **What:** `/teams`, `/account` and every `/docs` page end in the same footer: the mark and a line on what the product is, then Product, Docs and Community link columns, and a bottom line with the copyright, the privacy and terms pages where the build publishes them, the theme and the language. The console learns whether the legal pages exist at build, from `LEGAL_DIR`, as the prerendered pages already did. The home page's own footer is unchanged.
- **Why:** The footer was a row of three links, so the docs and the console offered no way on to the rest of the site.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/site-footer.tsx`, `apps/web/scripts/vite-pages.mjs`, `docs/design.md`

## 2026-12-02 — An admin renames the team

- **What:** `PUT /api/teams/{teamId}/name` with `{"name": …}` renames a team, its admin alone (`403 admin_required`), the name trimmed and 1 to 100 characters as a new team's (`400 invalid_request`). **Team settings** gains a **Team name** card.
- **Why:** A team's name was fixed at creation; a typo or a reorganisation meant living with it.
- **Breaking:** None. The team keeps its id, so members, links and DSH presets (`team:{teamId}:…`) are unaffected; the plugin's knowledge copy moves its team folder at the next sync.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/team/team_icon.go`, `apps/web/src/pages/team/settings.tsx`

## 2026-12-02 — A team has an icon

- **What:** `teams` gains `icon`: `tw:{id}` for one of twelve drawn backgrounds with the team's initials (`@dsh-teamwork/shared`, `team-icons.ts`), an uploaded picture's address, or nothing, when the background is picked from the team's id. The admin chooses it in **Team settings**: `PUT /api/teams/{teamId}/icon` with `{"icon": "tw:{id}"}` or `null` (`400 icon_invalid` for anything else), or `PUT /api/teams/{teamId}/icon/picture` with the bytes, under the account avatars' rules. `GET /api/teams` and `GET /api/teams/{teamId}` carry `icon`, and the console draws it in the sidebar's team switcher and its list, the narrow-screen drawer and the `/teams` cards, in place of the product logo and the plain initials.
- **Why:** Every team looked the same; a person in several teams told them apart only by reading.
- **Breaking:** None. `icon` is a new field; a client that ignores it loses nothing.
- **Upgrade:** Migration `team_icons` (all three dialects).
- **Refs:** `docs/adr/0086-a-team-has-an-icon.md`, `server/internal/team/team_icon.go`, `apps/web/src/components/team-icon.tsx`

## 2026-12-02 — Account settings are pages, and an account sees its devices

- **What:** `/account` is now six pages under one nav: profile (`/account`), `/account/preferences`, `/account/security` (the sign-in email, an edition's security, the password, signing this browser out), `/account/devices`, `/account/teams` and `/account/delete`. The devices page lists every DSH plugin and phone app signed in to the account, with when each signed in, was last used and lapses, and signs out one or all: `GET /api/grants`, `DELETE /api/grants/{id}`, `DELETE /api/grants`, open to a browser session and the phone app's token and refused to a plugin's (`403 agent_not_allowed`). `plugin_grants` gains `client`, so a grant says whether the plugin or the app signed in.
- **Why:** One long page had no structure, and nobody could see or end a DSH or phone sign-in without the device itself.
- **Breaking:** None for a link from before the split: `/account` with an anchor goes on to `/account/security` with it where the edition has a security section, so a phone app already installed still reaches its passkeys (`/account#passkeys`). A grant from before the migration reads as the plugin's.
- **Upgrade:** Migration `plugin_grant_client` (all three dialects).
- **Refs:** `apps/web/src/pages/account/`, `server/internal/httpapi/grants.go`, `docs/adr/0060-plugin-tokens-are-revocable-grants.md`

## 2026-12-02 — An account uploads its avatar

- **What:** The account page uploads a picture, cropped to a square in the browser and sent at 512 pixels (`PUT /api/profile/avatar`: PNG, JPEG or WebP, at most 512 KiB, `400 avatar_invalid` otherwise), and removes it (`DELETE /api/profile/avatar`). The bytes are kept in object storage under `avatars/{id}`, served at `GET /api/avatars/{id}` to anyone holding the address, and `users.image` holds that address. Every avatar in the console draws the picture, Google's included, with the initial as before when there is none; the session's user and a team's members carry `image`.
- **Why:** Every avatar was an initial; people who share a first letter looked alike, and only Google sign-ins had a picture at all.
- **Breaking:** None. `image` is a new field in `Session.user` and a team's members.
- **Upgrade:** Nothing. A self-hosted backup should include object storage (`ARTIFACT_LOCAL_DIR` or the S3 bucket) to keep avatars.
- **Refs:** `docs/adr/0085-an-account-uploads-its-avatar.md`, `server/internal/team/avatar.go`, `apps/web/src/components/avatar-crop.tsx`

## 2026-12-02 — Every account has a handle

- **What:** `users` gains `handle`: unique across the instance, required, and changed by its owner at any time with `PATCH /api/profile` (`409 handle_taken`, `400 handle_invalid`, 20 tries an hour). A new account gets one from its email's local part or its name (`-2`, `-3` on a clash, `user-` and six random characters when neither gives one); `Profile`, the session's user and a team's member rows carry it. The account page edits it in place, a team's members list shows it, and a knowledge mention is picked by name or handle and shows the handle on hover. Mentions are still saved by account id.
- **Why:** Members sharing a name, or with no email, could not be told apart or mentioned by an agent or a chat bot.
- **Breaking:** None. `handle` is a new field in `Profile`, `Session.user` and a team's members.
- **Upgrade:** Migration `user_handles` (all three dialects). Accounts from before it get their handle at the server's next start, before it serves.
- **Refs:** `docs/adr/0083-an-account-has-a-handle.md`, `server/internal/db/handles.go`

## 2026-12-02 — The phone app's token acts for its person

- **What:** A hand-off code sent back to the app (`dshteamwork://sign-in`), and the Bearer it is traded for, carry `client: "app"` inside the sealed token. The knowledge routes treat a Bearer as an agent's unless it is the app's, so the app comments and decides proposals as its person; the plugin's and a computer's token stay an agent's.
- **Why:** Every Bearer counted as an agent, so the phone's comments were refused and its proposals never offered a decision.
- **Breaking:** None for the plugin. An app token issued before this stays an agent's until the app signs in again.
- **Upgrade:** Nothing; the app's next sign-in gets the new token.
- **Refs:** `docs/adr/0084-the-apps-token-acts-for-its-person.md`, `server/internal/auth/auth.go`.

## 2026-12-02 — The knowledge tree shows each document's icon

- **What:** `knowledge_documents` gains `icon`, the current version's front matter `icon`, written with every version. The tree, a document and a folder's rows carry it as `icon`, and the console's document list shows it in place of the plain page mark.
- **Why:** A page's icon should identify it in the list as well as on the page, and reading every document's text to list a tree would not scale.
- **Breaking:** None. `icon` is a new field in `KnowledgeDocumentSummary`, `KnowledgeDocument` and `KnowledgeRow`.
- **Upgrade:** Migration `knowledge_document_icon` (all three dialects). A document written before it shows its icon in the list from its next version.
- **Refs:** `docs/tech/knowledge.md`, `server/internal/knowledge/documents.go`

## 2026-12-01 — A knowledge page's top is lighter, with an icon and a cover

- **What:** A knowledge document's properties are one row of chips under the title, each opening to change it, with unset ones behind **Add a property**; a conflict is one quiet line that can also discard the person's change. A document takes an icon and a cover, as in Notion: front matter `icon` (one of Teamwork's 24 drawn icons, `tw:{id}`, in the preset avatars' style, or any emoji) and `cover` (one of Teamwork's 6 quiet drawn backdrops, `tw:{id}`, or an attached image), set from above the title. The cover is a band under the page's header across its whole width, behind the icon and the title, which stand on it (in ink on a light cover, in white on a dark one), with the properties under it; it moves neither the title nor the text. The icon sits left of the title.
- **Why:** Four rows of properties and a boxed notice pushed the text below the fold.
- **Breaking:** None. Two front matter keys are added; readers that do not know them leave them as written.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/knowledge.md`, "Format" and "Editing in place".

## 2026-12-01 — Link documents and artifacts as you write

- **What:** Editing a knowledge document, `[[` lists the documents the reader reads and `#` after a title its headings, inserting `[[Title]]` or `[[Title#Heading]]`; a pasted console address of a document becomes a link to it and of an artifact its card; resting on a link to another document shows a card with where it is, when it changed and its summary or opening words. An artifact can be inserted as a card (`![[artifact:…]]`), as a preview of the page itself (`![[artifact:…|preview]]`, a new form that a reader not knowing it takes for the card), or as a link in the line (`[[artifact:…]]`, which an unembedded one now draws as).
- **Why:** A link had to be typed by its exact title, and nothing showed where it led before opening it.
- **Breaking:** None. `[[artifact:…]]` without `!` was drawn as a card and is now a link in the line.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/knowledge.md`, "Editing in place".

## 2026-12-01 — Format, turn and move knowledge blocks in place

- **What:** Editing a knowledge document, selected words get a bar (block type, bold, italic, strikethrough, code, link with Ctrl+K, comment), and the block under the pointer a handle: `+` adds a line with the `/` menu, `⋮⋮` drags the block or turns it into another kind, duplicates or deletes it, or copies a heading's link. An empty line says what can be typed on it. Drafts are kept per tab, so two tabs on one document never take each other's text.
- **Why:** Formatting and arranging blocks needed Markdown by hand; and in testing, a second tab on the same document picked up the first tab's draft.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/knowledge.md`, "Editing in place".

## 2026-12-01 — Knowledge documents are edited in place

- **What:** An editor opens a document already editable: the title renames where it stands, properties are a list edited in place, a task's box ticks in the text, and the header says whether the text is saved. A change is kept as a draft in the browser (`localStorage`, one per tab) a moment after each keystroke and saved as a version, noted "Edited", once the text rests for a minute, the tab is hidden, the page is left or Ctrl+S asks; a draft left by a closed tab opens again. An opening `# Title` that repeats the title is shown once, as the title. Readers still press **Edit** and send a proposal.
- **Why:** Editing was a mode behind a button, a form and a note dialog, where Notion, Feishu and Yuque let the page itself be written in.
- **Breaking:** None. The stored text and the API are unchanged; a version now covers a round of editing rather than a press of Save.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/knowledge.md`, "A document's page" and "Editing in place".

## 2026-12-01 — Knowledge reads as a workspace page

- **What:** The Knowledge home has no tree column; a space's column is headed as DSH's session column (its name and who reads it, Proposals, Mentions and settings as buttons, **New document**, a Documents row whose search button opens the find box). A document has a pinned header with its path, version line and compact actions; its outline marks the section being read; and a heading offers a link to itself.
- **Why:** The pages read as a form: a duplicated column on the home, a crowded column header, and a document without layers or anything to do but open the editor.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/knowledge.md`, "The console" and "Reading a document".

## 2026-12-01 — A session's steps and widths follow DSH's

- **What:** The web console draws a reply's steps as DSH does: folded under "Ran N steps"; open, one line per action with its icon, a verb and the agent's own description of the call, opening to the command, file and output, with no status when it went well. A tool call keeps its `description` beside `summary` in `packages/relay-client`. The task Dock and the goal now keep the text column's width, and the composer reaches 16px past it on a wide column and keeps the text's width on a narrow one, as with the sidebar open; they had resolved their width against the window, not the column.
- **Why:** Steps read as raw tool names, exit codes and whole commands, and the composer and docks stood two steps wider than the text.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/relay.md`, "My DSH in the web console".

## 2026-12-01 — A team's default workspace shows its folder name in a new session

- **What:** In the web console's new session, a team's default workspace reads `Team · folder` (the first-use folder as the localized "Default workspace") instead of `Default from Team: <absolute path>`, as the phone app shows it.
- **Why:** The absolute path filled the chip and said less than the folder name.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`

## 2026-12-01 — A team's admin reads every artifact

- **What:** The team's admins read every artifact of the team, private ones included: the detail lists its versions and a view address is minted for them. Adding a version still follows the sharing, and an admin still only narrows it. The console drops the "managed but hidden" notice and the line under **Whole team**; the share dialog's **Only me** says admins can open it.
- **Why:** An admin is a member of the team, and deciding to restrict or delete a page they could not open was deciding blind (ADR 0082).
- **Breaking:** A page a member kept private is now readable by the team's admins. The hosted privacy policy changes with it.
- **Upgrade:** Nothing.
- **Refs:** ADR 0082, `docs/tech/artifacts.md`, "Terms".

## 2026-12-01 — Artifact tabs count what they hold

- **What:** `GET …/artifacts` answers `counts` (`mine`, `shared`, and `all`, null for a member), and each tab shows its count. The admin's **All** tab is now **Whole team**, with a line saying rows not shared with them can be governed, not opened. The empty list's sample is drawn at a window's width and scaled to fit, and shows its words instead of message keys.
- **Why:** "All" read as "everything I can see", a tab gave no sense of what was in it, and the sample showed a sliver of a page with untranslated keys.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/artifacts.md`, "The lists" and "The clients".

## 2026-12-01 — An editor's agent may write a document directly

- **What:** Knowledge spaces gain `owner_id` and `edits` (`direct` | `review`; migration `knowledge_space_owner_and_edits`). In a `direct` space, the default for a new one, an editor's agent's proposal on the current version is saved at once as an accepted proposal; the space's owner sees it on the Knowledge home for 14 days with **Undo**. `PATCH …/knowledge/spaces/{id}` takes `ownerId` (one who edits it, else `knowledge_owner_not_editor`) and `edits`; the tree's spaces carry both. Space settings choose the owner and **Saved directly** or **Reviewed first**.
- **Why:** Every agent edit waited on an editor, mostly the editor whose own agent wrote it (ADR 0081).
- **Breaking:** None for existing spaces, which the migration sets to `review` with their creator as owner. A plugin before the release alongside tells its member "proposed" for a change that was saved.
- **Upgrade:** The binary applies the migration. Release the plugin with the server.
- **Refs:** ADR 0081, `docs/tech/knowledge.md` ("Rules")

## 2026-12-01 — Knowledge opens on what moved and what waits

- **What:** `GET /api/teams/{teamId}/knowledge/changes` lists the newest versions (at most 30) of the documents the caller reads. The console's Knowledge home now has a search over every readable document, what waits on the reader (proposals to decide, documents mentioning them), those changes by day, each opening its difference, and the spaces. An empty space offers its editors a first document in one of four shapes, or blank, with a guide to the space beside it, written from the console's own words.
- **Why:** The home was a grid of space cards with counts; it did not answer what a reader should look at, and a new space started as a blank page.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `docs/tech/knowledge.md` ("Architecture"), `api/openapi.yaml`

## 2026-12-01 — A suggested change reads in the text

- **What:** Deciding a knowledge proposal shows its change in the text by default, the words that went struck and those that came underlined (`diffInline`, `diffWords` in `@dsh-teamwork/shared/knowledge-diff`), with **Line by line** beside it, and a rail with who proposed it, the reason and, for your own, the session that made it. A document says above its text when a proposal on it is pending, sets its summary apart, and shows an outline of its headings. The Chinese console calls the module "knowledge base" and a proposal a "suggested change", as the phone app will.
- **Why:** Reviewing an agent's proposal read like a code review; a reader wants to see what the sentence now says.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `docs/tech/knowledge.md` ("Architecture")

## 2026-12-01 — An artifact opens on a stage of its own

- **What:** The console's Artifacts screen is a list (hairline rows, a title filter, **Show more** past 50) and each artifact opens full width at `/teams/{teamId}/artifacts/{id}`, with a rail saying whose agent made the version, on which computer and what it changed, every version with **Side by side**, and who can read it. On the reader's own version, **Change it in its session** opens the session that made it. An empty **Mine** suggests requests to copy and shows a sample. The column beside a conversation keeps the compact viewer and gains **Open in Artifacts**.
- **Why:** The screen read as a file manager; people come to it to look at what their team made and to have it changed.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `docs/tech/artifacts.md` ("The clients")

## 2026-11-30 — A team model has a readable id

- **What:** Every team model has a `model_id`, what DSH, session logs and usage tools call it and what the gateway takes as `model`: the upstream model's own name (`deepseek-v4-pro`; the last path segment of `data.model`, other characters turned into `-`, at most 64), `-2` and on after one the team already has, unique per team. An admin sees it under the model's name and changes it in **Edit**; another model holding it is `409 model_id_taken`. `GET /api/configs` and the config routes carry `modelId`, and a config write may send it. The gateway moves to `POST /api/llm/teams/{teamId}/chat/completions` and finds the model by its id in that team; `POST /api/llm/chat/completions` is gone. Usage still records the configuration id.
- **Why:** DSH named a team model by its configuration's random id, so third-party usage tools showed `PaHrzJ0As…` for every team model and could match no price (ADR 0080).
- **Breaking:** A plugin older than the one released alongside calls the removed route and must be updated. Sessions saved under a team model's configuration id ask for a model again, once.
- **Upgrade:** The migration `team_model_ids` adds the column and its unique index; at the next start the binary gives every model without one its id from its upstream model, oldest first, and logs how many.
- **Refs:** ADR 0080, `server/internal/wire/team.go` (`ModelIDOf`), `server/internal/team/configs.go`, `server/internal/gateway/gateway.go`, `apps/web/src/pages/team/models.tsx`, `docs/tech/architecture.md`, the `/docs` admins page.

## 2026-11-30 — A preset names no model

- **What:** A team preset composes its prompt, tools and plugins and names no model, as DSH's own agent presets do. `PresetData` loses `inheritModel`, `modelConfigId`, `provider`, `model`, `contextWindow` and `maxTokens`, and a write that sends one is refused. The gateway (`POST /api/llm/chat/completions`) and the model rate routes accept a team model's id only; a preset's id is refused like a missing one. The preset editor has no model field, a preset's details no model row, and the models page no "Used by presets" column; `model_in_use` and `rate_model_required` are gone, and a provider is in use only by a team model. `usage_requests.submitted_config_id` is dropped.
- **Why:** Choosing a preset selected the preset's own random id as the session's model, so a session started from one reported that id to usage tools, and a Teamwork preset behaved unlike every other preset in DSH (ADR 0079).
- **Breaking:** A plugin older than the one that ships alongside this still selects a preset's id as the model, and the gateway now refuses it: members choose a team model in the session, or update the plugin. A preset file exported with a model field is refused on import. The platform's usage no longer records which preset a call came through.
- **Upgrade:** The migration `presets_name_no_model` drops `usage_requests.submitted_config_id` and strips the six fields from every preset, revision and pending proposal; the binary applies it at start.
- **Refs:** ADR 0079 (supersedes ADR 0029's model choice), `server/internal/wire/team.go`, `server/internal/gateway/gateway.go`, `apps/web/src/pages/team/presets.tsx`, `docs/tech/architecture.md`, `docs/tech/shared-resources.md`, the `/docs` admins and members pages.

## 2026-11-30 — Team management's toggle shows Alt+M again

- **What:** The Team management toggle at the foot of a team's sidebar shows its shortcut, **Alt+M** (**Option+M** on a Mac), as a muted key cap again, folded or open; it had moved into the tooltip only.
- **Why:** Admins lost sight of the shortcut once it was only in a tooltip; a muted key cap keeps it in view without bringing back the folded row's weight.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `docs/design.md`.

## 2026-11-30 — Everyone enters a team on its home

- **What:** Opening a team (`/teams/{teamId}`: its card on the teams page, the account page's list, the return after a first password) opens the Workspace's **Home** for an admin as for a member; before, an admin landed on the team overview. A team just created still opens on its overview, to be set up. The overview stays the first page of Team management.
- **Why:** An admin is also a member who works in the team, and the same click should open the same place for everyone; Team management's folded row already carries the amber dot when something waits (ADR 0078).
- **Breaking:** None; a bookmark to `/teams/{teamId}` opens the home for an admin now.
- **Upgrade:** Nothing.
- **Refs:** ADR 0078, `apps/web/src/pages/team/layout.tsx`, `apps/web/src/pages/teams.tsx`, the `/docs` admins page.

## 2026-11-30 — Team management holds what reaches others

- **What:** Presets and plugins is two pages. The Workspace page (`/teams/{teamId}/presets`) is the same for an admin as for a member: add, update, pin, remove, and share and withdraw your own; an admin's new preset there is theirs, not the team's. Team management's new **Presets and plugins** (`/teams/{teamId}/assets`) recommends, moves a recommendation, renames it for the team, stops it, withdraws any item, and makes, edits and deletes the team's own presets and npm plugins, with filters for what is behind, the team's own, recommended, shared and withdrawn, and the version history in its header; the team overview's resource counts open it. Team management's sidebar groups become the overview, **Team resources** (models, presets and plugins), **Members**, **Spend** (team usage, budgets) and **Team settings** (`/teams/{teamId}/settings`), where **Delete team** moves from the foot of Members; a group of one page has no title. The Workspace's "Models and usage" is renamed **My usage** and the admin's "Usage" **Team usage**. An edition's `TeamPage.group` is `work`, `resources`, `members`, `spend` or `settings` (was `work`, `assets` or `people`).
- **Why:** An admin managed what reaches everyone's DSH from a Workspace page that changed with the reader's role, and the version history had no entry; each part of the console now has one audience (ADR 0077).
- **Breaking:** An edition naming `group: 'people'` or `'assets'` no longer type-checks: name `members`, `spend` or `resources`. The API is unchanged.
- **Upgrade:** Nothing.
- **Refs:** ADR 0077, `apps/web/src/pages/team/assets.tsx`, `apps/web/src/pages/team/library.tsx`, `apps/web/src/pages/team/settings.tsx`, `apps/web/src/components/team/console-shell.tsx`, `apps/web/src/lib/edition.ts`, `docs/design.md`, `docs/tech/shared-resources.md`, the `/docs` admins and members pages.

## 2026-11-30 — Team management is open on its own pages and quiet elsewhere

- **What:** In a team's console, the admin's Team management opens whenever the page is one of its own (the overview an admin lands on, models, members, usage, budgets, the version history and an edition's management pages), with that page marked, and folds again on a Workspace page. Folded, it is one plain row below a rule, with no navy, shadow or key cap; open, it is the navy sheet. Alt+M moves from the row into its tooltip. The toggle and Alt+M still fold and open it.
- **Why:** It used to start folded on its own pages too, so an admin on the team overview saw no entry marked; and folded, its navy strip outweighed the page the admin was working on. The navy now only says "you are in Team management".
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `docs/design.md`.

## 2026-11-30 — The admin's Usage page opens on a dashboard

- **What:** Usage starts with the period at a glance for the period and member chosen: the team budget's open windows (used, left, when they reset), the totals, each day's points, and two rankings, by member (each against their own points limits) and by model. `GET /api/teams/{teamId}/usage/stats` answers `members`, what each member spent, most points first; a member's own read lists only them. The call list follows, unchanged.
- **Why:** The admin's question is "who and what spent the budget this month", which a flat call list could only answer by exporting it.
- **Breaking:** None: `members` is a new field.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/usage.tsx`, `apps/web/src/pages/team/usage.test.tsx`, `server/internal/usage/stats.go`, `docs/tech/usage-budgets.md`.

## 2026-11-30 — New-session Hero matches each DSH and composer keeps its gutters

- **What:** The new-session Hero uses the sidebar's Laptop or Cloud icon, the DSH host name and an independent subtitle, with 32–40px before the workspace controls. The composer now extends 16px per side only when the conversation container is at least 1024px wide, preserving left/right space when the right sidebar is open.
- **Why:** My DSH and Cloud DSH should share the same recognizable identity and clear composer spacing instead of a generic icon, repeated title and squeezed input card.
- **Breaking:** None; session creation and all selectors are unchanged.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/dsh-session-list.test.tsx`.

## 2026-11-30 — Teamwork manages local presets like local plugins

- **What:** The panel's Presets tab lists user-authored native presets, excluding DSH built-ins and synchronized team presets. Persona-only presets can be shared after an exact preview; custom compositions retain their conversion diagnostic. Plugins installed from Teamwork's verified archive cache show their source and no longer offer publication back to the team.
- **Why:** Presets and plugins now have consistent local management without duplicate share actions or silently dropping custom preset capabilities.
- **Breaking:** None. Native presets and DSH's preset registry are unchanged.
- **Upgrade:** Update the companion plugin when its next release ships and deploy the Web console's updated documentation. No server migration.
- **Refs:** [Shared resources](docs/tech/shared-resources.md), `dsh-teamwork` `src/index.ts`, `src/panel.ts`, `src/web/TeamworkPanel.tsx` and `src/assistant-tools.ts`.

## 2026-11-30 — Conversation composer stays pinned outside the scrollport

- **What:** The conversation now uses a fixed Header, an independent message scrollport that fills the remaining height, and a separate composer footer outside that scrollport. Back-to-bottom and Turn-rail positioning use the remaining message band directly.
- **Why:** Mixing the sticky composer and transcript in one scroll container broke mouse-wheel and trackpad scrolling and let the composer move with the page.
- **Breaking:** None; sending, attachments, draft persistence and tail following are unchanged.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/session-scroll.ts`, `apps/web/src/globals.css`.

## 2026-11-30 — Session headers keep workspace metadata on a second row

- **What:** The session title and actions stay on the first row, with the registered workspace and localized Agent preset on the second. The Work details mode selector, its state, stored preference and Standard/Verbose/Final-answer choices are removed; completed work always uses the standard folding behavior.
- **Why:** The header only needs session identity and navigation, not a display-mode control.
- **Breaking:** Verbose and Final-answer modes and the `dsh-teamwork:work-mode` preference are removed; the ordinary Standard mode remains unchanged.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/session-work.tsx`.

## 2026-11-30 — Web sessions keep only the Chat view

- **What:** The Trajectory tab, event ledger, view preference and dedicated messages are removed. The session header keeps its full-width 76px layout, normal conversation, Work details and Turn navigation; the Teamwork plugin has no Trajectory code to remove.
- **Why:** The product only needs the normal conversation, not a second activity-inspection mode.
- **Breaking:** The Trajectory view and `dsh-teamwork:session-view` preference are no longer used; existing Sessions and message history are unchanged.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/messages/en.json`, `apps/web/src/messages/zh-CN.json`.

## 2026-11-30 — Usage exceptions settle automatically without team review

- **What:** Interrupted responses with valid supplier Token reports now settle as automatic estimates. Missing or invalid reports use a conservative local estimate from the actual request JSON and received output text, reasoning and tool arguments, without retaining conversation content. Estimates settle team budgets and edition funding atomically. Team usage-resolution routes, controls, summary queues and overrun suspensions are removed; only records with no usable evidence remain pending, visible to operators rather than team admins.
- **Why:** Routine LLM serving exceptions created more reconciliation work than team admins could reasonably perform and retained budget holds even when the gateway had enough evidence to meter the call.
- **Breaking:** `POST /api/teams/{teamId}/usage/{requestId}/resolve` and the TeamSummary `unresolved` and `overruns` fields are removed. Team usage lists, statistics, summaries and exports omit pending and legacy unpriced records. Overrun signals no longer suspend a route. Local estimates can differ from supplier tokenization and are labelled as estimates.
- **Upgrade:** Deploy the server and Web console together. No migration. Maintenance automatically recovers legacy pending rows that already contain supplier tokens; records without evidence stay operator-only. The management report names the signal `budgetOverruns` instead of `budgetSuspensions`.
- **Refs:** [ADR 0076](docs/adr/0076-usage-exceptions-settle-automatically.md), [Usage points and budgets](docs/tech/usage-budgets.md), `server/internal/usage/observe.go`, `server/internal/usage/settlement.go`, `apps/web/src/pages/team/usage.tsx`.

## 2026-11-30 — Web sessions gain native conversation views and navigation

- **What:** The Web conversation now has a full-width 76px header, an adaptive independent scrollport, tail following, Back to bottom, older-page anchoring and a Turn rail with previews. Chat adds message copy/time actions, continuation after failure, code copying, image previews and standard work folding. Workspace and agent-preset labels use registered workspace titles and localized native preset names; a new session can choose any synced team's default workspace, which also selects that team for creation and clears a manually requested Workspace. The composer keeps per-Session drafts, grows to 14 lines, accepts pasted/dropped files, supports double-Escape stop and offers Queue or Steer delivery while running, including attachments.
- **Why:** The session page previously covered the basic message loop but lacked the native reading, recovery, navigation and running-input workflows that make a long DSH session practical.
- **Breaking:** None; ordinary prompts still queue by default, and earlier plugin and mobile callers keep their existing request shape.
- **Upgrade:** Deploy the Web console; the existing plugin bridge already forwards Queue/Steer modes, so no server migration or plugin change is required.
- **Refs:** [Relay and pairing](docs/tech/relay.md), `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/session-scroll.ts`, `apps/web/src/pages/team/session-turn-rail.tsx`, `packages/relay-client/src/types.ts`.

## 2026-11-30 — Presets publish safely from any signed-in session

- **What:** The plugin prepares persona-only native presets without dropping custom plugin behavior and publishes complete presets from any signed-in session, using membership-checked team selection and host approval. Publication returns the version and console link and attempts sync, reporting sync failure separately. The console exports portable preset JSON, opens imports in the complete editor and retains server field issues for correction.
- **Why:** A standard session previously had no safe preset-publication path, which encouraged manual JSON conversion and direct API calls with the local token; the console had import without a matching export or a way to fix every field.
- **Breaking:** None. Management tools stay bound to the active team, and publication still requires host approval and server authorization.
- **Upgrade:** Deploy the Web console and update the companion plugin when its next release ships; no server migration.
- **Refs:** [Shared resources](docs/tech/shared-resources.md), `apps/web/src/pages/team/library-upload.tsx`, `apps/web/src/pages/team/presets.tsx`, `dsh-teamwork` `src/assistant-tools.ts` and `src/index.ts`.

## 2026-11-30 — Management adds language settings and a clearer profile footer

- **What:** System now offers the current administrator English or Simplified Chinese through the existing locale API, writing both the account profile and browser cookie before reload. The shared sidebar places theme selection above the profile divider on desktop and in the mobile drawer.
- **Why:** Operators can change console language without editing a profile or browser settings, while theme controls no longer sit inside the account/sign-out row.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/manage/src/pages/system.tsx`, `apps/manage/src/components/layout/sidebar.tsx`, `server/internal/httpapi/locale.go`.

## 2026-11-30 — Management navigation supports edition task groups

- **What:** Editions add whole navigation groups before System rather than flat items under Customers. Saved-view links keep their active state and can preserve selected query filters such as an operations date range.
- **Why:** A management console can expose operational views without duplicating them as in-page tabs or mixing every module into one flat list.
- **Breaking:** None; the shared mount and its edition caller change together.
- **Upgrade:** Nothing.
- **Refs:** `apps/manage/src/components/layout/nav.ts`, `apps/manage/src/app.tsx`.

## 2026-11-30 — Community management includes operational reports

- **What:** The community console has Overview, DSH and Tokens views with shared visual components, bilingual navigation and standard 7/14/30/60-day ranges. Read-only routes provide account/team/model activity, daily and per-model token facts, and personal-DSH presence/activity/versions. An edition can replace a shared operation to add aggregate fields without a duplicate route.
- **Why:** Self-hosted operators need adoption, model scale and device health, while commercial, Cloud, hosted-search and mobile-installation reporting remain edition-specific.
- **Breaking:** None.
- **Upgrade:** Restart the server; no migration or new variable.
- **Refs:** `server/manage/operations.go`, `apps/manage/src/pages/metrics.tsx`, `docs/tech/system-management.md`.

## 2026-11-29 — Team card shortcuts stay inside their rounded border

- **What:** The `/teams` card clips its shortcut navigation to the card's rounded border, keeping hover backgrounds inside the bottom corners.
- **Why:** Hover backgrounds previously painted beyond the card's bottom border corners.
- **Breaking:** None.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/teams.tsx`.

## 2026-11-29 — Local plugins can be shared from the Teamwork panel

- **What:** The Teamwork panel lists readable profile-installed plugins and offers Share to Teamwork, with an exact local archive preview, one publication confirmation and a post-publication sync attempt. Local packing uses npm packlist semantics in process rather than an npm subprocess. The Web upload dialog preserves descriptions on updates, supports admin updates to team-owned private plugins, retains an uploaded archive for publication retries, reports inspection/upload/publication stages and names local archive failures. Assistant publication now reports whether its sync succeeded.
- **Why:** Sharing an installed plugin no longer depends on entering a team assistant session or finding npm and spawning it under a Desktop sandbox, and update failures no longer erase metadata or repeat an upload.
- **Breaking:** None. Publication still never installs a plugin on another computer.
- **Upgrade:** Deploy the Web console and update the companion plugin when its next release ships. The plugin installs its new pinned packlist dependencies; no server migration.
- **Refs:** [Shared resources](docs/tech/shared-resources.md), `apps/web/src/pages/team/library-upload.tsx`, `apps/web/src/lib/plugin-archive.ts`, `dsh-teamwork` `src/local-share.ts`, `src/panel.ts`, `src/index.ts` and `src/web/TeamworkPanel.tsx`.

## 2026-11-29 — The dev command composes the edition management console

- **What:** `pnpm dev` selects the outermost management app through the workspace dependency graph in every role and supplies its local base: `/manage/` for combined/user development and `/` for `SERVICE_ROLE=manage`. An edition's management frontend, Go role and mount path can therefore agree.
- **Why:** A closed operator frontend previously ran the shared console even when the server was started in management mode.
- **Breaking:** None.
- **Upgrade:** Nothing; restart the development command.
- **Refs:** `scripts/dev.mjs`.

## 2026-11-29 — Model output capability is not a request default

- **What:** A synced model's `maxTokens` now only sizes its output capability and validates an explicit request cap. The Teamwork plugin no longer makes it DSH's request default, and the gateway and usage bounds leave an omitted cap off the upstream body. Budgeted and funded calls reserve the route's full output capability when uncapped, or the explicit lower cap when present.
- **Why:** Treating a catalogue value such as a 1,048,576-token output capability as the request default reserved the whole context window for output, so DSH's model-switch compaction rejected the route before making a request.
- **Breaking:** Calls that relied on an implicit output cap now use the provider's default; set `max_tokens` explicitly to retain a particular cap. An uncapped budgeted or funded call may reserve more than the old implicit 8,192 tokens.
- **Upgrade:** Deploy the server and update the companion plugin together. No data migration; temporary catalogue output reductions can be restored to the provider's real capability after both sides are updated.
- **Refs:** [ADR 0075](docs/adr/0075-output-capability-is-not-a-request-default.md), `server/internal/gateway/gateway.go`, `server/internal/usage/provider.go`, `dsh-teamwork` `src/platform-models.ts`.

## 2026-11-29 — Aggregate relay presence, daily host activity and token reports

- **What:** The relay persists an expiring host-presence lease and one versioned activity row per host/UTC day, with a collection start marker and 93-day identifiable history. New open Host capabilities return aggregate personal-DSH reports and daily/route/model token reports without exposing open tables or individual identities; existing admin responses are unchanged.
- **Why:** An isolated management process can report live and historical device operations without reading process-local sockets, and an edition can build token trends without one request per day.
- **Breaking:** None.
- **Upgrade:** The binary applies the relay activity migration on SQLite, Postgres and MySQL. Daily activity starts at deployment; earlier activity is reported as not collected. Connected hosts add one presence write per keepalive interval.
- **Refs:** [ADR 0074](docs/adr/0074-relay-presence-and-daily-host-activity.md), `server/relay/activity.go`, `server/manage/token_report.go`, `server/manage/dsh_report.go`.

## 2026-11-29 — Session search stays open after its opening click

- **What:** The expanding Session search suppresses outside-click handling for 300ms after its trigger opens, as native DSH does; later outside clicks still close an empty search. A regression test covers both the trailing event and normal close.
- **Why:** The opening click could finish its native event path at document after the trigger had been replaced, immediately closing the input and looking like a no-op.
- **Breaking:** None.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/dsh-session-list.test.tsx`.

## 2026-11-29 — Workspace new-session actions reveal on hover

- **What:** Workspace rows now carry the group marker used by the Session action stylesheet, so the trailing new-session button actually appears on hover and keyboard focus; a component test pins the marker.
- **Why:** The action and its workspaceId flow shipped, but the row only matched the folder's named hover group, leaving the button hidden on desktop.
- **Breaking:** None.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/dsh-session-list.test.tsx`.

## 2026-11-29 — Workspace rows open new Sessions

- **What:** Every real Workspace in My DSH and Cloud DSH has a trailing new-session action. It opens a draft addressed by native `workspaceId`, preserving preset, model, permission and attachment choices; an explicit directory choice overrides it, and Ungrouped has no action.
- **Why:** Starting beside an existing Workspace should not silently use the team's default directory or create an empty Session before the member is ready.
- **Breaking:** None.
- **Upgrade:** Deploy the Web console; the existing plugin and Cloud session/create forwarding carry the native id unchanged.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `packages/relay-client/src/dsh-sessions.ts`, `packages/relay-client/src/session-config.ts`.

## 2026-11-29 — The Web Session column no longer collapses

- **What:** The desktop Session column keeps its fixed 280px width; its top-right collapse button, 56px rail, automatic folding and rail-only actions are removed. Workspace folds and the narrow-screen modal drawer remain.
- **Why:** The page should keep its sessions visible rather than adding a second collapsible navigation surface.
- **Breaking:** None.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/dsh-session-list.test.tsx`.

## 2026-11-29 — The Web composer follows native horizontal clearance

- **What:** On desktop the My DSH and Cloud DSH composer extends 16px beyond the conversation's text column on each side, matching native ConversationRoot's content-width-plus-32px rule; narrow screens retain the page gutter.
- **Why:** The Web input card was aligned to the ordinary content width instead of native DSH's slightly wider composer.
- **Breaking:** None.
- **Upgrade:** Deploy the Web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/dsh-session-list.test.tsx`.

## 2026-11-29 — The Web session browser follows native DSH

- **What:** My DSH and Cloud DSH now use native recency by default (migrating the old saved default), persistent Workspace folds, child-before-parent trees, five-row attention-aware watermarks, native row geometry and compact statuses, expandable title/Workspace/id search with debounced native content hits, search-result reveal, right-click and quick actions, modal rename, a desktop rail and an accessible phone drawer. The relay client follows `workspace/follow`, including empty Workspaces and live pin/archive changes, and the plugin admits that stream plus validated `session/search`; older plugins retain list-mark and local-search fallbacks.
- **Why:** The Web list had similar controls but differed from native DSH in ordering, grouping, search, status presentation and everyday actions.
- **Breaking:** None; the open archived Session remains readable, and running Sessions still must stop before archive.
- **Upgrade:** Deploy the Web console and update the companion plugin when its next release ships. Older plugins keep reduced search and Workspace behavior.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/dsh-session-list.test.tsx`, `packages/relay-client/src/session-view.ts`, `packages/relay-client/src/dsh-sessions.ts`, `docs/tech/relay.md`, `dsh-teamwork` `src/bridge.ts`.

## 2026-11-29 — The console marks background session completions unread

- **What:** My DSH watches the running states this browser actually observed and draws native DSH's green completion dot when a background session becomes idle. The currently open session never gains one; opening a row acknowledges it, and a new run or removed session clears it. Initial list loads do not mark historical idle sessions.
- **Why:** A member can notice an agent's finished work before opening its session, with the same meaning as native DSH rather than confusing completion with Running or waiting for approval.
- **Breaking:** None; the reminder is local to the browser and is not persisted or synchronized.
- **Upgrade:** Deploy the web console; no server or plugin change.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/pages/team/my-dsh.tsx`, `apps/web/src/pages/team/session-completion.ts`.

## 2026-11-28 — Conversation messages retain their event time

- **What:** User and assistant `ConversationItem`s carry their durable DSH event time as an optional ISO `createdAt`, through live events, history pages and assistant display rows.
- **Why:** Clients can show when a message was actually sent or answered rather than when it happened to be opened.
- **Breaking:** None; older records and streaming drafts without a time omit the field.
- **Upgrade:** Nothing beyond deploying clients that use the field.
- **Refs:** `packages/relay-client/src/types.ts`, `packages/relay-client/src/dsh.ts`, `packages/relay-client/src/conversation.ts`, [Relay and pairing](docs/tech/relay.md).

## 2026-11-28 — DSH message attachments can be read remotely

- **What:** The shared session model retains complete image references, and `readAttachment` reassembles verified 128 KiB ranges from the plugin's new session-admitted `teamwork/readAttachment` call. The web console draws images inline, opens text, PDF and workbook attachments, and downloads any readable file; the companion phone app follows the same contract.
- **Why:** Attachments uploaded in desktop DSH previously appeared only as a name and size, with no way to see their content away from the computer.
- **Breaking:** None; a computer with an older plugin tells the member to update it. Reads are limited to 16 MiB.
- **Upgrade:** Deploy the web console and update the companion plugin on each computer when its next release ships.
- **Refs:** `packages/relay-client/src/dsh.ts`, `packages/relay-client/src/dsh-sessions.ts`, `apps/web/src/pages/team/session-attachments.tsx`, `docs/tech/relay.md`, `dsh-teamwork` `src/phone-files.ts`.

## 2026-11-28 — The console manages the session's native goal

- **What:** A followed session carries DSH's `goal` projection, whole goal mutations, admitted rounds and exact-revision process-local activation. The web console draws the native goal Dock after Tasks and supports inline objective editing, clear, pause and resume through CAS-protected Goal Remote calls.
- **Why:** Members can see and control a long-running goal without returning to the desktop or mistaking a durable active phase for armed continuation.
- **Breaking:** None; a DSH or plugin without Goal support leaves activation unknown and can refuse the actions.
- **Upgrade:** Deploy the web console; the companion plugin Goal calls ship with its next release.
- **Refs:** `packages/relay-client/src/goal.ts`, `packages/relay-client/src/dsh-sessions.ts`, `apps/web/src/pages/team/dsh-goal.tsx`, `docs/tech/relay.md`, `dsh-teamwork` `src/bridge.ts`.

## 2026-11-28 — The console shows the agent's current task list

- **What:** A followed session carries DSH's native `todos` projection and live `todo/write` replacements in `SessionState`. The web console draws the same read-only, collapsible task Dock as native DSH above the composer, clears it at the next turn and keeps it through completion and history paging. Snapshot fitting preserves task strings while shortening transcript content.
- **Why:** A member can follow the agent's plan and progress from My DSH without reconstructing state from tool cards or opening the desktop.
- **Breaking:** None; a DSH without the projection shows no Dock.
- **Upgrade:** Deploy the web console; the companion plugin transport update ships with its next release.
- **Refs:** `packages/relay-client/src/dsh.ts`, `packages/relay-client/src/types.ts`, `apps/web/src/pages/team/dsh-todos.tsx`, `docs/tech/relay.md`, `dsh-teamwork` `src/bridge.ts`.

## 2026-11-28 — The demo notice shares the team list's read

- **What:** The teams-page notice receives the already-loaded team list as a prop instead of issuing a second independent read, so its visibility follows the same load state as the team cards.
- **Why:** Two separate reads let the demo card appear before the team list, or vice versa, depending on which request answered first.
- **Breaking:** None.
- **Upgrade:** Deploy the web console.
- **Refs:** `apps/web/src/pages/teams.tsx`, `apps/web/src/lib/edition.ts`.

## 2026-11-28 — An edition can filter the teams page

- **What:** `mountWeb` accepts a `teamsFilter`, applied only to what the teams page lists. An edition can keep an onboarding team's membership out of the ordinary team cards without changing the underlying membership API.
- **Why:** The public demo is an onboarding entry, not a second team card beside the first-team setup.
- **Breaking:** None; without a filter the list is unchanged.
- **Upgrade:** Deploy the web console.
- **Refs:** `apps/web/src/lib/edition.ts`, `apps/web/src/app.tsx`, `apps/web/src/pages/teams.tsx`.

## 2026-11-28 — Demo guidance sits at the page foot and in the sidebar

- **What:** The edition's teams-page notice now renders after the team list, and the team-page notice slot moved from the content area to above the account row in the sidebar. The teams page's install-hint aside is removed.
- **Why:** Demo guidance should support the team list and the workspace without taking over either page's header.
- **Breaking:** None.
- **Upgrade:** Deploy the web console.
- **Refs:** `apps/web/src/pages/teams.tsx`, `apps/web/src/pages/team/layout.tsx`, `apps/web/src/components/team/console-shell.tsx`.

## 2026-11-28 — Starting a real team leaves the trial team automatically

- **What:** `Host.RegisterAutoLeaveTeam` lets an edition mark its public trial team. Creating or joining any other team removes that person's ordinary membership in the same transaction; joining the trial team itself and system provisioning are excluded. Member-owned trial assets are archived by the same leaving path.
- **Why:** A person who has a real team should not remain in a shared public demo, but the automatic exit must be atomic with the creation or join.
- **Breaking:** None for ordinary teams. Trial members leave automatically when they create or join another team.
- **Upgrade:** Deploy the server; no migration.
- **Refs:** `server/internal/team/team.go`, `server/internal/team/members.go`, `server/internal/team/auto_leave_test.go`.

## 2026-11-28 — Ent generation stays on the declared Go toolchain

- **What:** Both `go:generate` directives pin `GOTOOLCHAIN=go1.26.4`, and the generated Ent mutations use `json.RawMessage` instead of Go 1.27's `encoding/json/jsontext`.
- **Why:** Generating with a newer local Go made Railway's Go 1.26 image fail with `build constraints exclude all Go files`.
- **Breaking:** None.
- **Upgrade:** Rebuild and deploy the server image.
- **Refs:** `server/internal/db/generate.go`, `server/internal/db/ent/mutation.go`.

## 2026-11-27 — The console follows its computers by presence, and native Web keeps tunnels ready

- **What:** The web console's My DSH page and connect card read the computers again when the relay says a computer came or went or a pairing, name or notification of one changed (`presence`), not every ten seconds; the sidebar, on every team page, and a browser that cannot keep a relay key still poll. A followed session in the console applies its live events once a frame (`frameBatch`, now in `packages/relay-client` and shared with the app). Native DSH Web keeps four tunnels asked for ahead once one is used, so a request takes one that already came instead of waiting for the computer to connect a new one.
- **Why:** Every request through native Web waited a trip to the computer and a fresh connection from it before any byte moved, and a page's assets each needed one; the console polled for nothing most of the time and rendered every delta on its own.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/relay/web.go`, `apps/web/src/lib/relay.ts`, `apps/web/src/pages/team/dsh-session.tsx`, `packages/relay-client/src/frame-batch.ts`, `docs/tech/relay.md`

## 2026-11-27 — Records cross the relay as binary, and the phone hears its computers come and go

- **What:** An encryption record is one binary WebSocket message (a kind byte, the pairing id, the channel id, the raw record) that the relay passes on unchanged; a `sealed` JSON frame is ignored. The relay sends a member's phone and browser sockets `presence` when one of their computers connects or leaves, and `RelayClient.watchComputers` reports it, and a socket back from a drop, to a list that reads its computers then instead of on a timer. A client takes a `measure` option, told how long the socket, a channel, a follow's snapshot, each call and a message's first answer took.
- **Why:** Base64 inside JSON cost a third more bytes on every record and a parse and re-marshal at the relay; polling the computers every fifteen seconds asked the relay for nothing most of the time; and the route had no numbers.
- **Breaking:** The relay, the plugin, the web console and the app change together: an end that still sends records as text reaches nobody until it is updated.
- **Upgrade:** Nothing; the plugin's and the app's halves ship with their next releases.
- **Refs:** [ADR 0072](docs/adr/0072-encryption-records-cross-the-relay-as-binary.md), `docs/tech/relay.md`, `server/relay/protocol.go`, `packages/relay-client/src/secure-channel.ts`, `packages/relay-client/src/live.ts`

## 2026-11-27 — A phone reaches its computer in fewer trips

- **What:** A channel between a device and a computer that already trust each other is `pinned`: no commitments, Noise from the first packet, and the device's first call goes with Noise's last message; each end sends once its own key is set. An unlock belongs to the pairing for its fifteen idle minutes, so a reconnect does not ask for the PIN again. The relay answers `ping` with `pong`; the phone, the console and the plugin each ping every fifteen seconds and reconnect when twenty pass with nothing heard, the relay sending its `pong` ahead of frames already queued. The relay writes each socket from its own queue and closes one more than 8 MiB behind with 4408, so a slow device holds up no other. The client asks `GET /api/relay` once per ten minutes, not before every request. A burst of messages is sealed as one record, and a follow's opening snapshot is held to 256 KiB by shortening tool output and then dropping its oldest records, never the newest replies.
- **Why:** Every step was a trip through the relay, which for a phone and a computer in one country may be abroad: opening a channel took four to five of them, every dropped socket asked for the PIN again, a half-open socket stalled calls for twenty seconds, and one slow phone held up its computer's other devices.
- **Breaking:** The relay, the plugin, the console and the app change together. A device without the pinned path still connects to an updated computer; an updated device times out against a computer without it until the plugin is updated.
- **Upgrade:** Nothing; the plugin's and the app's halves ship with their next releases.
- **Refs:** [ADR 0071](docs/adr/0071-devices-that-trust-each-other-reconnect-in-one-trip.md), `docs/tech/relay.md`, `server/relay/relay.go`, `packages/relay-client/src/live.ts`, `packages/relay-client/src/secure-channel.ts`, `dsh-teamwork` `src/phone-security.ts`, `src/bridge.ts`, `src/relay.ts`

## 2026-11-27 — The gateway waits longer for a slow provider

- **What:** The model gateway waits up to 330 seconds for a provider's response headers, up from 120. The DSH plugin's team models time out after 300 seconds without a token, DSH's own default, up from 120.
- **Why:** A provider that answers only once its first token is ready (seen with Kimi on long conversations) could take past two minutes; both sides then gave up at 120 seconds, and DSH showed `pi-ai stream idle timeout after 120000ms`.
- **Breaking:** None.
- **Upgrade:** Nothing; the plugin's half ships with its next release.
- **Refs:** `server/internal/team/network.go`, `dsh-teamwork` `src/platform-models.ts`

## 2026-11-27 — System teams can restore seeded content safely

- **What:** `Host.CreateSystemTeam`, `JoinMember`, `ResetTeamContent` and `EnsureTeamBudget` let an edition provision a sign-in-less team and ordinary members, restore a narrow preset/knowledge/artifact seed, and reconcile a point cap. `teams.content_generation` fences writes admitted before a reset; old commits fail with `team_resetting`. System events let an edition bind models without ordinary acquisition grants. The web console gains optional teams/team notice slots.
- **Why:** A hosted public demo needs a real member experience without deleting its members, models, usage or financial history, and without late writes silently surviving a daily reset.
- **Breaking:** None for existing teams. New writes rejected while an edition resets a team receive 409 `team_resetting`.
- **Upgrade:** Apply the `team_content_generation` migration on SQLite, Postgres and MySQL.
- **Refs:** [ADR 0073](docs/adr/0073-seeded-team-resets-use-content-generations.md), [Architecture](docs/tech/architecture.md), `server/internal/contentfence`, `server/internal/team/reset.go`.

## 2026-11-26 — The sign-in page sets up a fresh instance

- **What:** While no account has a password, the sign-in page shows only a call to create the first account, and `/setup` creates it for whoever arrives first. `POST /api/auth/setup` takes `{email, password}` with no `token`; `setup_link_invalid` is gone, and a second claim is still `setup_closed`. The server's start line names `APP_URL/setup` with no secret. A management process still neither offers nor accepts setup. `pnpm dev` and the pre-push hook read a gitignored root `.env` first, so the test databases `pnpm dev:setup` prints can live there; a variable the shell sets wins.
- **Why:** The deployer opens the instance next to set it up, and finding a token in the server's log was the first chore of every install.
- **Breaking:** A script that posts `token` to `/api/auth/setup` still works (the field is ignored); one that greps the log for `setup?token=` no longer finds it. An instance reachable by others before setup can be claimed by whoever opens it first (ADR 0070).
- **Upgrade:** Nothing.
- **Refs:** [ADR 0070](docs/adr/0070-the-first-visitor-sets-up-the-instance.md), `server/internal/auth/auth.go`, `apps/web/src/pages/sign-in.tsx`, `scripts/dev.mjs`, `.husky/pre-push`

## 2026-11-26 — A simpler home header, and an edition's community

- **What:** The home header keeps only *Community edition* (behind GitHub's mark, to the editions table's open row), the hosted service's page where an edition names one (`HomeWorkspace.cloudLink.nav`), and *Docs*, at the right beside the language, the theme and *Create a team*; the section links and the GitHub button to the plugin repository are gone. An edition may name its user community (`EditionCommunity`, `mountWeb`'s `community`, `HomeWorkspace.community`): a link, or a code to scan in a popover, shown on the home page's first screen in place of *Full install guide*, in its footer and in the footer of `/teams` and `/account`. The open edition names none and keeps the install guide link.
- **Why:** A header with fewer, clearer ways on, and a place for an edition's users to reach its makers.
- **Breaking:** An edition's `HomeWorkspace.cloudLink` now requires `nav`.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/lib/edition.ts`, `apps/web/src/components/community.tsx`, `docs/design.md`.

## 2026-11-25 — Read instance activity by UTC date

- **What:** `GET /api/admin/activity` reports aggregate account, team, and model-call activity. Editions can read the same report through `Host.Activity`.
- **Why:** Give operators production activity counts and editions a reporting boundary for open tables.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** [System management](docs/tech/system-management.md)

## 2026-11-25 — Install a team preset or plugin from the DSH panel

- **What:** `PUT /api/teams/{teamId}/asset-choices/{id}/here` takes `{on}` from a DSH plugin and acts on the computer its sign-in names: on adds an item the member did not have and keeps it off their other computers, or brings one back to this computer; off keeps it off this computer. It answers 409 `host_unknown` before the computer has connected to the relay. The Teamwork plugin's panel lists the team's presets and plugins that do not sync here, with **Install here**, and **Remove from this DSH** on the ones that do.
- **Why:** Members browse and install what the team shares from DSH itself, one computer at a time.
- **Breaking:** None.
- **Upgrade:** Nothing; the panel needs the Teamwork plugin from the same change.
- **Refs:** `docs/tech/shared-resources.md`.

## 2026-11-25 — Keep a preset or plugin off chosen DSHs

- **What:** In Presets and plugins, an item's details list the member's computers (their relay hosts) with a checkbox each; an unchecked computer syncs nothing about that item. `PUT /api/teams/{teamId}/asset-choices/{id}/hosts` takes `{off: [hostId]}`, `GET /asset-choices` adds `off`, and `GET /api/configs` leaves out what the calling computer keeps off, found through the relay host recorded for its plugin sign-in. A computer not known yet gets everything. A row kept off some computers reads "On 2 of 3 DSHs".
- **Why:** Members want a preset or plugin on some of their computers and not others.
- **Breaking:** None.
- **Upgrade:** The server applies the `asset_exclusions` migration.
- **Refs:** `docs/tech/shared-resources.md`, `docs/tech/relay.md`.

## 2026-11-25 — Presets and plugins replace the team toolbox

- **What:** The console's **Presets and plugins** page (`/teams/{teamId}/presets`) replaces the team toolbox and the admin's Presets, Plugins and Review pages; version history opens from it. A member adds an item in one click and follows its latest version, pins one, or removes it, including a team-owned item other than the assistant; an admin recommends a member's item at one version and sees when its author has published past it. `PUT /asset-choices/{id}` takes `{mode: latest | pinned | removed | default, version}` instead of `{version, disabled}`, `GET /asset-choices` adds `users` (members each item reaches), and an author follows their own new item. Catalog search includes descriptions, and document mentions accept names with spaces. The landing page's pricing title no longer reads "Submission history". The landing page's Collaborate section and team diagram describe sharing, recommending and adding instead of submission and review, and the unused review screenshots are gone; the Chinese navigation labels for Models and usage and for Members and spend use the same conjunction as Presets and plugins; the Everywhere section's console screenshots show the new overview.
- **Why:** Members care whether something is on their DSH and current, not which version number they picked; one list with the admin's actions inside replaces four pages.
- **Breaking:** The personal choice request and response shapes change, and `/resources`, `/sharing` and the admin `/plugins` page are gone. Nothing shipped depends on them.
- **Upgrade:** The server applies the `asset_choice_modes` migration, which replaces `asset_selections.disabled` with `mode`.
- **Refs:** `docs/tech/shared-resources.md`, `apps/web/src/pages/team/library.tsx`, `apps/web/src/components/knowledge-slash.tsx`.

## 2026-11-25 — Member-owned presets and plugins in the team catalog

- **What:** Members publish validated presets and plugins directly to the team catalog. The author selects a new asset automatically and can reactivate an asset they withdrew. Administrative archives block same-name reactivation. Member presets can use team models or inherit the session model. Administrators can pin, rename or withdraw a team default. DSH sync resolves these choices. Knowledge document mentions search member names and keep the original account IDs.
- **Why:** Teams can use member contributions without an approval queue and adopt defaults at their own pace.
- **Breaking:** The old submission write routes and the pending review count in team summaries are removed. Submission history stays readable. Update the DSH client for the new team summary and assistant publication API.
- **Upgrade:** The server applies the asset selection, default history and archive provenance migrations. Existing configurations keep their sync behavior.
- **Refs:** `docs/tech/shared-resources.md`, `docs/tech/knowledge.md`.

## 2026-11-24 — The sidebar previews images, pages long texts, follows changes and reviews a turn's changes

- **What:** With the DSH Teamwork plugin 0.23.0, a session's sidebar shows an image as it is (`teamwork/readDocument` now sends png, jpg, gif, webp, bmp, ico, svg and avif), reads a long text 256 KiB a page as the reader reaches its end (`teamwork/readFile` takes `offset` and `version` and answers `next`), and reads a shown file again in place when it changes on the computer, saying when it is gone (`teamwork/statFile`, asked every four seconds while the tab is in view). An Office preview lists the fonts the computer's Office Kit lacked behind a warning in the path bar (`missingFonts`, shown in the new web `--warning` token). Each turn's changed files now come from DSH's own record (`workspace/changes` events, kept as `changes` items `rowsOf` leaves out; `teamwork/changes` and `teamwork/changeDiff`): the card shows the lines added and removed, a file's comparison floats under its row after half a second, and a click opens the turn's review as a sidebar tab. The relay client's `readDocument` answers `{ bytes, missingFonts }`, and it gains `statFile`, `turnChanges` and `changeDiff`. The preview page's English fallback for the phone's PDF labels is gone, since the phone names them.
- **Why:** These were the parts of DSH's sidebar the web could not draw without the plugin's help.
- **Breaking:** The relay client's `readDocument` return shape; the closed phone app follows it in the same merge. A plugin before 0.23.0 still works: images say to update it, long texts stop at their first page, nothing refreshes by itself and no change card appears.
- **Upgrade:** Update the DSH Teamwork plugin on each computer to 0.23.0.
- **Refs:** `packages/relay-client/src/dsh-sessions.ts`, `apps/web/src/pages/team/session-files.tsx`, `apps/web/src/pages/team/session-work.tsx`, `docs/tech/relay.md`, the plugin's `src/phone-files.ts`.

## 2026-11-24 — A session's right sidebar, as DSH's own

- **What:** My DSH's (and Cloud DSH's) session files panel is replaced by a right sidebar laid out and used as DSH's (DeepSeek Harness's `ui-sidebar-right`, `ui-dockkit`, `ui-sidebar-files` and `ui-sidebar-documentpreview`). It is a column beside the conversation, which moves over for it: 45% of the room at first, at least 300px, at most 70%, never leaving the conversation under 400px, and resized from its edge. It folds away (its button in the session header, Ctrl+Shift+B) and fills the window (Ctrl+Alt+Enter, always below 768px). It holds tabs in one or two panes (Ctrl+\): 28px chips with the file's kind, closed on hover, by middle click, Ctrl+Alt+W or their menu, dragged to reorder, to the other pane or to split. A start page sits behind `+`, and a file already open is focused and glows. Each session's sidebar is kept in this browser (`teamwork.sidebar.v1.*`). Its Files tab is a searchable tree of the working directory. A file's tab has a 38px path bar (the absolute path with the name in full ink, the renderer, wrapping, reload, the tree beside it) and draws Markdown rendered, HTML in a frame that runs and fetches nothing, and code coloured by Shiki with line numbers. A PDF scrolls as one column fitted to the width, its text selectable, with DSH's floating zoom control (fit width, 25% to 400%, Ctrl+wheel and pinch). Published artifacts open as tabs too. Each turn ends with DSH's file cards: the files it changed (from its write and edit calls), then the files it delivered, two to a row and four before a fold. Files carry DSH's coloured kind glyphs, ported under MIT (`NOTICE`), an exception `docs/design.md` now records with the new `--document-ground` token. The *Changes* list in the old panel is gone.
- **Why:** Members move between DSH and the console; the console's overlay showed one file at a time, a page at a time, and looked nothing like the sidebar they use every day.
- **Breaking:** None for users. The preview page's PDF labels are now `zoomIn`, `zoomOut`, `zoom`, `fitWidth`, `loading`, `failed`; the App still sends its old ones, which the page reads with English defaults for the two new ones.
- **Upgrade:** Nothing. `shiki` (4.6) is a new dependency of the web app, loaded only when a code file opens.
- **Refs:** `apps/web/src/pages/team/session-sidebar.tsx`, `session-sidebar-state.ts`, `session-files.tsx`, `session-work.tsx`, `apps/web/src/lib/pdf-viewer.ts`, `apps/web/src/lib/highlight.ts`, `apps/web/src/components/file-type-icon.tsx`, `docs/tech/relay.md`, `docs/design.md`.

## 2026-11-24 — Knowledge is "knowledge documents" in Chinese

- **What:** The Chinese console, its `/docs` pages and the plugin's Chinese guide call Knowledge "knowledge documents" rather than "knowledge base"; English is unchanged.
- **Why:** The module holds documents people keep together, and the name says so.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/messages/zh-CN.json`, `docs/tech/knowledge.md`.

## 2026-11-24 — Knowledge's spaces in the sidebar

- **What:** The console's sidebar lists the knowledge spaces a member reads beneath Knowledge, as My DSH lists computers, the open one selected, and New space for the team's admin. Knowledge opens on an overview of its spaces (who reads each, what it holds, when it changed); a space opens its own page, `/teams/{teamId}/knowledge/spaces/{spaceId}`, with its most recently changed documents, and the tree beside it shows that space alone except while finding. A document's path links back to its space.
- **Why:** Spaces carry access and were hard to tell apart from folders in one tree.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/lib/knowledge-nav.ts`, `apps/web/src/pages/team/knowledge/spaces.tsx`, `docs/tech/knowledge.md`.

## 2026-11-24 — Knowledge, working together: comments, mentions, search, tables, embedded artifacts

- **What:** Readers comment on a knowledge document beside its text (`knowledge_comments`): a thread quotes words of a version, with the heading above them, takes replies, and is resolved by its author or an editor; agents never comment, and comments are not in the text or the plugin's copy (`GET`, `POST /api/teams/{teamId}/knowledge/documents/{id}/comments`, `PATCH`, `DELETE …/knowledge/comments/{id}`). `@[Name](member-id)` mentions a member, `@` in the editor lists them, and `GET …/knowledge/mentions` lists the documents naming the caller. `GET …/knowledge/search?q=` finds the documents a member reads by title or text, with the line found, shown under the console's find box. `GET …/knowledge/spaces/{id}/documents?folderId=` gives a folder's documents with their front matter, which the console shows as a table filtered and sorted by property. `![[artifact:{id}]]` embeds an artifact's card, which only those it is shared with can open; the block menu chooses one. The plugin's knowledge guide names mentions and embeds.
- **Why:** Step 4 of `docs/tech/knowledge.md`.
- **Breaking:** None.
- **Upgrade:** The binary applies `20261124063144_knowledge_comments` (mysql `…063145`), which creates `knowledge_comments`.
- **Refs:** `docs/tech/knowledge.md`, `server/internal/knowledge/comments.go`, `server/internal/knowledge/find.go`.

## 2026-11-24 — Knowledge's richer format: callouts, diagrams, properties, templates, backlinks

- **What:** A knowledge document's text may hold Obsidian callouts (`> [!warning] Title`, `-` or `+` after the kind to fold it) and `mermaid` diagrams, which the console's editor shows as a coloured box and a drawn diagram and writes back exactly as typed; typing `/` on an empty line lists the blocks to insert. Its front matter's `owner` (a member, `@[Name](member-id)`), `status`, `tags` and `summary` are a row under the title and a form while editing that rewrites only the keys that changed. A space may name one of its folders as its templates (`templatesFolderId` on `PATCH /api/teams/{teamId}/knowledge/spaces/{id}` and in the tree), and a new document may start from one, `{{title}}` and `{{date}}` filled in. `KnowledgeDocument` carries `backlinks`, the documents the caller reads whose current text links to it. The console depends on `mermaid` 12.3.0, loaded only when a diagram is drawn, and `yaml` 2.8.2. The plugin's knowledge guide tells agents what these mean.
- **Why:** Step 3 of `docs/tech/knowledge.md`: the formatting teams reach for in Lark and Notion that still reads as plain text to an agent.
- **Breaking:** None.
- **Upgrade:** The binary applies `20261124055431_knowledge_templates` (postgres `…055432`, mysql `…055433`), which adds `knowledge_spaces.templates_folder_id`.
- **Refs:** `docs/tech/knowledge.md`, `apps/web/src/components/knowledge-blocks.ts`, `server/internal/knowledge/links.go`.

## 2026-11-24 — Knowledge attachments

- **What:** A knowledge document has attachments, named in its text as `![[diagram.png]]` (an embed) or `[[spec.pdf]]` (a link): images, PDF, text, CSV, JSON, Office and zip files up to 20 MiB, uploaded by any reader or their agent (`POST /api/teams/{teamId}/knowledge/documents/{id}/attachments`) and served under a sandbox (`GET …/attachments/{name}`). A name keeps its bytes for the document's life. The bytes are team objects in the object store under the `knowledge` kind, held once by digest, at most 2 GiB a team, and deleted with the last document, space or team naming them. `KnowledgeDocument` and the sync manifest list them. The console attaches by a button, a paste or a drop and renders embeds and file links; the plugin 0.22.0 keeps them in `{title}.files/` beside each document and uploads the files a proposal names.
- **Why:** The first version of knowledge named attachments; this completes it.
- **Breaking:** None.
- **Upgrade:** The binary applies `20261124045734_knowledge_attachments` (postgres `…045735`, mysql `…045736`). A self-hosted server keeps the bytes in its existing object store (`ARTIFACT_STORAGE_PROVIDER`), so a backup of that store now holds knowledge too.
- **Refs:** `server/internal/knowledge/attachments.go`, `docs/tech/knowledge.md`.

## 2026-11-24 — Knowledge, first version: the server, the console and the plugin

- **What:** The server holds a team's knowledge (`docs/tech/knowledge.md`): spaces (`knowledge_spaces`, read by the team or by chosen members, `knowledge_space_members` naming readers and editors), folders, documents of Markdown text with immutable versions (`knowledge_versions`), and proposals (`knowledge_proposals`). The team's admin creates a space; its creator, the admins and its editors write documents, rename, move, delete and restore; a reader's change, and every change a plugin or computer token makes, is a proposal an editor accepts (a new version under its author's name) or declines with a reason. Routes are under `/api/teams/{teamId}/knowledge` (the tree, spaces and their access, folders, documents and versions, proposals), and `GET /api/knowledge` is the plugin's sync manifest of every document its member reads. A team's deletion takes its knowledge with it.
- **Console:** Workspace gains **Knowledge**: the tree with a title filter, spaces and their access, folders, documents read and edited in Milkdown (`@milkdown/kit` 7.23.0, loaded with the page alone; front matter kept outside the editor, `[[links]]` resolved by title, headings anchored by slug), history with comparison (`diff` 9.0.0) and restore, and proposals with their difference, accepted, declined or withdrawn. A reader's save is a proposal; a save on a stale version keeps the text and shows the difference. The first save that would reformat a document stores the reformatting as a version of its own, noted "Formatting". Preset tools gain `teamwork_knowledge`. The members' and admins' `/docs` pages describe it.
- **Plugin:** `@dsh-teamwork/dsh-teamwork` 0.21.0 keeps a read-only copy of the knowledge its member reads, tells every session where it is and how to cite it, and proposes changes with `teamwork_knowledge`; `server/e2e` drives it end to end.
- **Why:** The first version of knowledge (ADR 0068); attachments follow.
- **Breaking:** None.
- **Upgrade:** The binary applies `20261124041756_knowledge` (postgres `…041757`, mysql `…041758`), which creates the six tables.
- **Refs:** `server/internal/knowledge`, `server/internal/httpapi/knowledge_routes.go`, `api/openapi.yaml`, `docs/tech/knowledge.md`.

## 2026-11-24 — Pages become artifacts, plugin archives become packages, and the markdown kind goes

- **What:** What an agent publishes for people to see is an **artifact** in code and in the console's English (the Chinese console still says shared pages): `server/internal/pages` is `server/internal/artifacts`; the `pages`, `page_versions`, `page_files` and `page_members` tables are `artifacts`, `artifact_versions`, `artifact_files` and `artifact_members` (`page_id` is `artifact_id`); `/api/teams/{teamId}/pages/*` is `/api/teams/{teamId}/artifacts/*`; the view address on `CONTENT_URL` is `/a/{token}/`, sealed under `dsh-teamwork.artifact-view`; `page_*` error codes are `artifact_*`; the plugin's tool is `teamwork_artifact`, its result's meta `teamworkArtifact` (`artifactId`), and the relay client's item `artifact`; the console's page is `/teams/{teamId}/artifacts`. Artifacts are `html` or `svg`: the `markdown` kind, its server-side rendering and the goldmark dependency are gone, since formatted text is knowledge's (`docs/tech/knowledge.md`). The plugin archives that held "artifact" are **packages**: `resource_artifacts` is `plugin_packages`, `/api/teams/{teamId}/artifacts[/{id}[/download]]` is `/api/teams/{teamId}/packages[/{id}[/download]]`, a plugin's `data.artifactId` is `packageId`, the `artifact_*` and `unsafe_artifact` codes are `package_*` and `unsafe_package`, a resource export's manifest lists `packages` and its tarball `packages/`, and `server/internal/artifactstore` is `server/internal/objectstore`. The storage settings keep their names (`ARTIFACT_STORAGE_PROVIDER`, `ARTIFACT_LOCAL_DIR`, `ARTIFACT_S3_*`, the data directory's `artifacts/`, `--migrate-artifacts`, `--migrate-artifact-paths`), and artifacts' objects stay under the `pages` kind, so nothing stored moves.
- **Why:** ADR 0068 gives formatted text to knowledge, and ADR 0069 frees "page" for what people and agents mean by it: a document.
- **Breaking:** A plugin before `@dsh-teamwork/dsh-teamwork` 0.20.0 can no longer download a private package, publish or open an artifact; raise the team's pin. Markdown pages are deleted (their stored bytes stay, orphaned). Links to `/teams/{teamId}/pages/…` and old view addresses are dead. The closed edition's phone app and pages follow in its own merge.
- **Upgrade:** The binary applies `20261124015140_artifacts_and_packages` (mysql `…015141`): it renames the tables and their indexes in place, deletes the markdown kind's rows, rewrites `artifactId` to `packageId` in plugin configurations, their revisions and submissions, and `teamwork_page` to `teamwork_artifact` in presets. Release the plugin 0.20.0 with the server.
- **Refs:** `docs/adr/0068-knowledge-is-its-own-module.md`, `docs/adr/0069-pages-become-artifacts.md`, `docs/tech/artifacts.md`, `docs/tech/shared-resources.md`.

## 2026-11-23 — Session view options, in DSH's own order

- **What:** My DSH and Cloud DSH put search and view options above New session. The options show archived sessions too or only them, group by workspace, as a workspace tree (each workspace under the registered folders that hold it) or in one list, and order by DSH's own order (the default) or the latest change; they are kept per member and computer in the browser. Archived sessions stay hidden except the open one. Running sessions pulse subtly, except with reduced motion. A verified, confirmed paired phone may rename its owner's computer (`PATCH /relay/hosts/{id}` with a Bearer token and `X-Device-Key`). `SessionWorkspace.ancestors` carries a workspace's registered parents from the plugin.
- **Why:** Members find the same work across desktop, web and phone; the order is the computer's own, so none of them keeps a second one that drifts.
- **Breaking:** None.
- **Upgrade:** Update the desktop plugin to see nested workspace ancestry.
- **Refs:** `packages/relay-client/src/session-view.ts`, `apps/web/src/pages/team/dsh-session.tsx`, `docs/tech/relay.md`.

## 2026-11-23 — A new team's assistant is prompted in its creator's language

- **What:** Creating a team now writes its built-in assistant's prompt in the creator's language too, as its name and description already were (`server/internal/team/assistant.json`, `systemPrompt` per locale). The Chinese prompt says what the English one says, and both still ask the model to answer in each user's language. Existing teams keep the prompt they were given.
- **Why:** A Chinese-speaking admin opening the assistant's details saw an English prompt among Chinese fields.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/team/assistant.go`, `server/internal/httpapi/assistant_test.go`.

## 2026-11-23 — Team toolbox, and models with their usage

- **What:** Workspace's *Team resources* is now the **Team toolbox** (`/teams/{teamId}/resources`, path unchanged): the team's presets and plugins, and, while none of the reader's computers has signed in, a line leading to connecting DSH. Each preset and plugin opens its details in a dialog (every field, as the review reads it), where a member suggests a change to a preset. My submissions is no longer a page (`/teams/{teamId}/submissions` is gone) but a dialog opened from the toolbox's header, shown once the reader has sent anything, or by `?submissions` from Home; the review queue keeps `/sharing`. Its models moved to *My usage*, now **Models and usage** (`/my-usage`, path unchanged, since the plugin links to it), where one table lists every team model with its rate and what the reader spent on it in the period, then a removed model's and each edition meter's spend. My DSH with no computer shows the same sign-in steps as Home, alone, without its column of sessions (`pages/team/connect-dsh.tsx`, now shared by Home, the team overview, My DSH and the toolbox). Home's last figure counts the toolbox's presets and plugins. The DSH plugin's panel says *team toolbox* where it said *team resources*.
- **Why:** A member opens the toolbox to see what the team gives them to work with, and looks at models for what they cost and what they used.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/resources.tsx`, `apps/web/src/pages/team/my-usage.tsx`, `apps/web/src/pages/team/connect-dsh.tsx`, `apps/web/content/docs/*/members.md`.

## 2026-11-23 — Workspace puts the DSHs to work in first

- **What:** A team's Workspace navigation now reads Home, My DSH, an edition's own DSH pages (the hosted service's cloud DSH), Shared pages, Team resources, My usage. My DSH is always listed, no longer only once a computer connected; with none it says how to connect one. The navigation carries no hints: its question marks are gone (`Section.hint`, `TeamPage.hints` and `team.nav.hints` with them), and what a page is for is said on the page itself, as Shared pages now does when no page is open and My DSH while no computer has connected. `Section.visible` in the console shell is gone with its last use, and a section's `editions` places an edition's pages of its group right after it.
- **Why:** Workspace is for working: the places to work come first, what the team shares next, one's own spend last. New members could not tell what the two shared pages were for.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `apps/web/content/docs/*/members.md`.

## 2026-11-23 — A team's first page leads with connecting your own DSH

- **What:** A team's Home (everyone) and Team overview (its admin) open with **Connect your DSH** until it is done: (1) sign in to Teamwork from DSH on the computer, with the plugin's package and `/teamwork login` to copy, and the server to set only where it is not the plugin's default; (2) carry on from a browser (My DSH) or the phone app, paired with the computer. Each step ticks itself off from the member's computers on the relay (`GET /relay/hosts`), read every ten seconds until done; once DSH is signed in the second step can be put off for this browser. Done, it folds to one line opening My DSH. The overview's getting-started list drops *Connect a provider* and *Add a preset* (every team has the Team assistant, and a hosted team its models) and keeps *a model the team can call* and *members*; the overview's member instructions become an **Invite members** card linking to the members page. The teams page's welcome steps say the same.
- **Why:** A new team already has a preset, and on the hosted service models, so the first thing anyone needs is their DSH connected; the checklist sent a hosted admin to paste an API key they did not need, and the admin was never asked to connect their own DSH.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/overview.tsx`, `apps/web/content/docs/*/admins.md`, `apps/web/content/docs/*/members.md`.

## 2026-11-23 — Escape folds Team management

- **What:** Escape dismisses the topmost dialog first, then folds Team management on the next press. In the narrow sidebar, another press closes the navigation drawer.
- **Why:** Keyboard dismissal follows the order of the open layers.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`.

## 2026-11-23 — Team management as a sheet; the PIN and pairing code drawn as the app draws them

- **What:** In a team's sidebar, Team management is a navy sheet laid over the workspace, with rounded top corners and a shadow cast upward. It starts folded, as a low strip whose toggle blends into the navy, even on its own pages, and its pages slide open and fold away; Alt+M (Option+M on a Mac), shown on its toggle, toggles it, and choosing a Workspace page folds it. The web console's PIN prompt now matches the phone app's: a lock on its tile, four rings that fill with dots, and the fourth digit sends it, with no Continue button. Pairing a browser in My DSH uses the same prompt: an icon on its tile, one box per character split in two halves as the computer shows the code, sent when the last character is typed, and the safety code in a card of its own.
- **Why:** The two parts of the sidebar read as one list, and the web and phone asked for the same codes in two different ways.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/ui/code-entry.tsx`, `apps/web/src/components/team/console-shell.tsx`, `docs/design.md`.

## 2026-11-23 — Team DSH is removed

- **What:** Team DSH, a DSH a team shared with its members through the relay, is gone with everything that existed only for it. Removed routes: `GET|POST /api/teams/{teamId}/shared-hosts`, `PATCH|DELETE /api/teams/{teamId}/shared-hosts/{id}`, `POST …/shared-hosts/{id}/rotate`, `PUT …/shared-hosts/{id}/members`, `GET /api/teams/{teamId}/shared-archive[/{hostId}]`, `GET /relay/shared`, `POST /relay/shared/{hostId}/join`, `POST /relay/shared/archive`, `POST /relay/shared/challenge` and `POST /relay/shared/token` (none was mounted any more). Host tokens are gone (`auth.HostBearer`), and with them `GET /api/configs`'s host snapshot, the gateway's and pages' host callers, `hostId` on usage entries, `teamDsh` on page versions and `starter` in a page upload's meta and on `…/view`. `relay.Extension` takes only its ping interval. `edition.Host` loses `MintHostToken`, `GateTeamDSH` and `TeamDSHAllowed`, and `edition.FundingAdmission` its `HostID`. `@dsh-teamwork/relay-client` loses `RelayClient.sharedHosts` and `join`, `joinLink`, the `SharedHost` type, the `allowed` flag on permission presets and the `invite_refused`, `permission_refused` and `schedule_unavailable` error codes. The console's Team DSH pages, their words and the `/docs` Team DSH pages are deleted; the device PIN lock is now described in `docs/tech/relay.md`.
- **Why:** The developer removed it. It had been offline, and its rules held back per-member ownership on a member's own computer: automation tasks refused on a shared DSH, permission presets not `allowed`, pages naming a starter.
- **Breaking:** A database's shared hosts, member lists and archived segments are deleted. A plugin that still sends a host token, `starter` or `teamwork/permission_refused` is refused or read as a generic error. The closed edition removes its uses of the removed edition hooks and `RelayClient` methods when it merges this.
- **Upgrade:** One migration per dialect, `20261123000000_remove_team_dsh`, drops `shared_hosts`, `shared_host_members` and `shared_archive_segments`, and `host_id` from `usage_requests` and `page_versions`; the binary applies it at start.
- **Refs:** ADR 0067 (superseding 0045 and 0047, and 0044's shared DSH), `docs/tech/relay.md`.

## 2026-11-23 — Automation tasks in My DSH

- **What:** An alarm-clock button left of a computer's settings button in My DSH opens its **Automation tasks** (`/teams/{teamId}/my-dsh/{hostId}/tasks[/{taskId}]`, `apps/web/src/pages/team/dsh-tasks.tsx`): the computer's tasks grouped active, paused and ended; a task's repeat, next run, run now, pause and resume, edit, delete and deliveries; and a form for once, every N minutes, daily, weekly or cron in a named time zone, sent to a reused new session, a new session each run or an existing one. `TasksPanel` takes an edition's `notice` and `taskNote`, said above the list and with a task (a cloud computer's stops). A session's header has a clock while a task sends to it or started it, with the count of active tasks that send to it, opening a popover (`sessionTasks` in `relay-client`) of those tasks with Run now and Pause or Resume, the tasks that started the session, a new task for it and all tasks; a delivered instruction names its task. `SessionClient` gains the seven task methods. The members' `/docs` page describes it in both languages.
- **Why:** The third step of `docs/tech/automation-tasks.md`: a member manages a computer's automation tasks from the browser.
- **Breaking:** An edition's own `SessionClient` (a server that reaches a computer itself) implements the task methods when it merges this.
- **Upgrade:** Nothing on the server. A computer needs the DSH Teamwork plugin with the `schedule/*` calls; with an older one the page asks for an update.
- **Refs:** ADR 0066, `docs/tech/automation-tasks.md`, `apps/web/src/pages/team/dsh-tasks.tsx`.

## 2026-11-23 — Automation tasks through the paired channel

- **What:** A paired device may manage a personal computer's automation tasks, DSH's Schedule: the plugin passes `schedule/catalog`, `history`, `create`, `edit` and `run` on unchanged, and answers each `teamwork/schedule_unavailable` on a shared DSH. `@dsh-teamwork/relay-client` reads them (`schedule.ts`: `listTasks`, `watchTasks` on `schedule/changed`, `createTask`, `updateTask`, `deleteTask`, `runTask`, `taskHistory` on `RelayClient`), with new error codes `schedule_unavailable`, `schedule_conflict`, `schedule_ended`, `schedule_invalid` (DSH's reason in `RelayError.detail`) and `target_archived`. A task's delivery now shows in its session as the member's turn, its instructions as `text` and the task in `reminders`; DSH's `[SCHEDULE CHANGE]` notices stay hidden. No screen manages tasks yet.
- **Why:** The first slice of `docs/tech/automation-tasks.md`: the web console and the app reach a computer's tasks before either draws them.
- **Breaking:** Every `RelayClient` implements the seven task methods; an edition's own clients (the app's demo and routed clients) add them when it merges this. A delivery that was dropped from a session's history now appears in it.
- **Upgrade:** Update the DSH Teamwork plugin for the `schedule/*` calls; an older one refuses them as `configuration_unsupported`.
- **Refs:** ADR 0066, `docs/tech/automation-tasks.md`, `packages/relay-client/src/schedule.ts`, dsh-teamwork `src/bridge.ts`.

## 2026-11-23 — A computer's settings in My DSH, and renaming it

- **What:** My DSH's column header keeps one settings button beside the computer's name in place of the device count and the Web button. It opens `/teams/{teamId}/my-dsh/{hostId}/settings` (was `…/devices`): the computer's name, its native DSH Web, its paired devices and removing it. `PATCH /relay/hosts/{id}` (the web console only) renames a computer, and the relay no longer overwrites a recorded host's name with the one its plugin announces on reconnecting, so the console's name holds, shown also on the phones and in native Web's bar.
- **Why:** The header had grown a row of small buttons, and a computer was known only by its hostname.
- **Breaking:** A link to `…/my-dsh/{hostId}/devices` no longer opens. A computer renamed on itself keeps the name it was first recorded with until it is renamed in the console.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/my-dsh.tsx`, `server/relay/relay.go`, `docs/tech/relay.md` ("My DSH in the web console").

## 2026-11-23 — Team models show the model they call, not a configuration id

- **What:** Under a model's name the conversation model menu shows `modelDetail` (`@dsh-teamwork/relay-client`), the one rule the web, the phone and DSH share: a team model's description, which the plugin sets to the model its configuration calls (`data.model`: a provider's model ID for a BYOK model, the catalogue ID for a hosted one), and another model's ID; nothing where it only repeats the name. A team model's configuration id, its wire model, is never shown. The provider is not shown.
- **Why:** The provider-grouped menu showed an opaque configuration id under every team model.
- **Breaking:** None. With a plugin from before the description, a team model shows its name alone.
- **Upgrade:** Update the DSH Teamwork plugin for the model under the name.
- **Refs:** `packages/relay-client/src/session-config.ts`, `apps/web/src/pages/team/dsh-session.tsx`, dsh-teamwork `src/platform-models.ts`.

## 2026-11-23 — The native Web bar shows how long the session has lasted

- **What:** The Teamwork bar above native DSH Web shows the session's age beside "End session" ("Connected for 1:02:03"; the time alone on a phone). `/__dsh/status` returns `sinceMs` in place of `endsAt`, which nothing read.
- **Why:** The person using it sees how long the computer has been open to them.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** ADR 0065, `docs/tech/relay.md` ("Native Web on a personal computer"), `server/relay/shell/`.

## 2026-11-22 — Kimi and MiniMax accounts by region and billing

- **What:** The BYOK provider list offers Kimi and MiniMax as one tile each with a choice of region (mainland or international) and billing (pay as you go, or Kimi Coding Plan / MiniMax Token Plan), each its own Models.dev entry and address; a connected provider's card shows which. A provider is matched to its entry by name, then by address, so a renamed provider at a listed address reads its models there, and a plan sharing its address with metered billing is told apart by name. A lookup that finds nothing for a provider matching no entry says it searches exact IDs only. `PROVIDER_CATALOG` entries gain `vendor`, `region` and `billing`, and `catalogEntry` takes the provider (`name`, `baseUrl`).
- **Why:** Teams on Kimi's Coding Plan or international accounts found no model by name, because their address matched no entry and Models.dev was searched by exact ID across every provider.
- **Breaking:** None.
- **Upgrade:** Nothing. An existing provider at a listed address reads its entry on the next lookup; one named and addressed elsewhere is added again from the list.
- **Refs:** `packages/shared/src/provider-catalog.ts`, `apps/web/src/pages/team/models.tsx`.

## 2026-11-22 — Reasoning efforts for team models

- **What:** Model configuration carries the supported reasoning efforts. BYOK admins can import them from a matching Models.dev entry or edit them before publishing, and hosted catalogues can publish the same field. DSH syncs the choices and sends the selected effort through the team gateway, which refuses an effort the model does not publish (`400`) and, for DeepSeek, turns thinking on. Every DeepSeek call now fills the `reasoning_content` its default thinking mode requires on replayed assistant messages, which it otherwise refuses.
- **Why:** Let members adjust reasoning on the team models their provider supports.
- **Breaking:** None.
- **Upgrade:** Update the platform and DSH Teamwork plugin. Fill and save the effort choices for existing models where applicable.
- **Refs:** `server/modelmeta/modelmeta.go`, `server/internal/gateway/gateway.go`, `docs/tech/architecture.md` (the model gateway).

## 2026-11-22 — Provider groups in the conversation model menu, reasoning beside it

- **What:** The Web composer groups available models by provider, shows model IDs when they differ from display names, and offers the selected model's reasoning effort in a selector of its own beside the model, worded in the console's language.
- **Why:** Match the mobile picker and make models with the same display name distinguishable.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-11-22 — A computer can end its native Web sessions: webRevoke

- **What:** The plugin may send the relay request `{ t: 'webRevoke', id }` on its control connection. The gateway draws a new generation for that computer, so every native Web cookie stops opening; it ends every session, with its requests and WebSockets, drops unspent tickets, and replies `value: null`. The control connection and the computer's phones stay.
- **Why:** The owner at the computer can stop all use of native Web at once (ADR 0065).
- **Breaking:** None. A plugin that sends it needs this server.
- **Upgrade:** Deploy this server before releasing a plugin that sends `webRevoke`.
- **Refs:** ADR 0065, `docs/tech/relay.md` ("Frames"), `server/relay/web.go`.

## 2026-11-22 — Native Web opens inside a Teamwork bar

- **What:** A native Web ticket now lands in a shell on the computer's own origin (`/__dsh/`). It frames DSH under a thin Teamwork bar with the computer, its connection, traffic per second, the last connect time, "Back to Teamwork" and "End session". A page opened at the top is redirected into the shell, and DSH may be framed by its own origin alone. The ticket request takes an optional `returnTo` (the member's My DSH page), which the console sends; a ticket asked with a Bearer returns to the phone app. The entry path moves from `/__dsh_desktop_enter` to `/__dsh/enter`.
- **Why:** The person using it sees where they are and can leave or end it (ADR 0065).
- **Breaking:** None for clients: they open the URL the ticket returns.
- **Upgrade:** Nothing.
- **Refs:** ADR 0065, `docs/tech/relay.md` ("Native Web on a personal computer"), `server/relay/web_shell.go`.

## 2026-11-22 — Native Web access ends when idle, and only its client may use it

- **What:** Entering native DSH Web starts a session the gateway keeps per computer (at most sixteen). It ends after thirty minutes with no traffic, eight hours after entry, or at the first request from another User-Agent than the one that entered; its open requests and WebSockets close with it. The cookie names the session.
- **Why:** The access cookie lived eight hours whether used or not, and opened the computer from any client that held it (ADR 0065).
- **Breaking:** Native Web opened before this deploy must be entered again from My DSH.
- **Upgrade:** Nothing.
- **Refs:** ADR 0065, `docs/tech/relay.md` ("Native Web on a personal computer"), `server/relay/web.go`.

## 2026-11-22 — Native Web's live connection opens in Chromium

- **What:** The desktop native Web gateway admits a request without Fetch Metadata when its Origin is the computer's own. Chromium sends none on a WebSocket handshake, so DSH's `/api/remote.mux` was refused with 403 and the page sat reconnecting. The rule is one function, `edition.FromOwnPages`, for every gateway an edition serves through `ServeSubdomains`.
- **Why:** The native Web page loaded but never received its data.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/edition/origin.go`, `server/relay/web.go`, `docs/tech/relay.md`.

## 2026-11-22 — Owners can open native Web on their personal DSH

- **What:** An online personal DSH may opt in to a native Web entry. The platform issues the owner a one-time ticket and proxies HTTP and WebSockets through the desktop plugin.
- **Why:** Owners need the original interface for settings and plugins as well as sessions.
- **Breaking:** An edition's subdomains (`edition.Host.ServeSubdomains`) may no longer sit on `APP_URL`'s registrable domain, which a server refuses at start; before, only `APP_URL`'s host and its parents were refused. Two registrations may now share a site, but neither may sit inside or around the other, and each handler refuses its siblings' requests itself.
- **Upgrade:** Configure `DESKTOP_WEB_DOMAIN` (on another site than `APP_URL`'s, beside rather than inside any other domain an edition serves) and its wildcard DNS and TLS on the member-facing gateway, then the owner turns on Native DSH Web in the desktop's Teamwork panel (off by default; signing out or changing server turns it off).
- **Refs:** ADR 0064, `docs/tech/relay.md` and `server/app` (`checkSubdomains`).

## 2026-11-22 — Preview PDF, Excel and Office files in a sandbox

- **What:** Session files and deliverable cards open PDFs and read-only Excel workbooks on App and Web; Word and PowerPoint open as the PDF the DSH host's Office Kit renders. The plugin's new `teamwork/readDocument` sends the bytes in versioned 128 KiB ranges (16 MiB at most); the Office Kit's own cache answers an Office file's ranges after the first. One self-contained page draws them, under a CSP that allows no request and no eval: the console shows it in an iframe sandboxed without same-origin, the App in its WebView. `RelayErrorCode` gains `document_too_large`, `document_empty`, `preview_unavailable` and `preview_unsupported`. `apps/web` depends on `pdfjs-dist`, `xlsx` (SheetJS's own tarball, pinned by integrity in the lockfile) and, to build that page, `esbuild`.
- **Why:** Members can inspect the documents an agent delivers, and a hostile document an agent fetched cannot act as them.
- **Breaking:** A computer on a plugin before 0.19.6 cannot preview these files; the reader is told to update the Teamwork plugin.
- **Upgrade:** Update the console, App and Teamwork plugin (0.19.6). Word and PowerPoint require Office Kit on the DSH host. Installing needs `cdn.sheetjs.com` reachable.
- **Refs:** `docs/tech/relay.md`, `apps/web/scripts/document-viewer.mjs`, `packages/relay-client/src/dsh-sessions.ts`.

## 2026-11-21 — Session replies show their work, thinking and delivered files

- **What:** App and Web render replies as GFM (tables that wrap and scroll within the reply; the App parses them into native views) and share one set of execution records: completed turns fold their tool groups and thinking behind a disclosure while intermediate replies stay in place, and an expanded group shows failed, denied and stopped steps, command exit codes, bounded output, and links to the files read or written. Files DSH presents at the end of a turn become cards. An in-progress reply is restored from DSH's stream snapshot after a reconnect and keeps growing in place; an interrupted one stays as DSH recorded it. File references support `#Lline` and line ranges and open once the reply settles. `ConversationItem` gains `deliverable`, `tool-result` and `turn-end`; the package's Markdown helpers move to `@dsh-teamwork/relay-client/markdown`.
- **Why:** Members can review what the agent did and find what it delivered while the transcript stays readable, and a reconnect or a stop leaves the visible reply usable.
- **Breaking:** None.
- **Upgrade:** Update the console and mobile app.
- **Refs:** `packages/relay-client/src/conversation.ts`, `packages/relay-client/src/dsh.ts`, `packages/relay-client/src/markdown.ts`, `apps/web/src/pages/team/session-markdown.tsx`.

## 2026-11-21 — My DSH's computers move into the sidebar, and sessions group as in DSH

- **What:** My DSH's computers fold out under its entry in the console's sidebar (status dot and name); the column beside it belongs to the open computer: its name, devices, a new session, a search and its sessions, grouped by DSH workspace as DSH's own sidebar groups them. An entry's hint mark sits right after its label. `SessionSummary.marks` gains `workspace`, which the plugin's `session/list` now reports, and `TeamPage` gains `subnav` for an edition's page reached on several computers.
- **Why:** The computer list took a whole column, and a computer's sessions were a short list under its row; now one column is one computer's sessions, arranged as the member sees them in DSH.
- **Breaking:** An edition building on `DshColumns` passes `header` where it passed `title`, and `SessionList` takes `unavailable` where it took `locked`. A plugin older than this change reports no workspace, and its sessions all list under Ungrouped.
- **Upgrade:** Nothing; the plugin's change ships in its next release.
- **Refs:** `docs/tech/relay.md` ("My DSH in the web console", "The allow-list"); `apps/web/content/docs/*/members.md`.

## 2026-11-21 — A page loads its own scripts and styles

- **What:** Responses under `/p/` carry `Cross-Origin-Resource-Policy: cross-origin` where they carried `same-site`.
- **Why:** The sandbox gives a page an opaque origin, so Chrome treated the page's own files as another site's and blocked every one but the entry: a published deck showed "deck.js was not found" and a report "report.js was not found".
- **Breaking:** None.
- **Upgrade:** Nothing; published pages work once the server is updated.
- **Refs:** `server/internal/pages/view.go`, `docs/tech/pages.md`.

## 2026-11-21 — DSH conversations accept multiple images

- **What:** The web composer resizes oversized images and transfers multiple images in acknowledged chunks. DSH checks image support against the active model when an image message is sent and the composer shows any resulting error. The model gateway admits inline raster images for supported bounded routes.
- **Why:** Members can send screenshots and photos to models that can interpret them.
- **Breaking:** None.
- **Upgrade:** Update the DSH Teamwork plugin to send images.
- **Refs:** `docs/tech/relay.md`.

## 2026-11-21 — The research analyst template publishes a cited report

- **What:** The research analyst template now follows the DSH plugin's `teamwork-research` skill: it agrees the decision and 3 to 5 sub-questions, reads primary sources, cites every fact with a quote and an access date, and publishes the report as a page that prints to PDF and saves as Markdown. It requires `web_fetch`, `write`, `skill` and `teamwork_page`; `web_search` is optional, since it needs a DeepSeek key on the member's DSH or a server that offers Teamwork search.
- **Why:** The template required `web_search`, which a member using team models usually cannot run, and delivered a file nobody else could open.
- **Breaking:** None. Presets made from the old template keep their own text.
- **Upgrade:** Members update the DSH plugin for the skill.
- **Refs:** `apps/web/src/lib/preset-templates.ts`, `apps/web/src/messages/*.json`, plugin `skills/teamwork-research/`.

## 2026-11-21 — The home page compares Teamwork editions

- **What:** The English and Chinese pricing sections use one table for edition descriptions, links, and capability comparisons, with payment models in the final comparison row. The Teamwork Cloud column links to one overview of hosted models and Cloud DSH.
- **Why:** Visitors can compare deployment, features, and costs before choosing an edition.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/public/home.tsx`, `apps/web/src/messages/`.

## 2026-11-20 — The home page explains how teams work together with DSH

- **What:** The English and Chinese teamwork sections describe cross-device access to DSH, synced team models and settings, and how teammates share their skills and experience.
- **Why:** The section explains what team members can do together across devices.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/messages/en.json`, `apps/web/src/messages/zh-CN.json`.

## 2026-11-20 — The home page introduces the AI-native work vision

- **What:** The English and Chinese home page subtitles present the DSH ecosystem as a place for individuals and teams to explore new ways of working with AI. The subtitle uses a lighter weight, and the install panel and guide link use softer colors to emphasize the copy button.
- **Why:** The subtitle expresses the product vision for individuals and teams.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/public/home.tsx`, `apps/web/src/messages/en.json`, `apps/web/src/messages/zh-CN.json`.

## 2026-11-20 — A self-hosted server sends no phone notifications

- **What:** The relay no longer sends through Expo itself. An edition gives the server a sender (`edition.Host.SetPush`, handed `edition.PushMessage`); without one the server notifies no phone, `GET /api/relay` now says `push: false` (a new required field beside `url`), and `PUT /relay/pairings/{id}/push` with a token answers 409 `push_unavailable` while `null` still turns them off. `relay.Extension` loses its push parameter, and the relay client gains `offersPush()`.
- **Why:** Most users are in mainland China, where Android needs the phone makers' channels, which authenticate the sender with the app's own secret; a self-hosted server cannot hold it (ADR 0062).
- **Breaking:** A self-hosted server's phones stop receiving notifications; an app reading `GET /api/relay` must accept `push`.
- **Upgrade:** Nothing to configure. Editions that deliver call `SetPush` from their Mount.
- **Refs:** ADR 0062, `server/relay/push.go`, `server/edition/edition.go`, `docs/tech/relay.md` ("Push notifications").

## 2026-11-20 — The home page names the DSH version the plugin works with

- **What:** The home page's install block leads with a copy button ("Copy plugin name") before the package name, puts the full install guide beside it as an external link, and states under it that the plugin works with the latest DSH, 0.2.2-rc.5, then where to paste the name, using DSH's own menu labels in each language and its Plugins icon.
- **Why:** A visitor could not tell whether the plugin fit the DSH they run, and the Chinese hint named the English menu.
- **Breaking:** None.
- **Upgrade:** Nothing. `DSH_VERSION` in `apps/web/src/public/home.tsx` moves with each DSH release the plugin is verified on.
- **Refs:** `apps/web/src/public/home.tsx`, `apps/web/src/public/client.ts`, `apps/web/src/messages/`.

## 2026-11-20 — Hosted models name the provider `hosted`

- **What:** A model an edition publishes now carries `provider: "hosted"` in its configuration data instead of `hosted:<extension>` (`hosted:billing`); which edition funds it stays in the configuration's route owner. No team provider and no admin's model may take the name `hosted`. The models page shows such a model as a "Platform model" badge beside its model id instead of `hosted:billing / …`.
- **Why:** The extension's internal name reached admins in the console, and a team provider could share the string.
- **Breaking:** None: nothing depends on the old string. Rows written before keep it until the operator next changes that catalogue model; a local database can be wiped.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/wire/team.go` (`HostedProvider`), `server/internal/usage/funding.go`, `apps/web/src/pages/team/models.tsx`.

## 2026-11-20 — A presentation template, and pages that save the files they make

- **What:** The console's preset templates gain a fourth, the presentation master (`presenter`: read, write, skill and `teamwork_page`), which plans a talk with the member, writes the slides and their speaker notes with the DSH plugin's `teamwork-slides` skill, and publishes the deck as a page that presents full screen and exports to PDF and an editable PowerPoint file. The page sandbox adds `allow-downloads` (the CSP on `/p/` and the console's viewer, which also allows full screen), so a page can save a file it makes. `teamwork_page` joins the tools the preset editor offers.
- **Why:** Teams asked for decks they can preview, share and hand over as PowerPoint; without `allow-downloads` a published deck could not save its export.
- **Breaking:** None.
- **Upgrade:** Members update the DSH plugin for the skill. A phone app WebView does not save a page's files yet.
- **Refs:** `apps/web/src/lib/preset-templates.ts`, `server/internal/pages/view.go`, `apps/web/src/components/page-viewer.tsx`, `docs/tech/pages.md`, plugin `skills/teamwork-slides/`.

## 2026-11-20 — Points are shown as whole numbers

- **What:** Every point amount the console shows (My usage, Usage, Budgets and the overview's figures) is rounded half up to a whole number and grouped by locale, through `formatPoints` in `@dsh-teamwork/shared`. Rates per million tokens and the budget form's inputs keep their decimals, and the API still returns exact decimal strings.
- **Why:** Amounts like `194.916349266` were read as noise; a whole point is the unit people reason in.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `packages/shared/src/points.ts`, `apps/web/src/pages/team/`.

## 2026-11-20 — The team assistant carries Teamwork tasks through

- **What:** The plugin's team assistant drafts and proposes presets, changes them as an admin, reviews submissions, sets budgets and publishes usage pages itself, then suggests a next step. Its tools now type a preset's and a budget's fields and each read's filters (`since`/`until` for usage), and a refused change reports the server's field issues. The member docs say what it does; the admin docs say an enabled budget refuses calls to providers other than DeepSeek's own API and hosted models.
- **Why:** Tested against MiniMax-M3, it could not submit or change a preset at all, read "this month" as all usage, and created test presets in the team while guessing.
- **Breaking:** None.
- **Upgrade:** Members update the DSH plugin; every team's assistant, older ones included, gets the new behaviour.
- **Refs:** plugin `src/assistant-tools.ts`, `src/preset-context.ts`; `docs/tech/shared-resources.md`, `apps/web/content/docs/*/members.md`, `apps/web/content/docs/*/admins.md`.

## 2026-11-20 — A MiniMax stream settles without `[DONE]`

- **What:** The gateway's usage observer counts a streamed response as complete when transport EOF follows its usage frame, as well as when it ends with `[DONE]`. A frame after the usage without `[DONE]` still leaves the call pending.
- **Why:** MiniMax ends its stream on the usage frame and sends no `[DONE]`, so every streamed MiniMax call, which is every call from DSH, stayed pending with its budget hold kept.
- **Breaking:** None.
- **Upgrade:** Nothing. Calls already pending stay so until an admin resolves them.
- **Refs:** `server/internal/usage/observe.go`, `docs/tech/usage-budgets.md`.

## 2026-11-20 — A reasoning model's replayed reply no longer fails a budgeted call

- **What:** The gateway's request check for funded and budgeted routes (`usage.RouteBounds`) admits, on a message, `reasoning` and `reasoning_text` as text and `reasoning_details` as an array of objects, beside `reasoning_content`, and forwards them unchanged.
- **Why:** After a tool call, DSH sends the assistant's reply back with its reasoning under the name the upstream used; through OpenRouter that is `reasoning` and `reasoning_details`, which the check refused with 400 `budget_request_unsupported`, so every later call in the session failed.
- **Breaking:** None.
- **Upgrade:** Nothing; a session stuck on this error works again on retry once deployed.
- **Refs:** `server/internal/usage/provider.go`, `docs/tech/usage-budgets.md`.

## 2026-11-20 — The models page lists the team's models first, and "Add provider" is "BYOK model service"

- **What:** A team's models page shows its team models first, then the connected BYOK model services under their own heading. "Add provider" is now "BYOK model service". An edition's models (`EditionModels`, `mountWeb`'s `models`) are an action in the page header beside it, no longer a section above the list.
- **Why:** Admins came to the page for the team's models and met the edition's catalogue first; and the button did not say that it is for bringing your own key.
- **Breaking:** An edition's `models` component now renders in the header: a button that opens its own list, not a full-width section.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/models.tsx`, `apps/web/src/lib/edition.ts`, `apps/web/content/docs/*/admins.md`.

## 2026-11-20 — A hosted model can be marked offline in every team that has it

- **What:** `edition.OwnedModel` gains `Offline`. Published with it, a hosted model stays in each team's configuration, marked `"offline": true` in its `data` under a new version; published without it, the mark goes. The console's models page labels an offline model. An admin's own model with `offline` is refused (400).
- **Why:** An operator who takes a hosted model out of service left it in every team's model picker, where every call failed.
- **Breaking:** None: the field is new, and absent means in service.
- **Upgrade:** Nothing.
- **Refs:** `server/edition/funding.go`, `server/internal/usage/funding.go`, `server/internal/wire/team.go`, `docs/tech/usage-budgets.md`, `api/openapi.yaml`.

## 2026-11-20 — The relay records each computer's plugin version, and the app lists the member's computers

- **What:** The plugin's relay hello may carry `pluginVersion`, recorded on `relay_hosts.plugin_version` and listed as `pluginVersion` by `GET /relay/hosts`; the console shows it beside the DSH version. `GET /relay/hosts` now also answers the app's Bearer with its `X-Device-Key` (required), listing the member's computers with that handset's own pairings only. `@dsh-teamwork/relay-client`'s `RelayClient` gains `listHosts()`.
- **Why:** A phone knew only the computers it had already paired with, and nothing recorded which plugin version a computer ran.
- **Breaking:** A `RelayClient` implementation outside this tree (the app's demo relay) must add `listHosts`. A plugin that sends an empty `pluginVersion` is refused 4400; none does.
- **Upgrade:** Migration `relay_host_plugin_version` (applied at start).
- **Refs:** ADR 0061, `server/relay/relay.go`, `server/relay/protocol.go`, `packages/relay-client/src/live.ts`, `api/openapi.yaml`.

## 2026-11-20 — Plugin and app tokens are revocable grants that renew with use

- **What:** `POST /api/auth/plugin/token` records a row in the new `plugin_grants` table and seals its id into the token. The token opens only while its grant exists and was used within 30 days, and for at most a year; each use renews it, at most once an hour. `DELETE /api/auth/plugin/token` revokes the Bearer it is sent with. `expiresAt` in the exchange is now when the token lapses if unused. The plugin keeps its token across restarts. `relay_hosts.grant_id` records the sign-in each computer connected with, and the console's **Remove this computer** (`DELETE /relay/hosts/{id}`) now signs a computer out and works while it is connected; it no longer answers `409 host_online`. `edition.Identity` carries `Grant`.
- **Why:** The plugin asked its member to sign in after every DSH restart, because a token kept on disk could not be revoked.
- **Breaking:** Every plugin and app token minted before this opens nothing; each signs in once more.
- **Upgrade:** Migration `plugin_grants` (applied at start). Nothing else.
- **Refs:** ADR 0060, `server/internal/auth/auth.go`, `server/internal/httpapi/identity.go`, `server/relay/relay.go`, `apps/web/src/pages/team/my-dsh.tsx`, `api/openapi.yaml`.

## 2026-11-20 — Optional verification before web sessions and phone handoffs

- **What:** Editions can require user verification on a new browser login or a phone's PKCE handoff. A pending phone login is scoped to its challenge. Edition identities include a per-login identifier and expiry, and extensions can revoke grants when the user signs out.
- **Why:** A phone and a browser signed into the same account need independent grants for protected computers.
- **Breaking:** Editions implement one account-wide login policy.
- **Upgrade:** Community deployments keep their existing login flow.
- **Refs:** `server/edition/edition.go`, `server/internal/httpapi/identity.go`, `packages/relay-client/src/pin.ts`.

## 2026-11-19 — An admin can remove an owned model from a team

- **What:** `DELETE /api/teams/{teamId}/configs/{configId}` removes an owned (hosted) model as any other model, still refused while a preset calls it (`model_in_use`); it no longer answers `config_owned`. The removal emits a new `edition.TeamChange` kind, `edition.ModelRemoved`, carrying the new `ConfigID` field, in the same transaction, so the owning edition forgets the route. Editing an owned model or its rate is still `config_owned`.
- **Why:** Teams receive hosted models without asking, and need to be able to take away the ones they do not want.
- **Breaking:** None; a team change handler ignores a kind it does not know.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/team/configs.go`, `server/edition/edition.go`, `docs/tech/usage-budgets.md`; the models page remounts an edition's models section when the team's models change (`apps/web/src/pages/team/models.tsx`).

## 2026-11-19 — An edition's gate runs only its own database suites

- **What:** `editiontest.Each` skips a database an extension has no migrations for, as the binary already refuses to start on one. In a checkout with `premium/`, CI and `.husky/pre-push` leave out the open server's Go tests, drift check and plugin end-to-end test (`--filter=!@dsh-teamwork/go-server`), and the pre-push hook there requires only `TEST_POSTGRES_URL` and `MIGRATE_DEV_POSTGRES`.
- **Why:** An edition's open files equal the community edition's, whose CI already ran those suites on all three databases; an edition that runs on fewer databases needs its own suites to skip the rest instead of failing.
- **Breaking:** None. The open edition's gate is unchanged.
- **Upgrade:** Nothing.
- **Refs:** `server/edition/editiontest/editiontest.go`, `.github/workflows/ci.yaml`, `.husky/pre-push`, `CLAUDE.md` ("Commands").

## 2026-11-19 — Hosted models reach the plugin with their context window

- **What:** `edition.FundingHost.PublishModel` takes an `edition.OwnedModel` (config id, name, route reference, `ContextWindow`, `MaxTokens`) and writes `contextWindow` and `maxTokens` into the published model's `data`, each from 1 to 10,000,000. Publishing an existing owned model again with another name or other bounds updates it and bumps its version; an unchanged publication changes nothing, and one into a deleted team is `edition.ErrTeamGone`.
- **Why:** An owned model was published as `{provider, model}` only, so `GET /api/configs` gave the plugin no `contextWindow` and the plugin refused the model as unsized; a later change to the route's name or bounds never reached teams that had it already.
- **Breaking:** An edition calling `PublishModel` passes an `edition.OwnedModel` instead of positional strings.
- **Upgrade:** Nothing here; an edition republishes its owned models (premium: save the hosted model again in `/manage`).
- **Refs:** `server/edition/funding.go`, `server/internal/usage/funding.go`, `docs/tech/usage-budgets.md`.

## 2026-11-19 — `REVIEW_SIGN_IN`: a fixed sign-in code for an app store reviewer

- **What:** With `REVIEW_SIGN_IN=address:123456` and `SMTP_URL` set, that one address is sent no email and is issued the fixed code instead of a random one; it then signs in through the ordinary emailed-code door, under the same limits (five checks per code, ten minutes, five sends per fifteen minutes). Every other address is unchanged. The server logs a warning at start while it is set, and refuses to start when it is malformed or set without `SMTP_URL`.
- **Why:** App Store and Google Play reviewers need an account to sign in to, and cannot read the inbox an emailed code goes to.
- **Breaking:** None.
- **Upgrade:** Nothing; set it only for the length of a review.
- **Refs:** `server/internal/auth/codes.go`, `server/internal/config/config.go`, `docs/ops/self-hosting.md`.

## 2026-11-19 — A tighter session composer, and "Default model"

- **What:** The console's session composer is tighter: smaller workspace, preset, permission and model pickers, a smaller attach and send button, less padding in the card, and the workspace and preset pickers closer to it, each taking up to the whole row so the preset wraps under the workspace, left-aligned, before a name is cut short. The model choice that follows the preset is named "Default model" (`followPreset` in the messages). The My DSH hint is shorter and says only you can use it.
- **Why:** The composer took more room than it needed, and "Preset / desktop model" read as two choices.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `apps/web/src/messages/`.

## 2026-11-19 — Browse a session's files from the console

- **What:** A session's **Files** button opens its working directory as the console's right column, read only: the files the session wrote or edited (`touchedFiles`, from its own tool calls) and every folder, searchable by name, each text file with line numbers; a file the conversation names (a step's file, a path in a reply, a local link) opens there at its line, by `fileReference`. It reads through the plugin's `teamwork/listFiles`, `teamwork/searchFiles` and `teamwork/readFile`, held under that directory; `teamwork/configuration`'s `files` says the plugin answers them. `@dsh-teamwork/relay-client` adds `listFiles`, `searchFiles`, `readFile`, `touchedFiles`, `fileReference` and the `not_text` error.
- **Why:** What an agent made could be seen only on the computer itself, as DSH's own right column shows it.
- **Breaking:** None. A plugin without `files` shows no button.
- **Upgrade:** Update the DSH Teamwork plugin on each computer (0.16.0) for the button.
- **Refs:** `docs/tech/relay.md` ("The allow-list"), `apps/web/src/pages/team/session-files.tsx`.

## 2026-11-19 — The install, self-hosting and commands pages match a clean run

- **What:** The `/docs` install page installs pnpm, which DSH needs to add any plugin, puts `sudo` on the global npm installs, drops the pinned DSH prerelease, and says the pnpm profile settings must come before the first plugin add. The self-hosting page sets `APP_URL` in `.env` before the first start, warns that Compose publishes port 3000 in plain HTTP and that `ALLOW_PRIVATE_PROVIDERS` is on, and gives the backup and upgrade commands. The commands page names the CLI's `device` subcommands, not `phone`.
- **Why:** Followed on a fresh Ubuntu 24.04 as a non-root user, the Linux steps stopped at `EACCES` and `pnpm ENOENT`, the pinned DSH was four prereleases behind, and `dsh-teamwork phone …` does not exist.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/content/docs/{en,zh-CN}/{install,self-hosting,commands}.md`.

## 2026-11-19 — Switch a session's permission preset from the console

- **What:** The composer's foot has DSH's permission menu beside the paperclip (read only, workspace write, full access, or the presets that DSH composes). `teamwork/configuration` carries `permissions` (the options, the session's current one, the default; each `risky` and `allowed`), and `teamwork/selectPermission` switches an idle session through DSH's own `/permission` command. A risky preset is confirmed once; on a Team DSH it is shown and cannot be picked (`teamwork/permission_refused`). `@dsh-teamwork/relay-client` adds `selectPermission` and the `permission_refused` error.
- **Why:** A session could be steered remotely but not told how far it may go, and DSH's own input bar has the choice beside the paperclip.
- **Breaking:** None. A plugin that reports no `permissions` shows no menu.
- **Upgrade:** Update the DSH Teamwork plugin on each computer for the menu.
- **Refs:** `docs/tech/relay.md` ("The allow-list"), `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-11-19 — Rename, pin and archive a session from the console

- **What:** Each session in My DSH and Team DSH has a menu that pins it, renames it, copies its ID and archives or restores it, through DSH's own `session/rename` and `workspace/pinSession`, `unpinSession`, `archiveSession` and `unarchiveSession`, which the plugin's allow-list now passes with exactly their fields. `session/list` items carry the plugin's `teamwork: { pinned, archived }`, read into `SessionSummary.marks`: pinned sessions list after those waiting on the member, archived ones hide under "Archived". `@dsh-teamwork/relay-client` adds `renameSession`, `pinSession` and `archiveSession`.
- **Why:** The console could not tell its sessions apart ("Greeting" after "Greeting") or clear old ones away, and its list disagreed with DSH's sidebar, which hides archived sessions.
- **Breaking:** None. A computer whose plugin predates the mark offers only the copy.
- **Upgrade:** Update the DSH Teamwork plugin on each computer for the menu.
- **Refs:** `docs/tech/relay.md` ("The allow-list"), `packages/relay-client/src/dsh-sessions.ts`, `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-11-19 — My DSH and Team DSH: a foldable session list, DSH's composer layout

- **What:** The open computer lists its newest six sessions on one line each, with **Show all** for the rest, and folds them away from the arrow on its row. A new session waits in the middle of the column with its folder and preset above the message box; the box's bottom row holds the paperclip on the left and the model, effort and a round Send or Stop on the right, as DSH's own input bar does, and moves to the foot once the session starts. A new session and the session it becomes are one view, so the address taking its id no longer redraws the conversation. The column is wider (`max-w-4xl`).
- **Why:** A long session list pushed the other computers out of reach, the new-session screen left most of the column empty, the composer's controls did not follow DSH's, and starting a session flashed its first message twice.
- **Breaking:** None. `NewSession` is gone from `dsh-session.tsx`: `Conversation` takes `sessionId` "" for a new session, with `name` and `started`, and a caller keys it by computer.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx`, `docs/tech/relay.md` ("My DSH in the web console").

## 2026-11-19 — An unknown /relay address answers JSON

- **What:** A `/relay/` path no route claims answers `404 {"error":"not_found"}`, as an unknown `/api/` path does, instead of the console's page with 200. With Team DSH offline that includes `GET /relay/shared`, which the phone app read as JSON and failed on.
- **Why:** A client reading the relay's JSON got HTML and a parse error rather than an error it could handle.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/httpapi/server.go`, `TestTeamDSHOffline` in `server/relay/relay_test.go`.

## 2026-11-19 — An admin deletes a team; a member removes an offline computer

- **What:** `DELETE /api/teams/{teamId}` lets a team's admin delete it with everyone in it, the team's name typed back as `confirm`; the console offers it at the foot of Members. `DELETE /relay/hosts/{id}` lets a member forget one of their own computers, once it is offline, with its pairing codes and every pairing to it (`host_online` while it is connected); My DSH offers it on an offline computer. `confirmation_mismatch` is now worded for either confirmation.
- **Why:** A team could end only with its admin's account, and a computer's record, a stale one left by signing in again included, could not be removed at all.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** ADR 0056, `docs/tech/relay.md` ("My DSH in the web console"), `server/internal/team/account.go`, `server/relay/relay.go`.

## 2026-11-19 — A session shows a turn that failed

- **What:** `@dsh-teamwork/relay-client` reads DSH's `turn/end` with an error into a `failed` conversation item (`message`, and `noModel` when the session had no model to call), and the console and the phone show it in the conversation, a missing model with where to choose or add one. A prompt refused as `model_unavailable` (no model, no key on that computer, or a removed team model) now says so and where to choose another.
- **Why:** A turn that failed, most often a session with no model, ended with nothing on screen, so a message seemed to go unanswered.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `packages/relay-client/src/dsh.ts`, `apps/web/src/pages/team/dsh-session.tsx`.

## 2026-11-19 — The model catalogue lookup is a package an edition can call

- **What:** The Models.dev and OpenRouter lookup and the USD/CNY rate behind `POST /api/teams/{teamId}/model-metadata/lookup` move from `internal/httpapi` to the exported `server/modelmeta` (`Search`, `ExchangeRate`), which adds `Endpoints`: the upstreams OpenRouter routes a model to, each with its own price. The route and its answers are unchanged.
- **Why:** The hosted edition's operator console fills its catalogue from the same sources, and should not keep a second parser of them.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/modelmeta`, `docs/tech/architecture.md` ("Live model form suggestions").

## 2026-11-19 — Pages sit under Team resources, called "shared pages" in Chinese

- **What:** The console's Pages entry moves from after My DSH to right under Team resources in Workspace, and its Chinese name becomes "shared pages" (the entry and the page's heading); English keeps "Pages".
- **Why:** Pages are the team's own assets, beside its resources, and a member who reads teammates' pages without running a DSH finds them near the top; "page" alone said nothing in a console of pages.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `docs/tech/pages.md`.

## 2026-11-19 — A funded route states its own bounds

- **What:** `edition.FundingQuote` adds `MaxInput`, `MaxOutput` and `Body`: a funded call is bounded by its route's stated limits (`usage.RouteBounds`, the DeepSeek adapter's checks with those limits) instead of only direct DeepSeek, and the route adds upstream fields no caller may send. `FundingSettlement` adds `UpstreamCost`, the upstream's own `usage.cost`; the observer also reads OpenRouter's `cache_write_tokens`. `edition.Host` adds `Seal` and `Unseal` for an extension's own secrets under `PROVIDER_KEYS_SECRET`. The gateway's forwarded fields are `usage.ChatFields`.
- **Why:** An edition could fund DeepSeek and nothing else; hosted models through OpenRouter need their own bounds, a routing object and the price OpenRouter charged.
- **Breaking:** An edition's quote must state `MaxInput` and `MaxOutput`, or the call is refused.
- **Upgrade:** Nothing for a community instance.
- **Refs:** `docs/adr/0054-a-funded-route-states-its-bounds.md`, `docs/tech/usage-budgets.md`, `server/edition/funding.go`.

## 2026-11-19 — Pages are shared with chosen members or the team

- **What:** A page's owner shares it with **Only me**, **Specific members** of the team or **Everyone in the team** (`PUT /api/teams/{teamId}/pages/{id}/sharing`), renames it (`PATCH …/{id}`), restores an old version as a new one (`POST …/versions/{n}/restore`) and deletes it (`DELETE …/{id}`, collecting objects no other page names). Readers find pages under **Shared with me** (`?list=shared`) and add versions. The team's admin lists every page under **All** (`?list=all`), narrows its sharing (`403 page_sharing_widened` for anything that admits someone new) and deletes it, but reads its content only where it is shared with them. `GET …/pages/{id}` adds `access`, `members` and `via`. A Team DSH opens a page for the session's starter (`…/view?starter=`). The plugin's `teamwork_page` gains `open`.
- **Why:** Step 4 of `docs/tech/pages.md`: a team's pages are shared within it and never outside it.
- **Breaking:** None.
- **Upgrade:** Nothing; `page_members` came with the first migration.
- **Refs:** `server/internal/pages/sharing.go`, `apps/web/src/components/page-share.tsx`, `docs/tech/pages.md`.

## 2026-11-19 — The console shows pages agents publish

- **What:** A conversation on My DSH shows a card for each page the agent published with the plugin's `teamwork_page` tool; the card opens the page in a panel beside the conversation. **Pages** under Workspace lists the reader's own pages of the team, newest first, and shows one with its versions, each served sandboxed from its view address. `@dsh-teamwork/relay-client` reads the tool's `meta.teamworkPage` into a `page` conversation item and row.
- **Why:** Step 3 of `docs/tech/pages.md`.
- **Breaking:** A client that switches over `ConversationItem` or `Row` kinds meets a new `page` kind (the hosted edition's cloud sessions and phone app draw it in their own change).
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/page-viewer.tsx`, `apps/web/src/pages/team/team-pages.tsx`, `packages/relay-client/src/dsh.ts`.

## 2026-11-19 — The server keeps pages agents publish, private to their maker

- **What:** A new `internal/pages` and four tables (`pages`, `page_versions`, `page_files`, `page_members`): a DSH plugin, computer or host token publishes a page (an HTML page and its files, a Markdown document or an SVG) with `POST /api/teams/{teamId}/pages` and adds versions on top of the current one (`…/{id}/versions`, `409 page_stale` otherwise); a member lists their own (`GET …/pages`), reads one (`GET …/pages/{id}`) and gets a one-hour view address (`POST …/versions/{n}/view`). Files are stored once per team by digest under `teams/{teamId}/pages/` in the existing object store, 16 MiB a version and 2 GiB a team. `/p/{token}/` serves them under a CSP sandbox without `allow-same-origin`, re-checking the reader on every request, from `CONTENT_URL` when set. Pages are private; sharing, the console and the plugin's tool follow.
- **Why:** Step 1 of `docs/tech/pages.md`: what agents make in sessions becomes the team's, viewable on any device without the page acting as its viewer.
- **Breaking:** None. The relay's "no session content on the server" now excepts published pages (ADR 0052).
- **Upgrade:** The migration applies at start. Optional `CONTENT_URL`: an origin on a domain of its own, pointed at the same server; the server refuses one on `APP_URL`'s registrable domain.
- **Refs:** ADR 0052, ADR 0053, `docs/tech/pages.md`, `server/internal/pages`.

## 2026-11-19 — The phone's pairings say when each computer was last seen

- **What:** `GET /relay/pairings` (and every pairing the relay returns) adds `hostLastSeenAt`, the host's `last_seen_at`, null for a shared DSH that never connected; `@dsh-teamwork/relay-client`'s `Computer` adds `lastSeenAt`.
- **Why:** The phone app says how long an offline computer has been away, as the web console does; it knew only that it was offline.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/relay/pairing.go`, `packages/relay-client/src/live.ts`, `docs/tech/relay.md`.

## 2026-11-19 — My DSH follows each computer's state

- **What:** My DSH's list says whether each computer is online, as a green or grey dot and word (the web app gains the `--success` token for it), and whether this browser is paired with it, and is read again every ten seconds. The open computer's header puts its name, system and DSH version on the left and its state, with when it was last seen, in a pill on the right. The open computer's page shows one state at a time: offline, not paired (pairing), connecting, unreachable (with a retry), its PIN, and only then sessions and the composer; a session's address opened while the computer is not ready shows that state instead.
- **Why:** An offline computer this browser had paired with opened straight to the composer, with only a red "offline" line above it, and the list did not say it was offline.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/my-dsh.tsx`, `docs/tech/relay.md`.

## 2026-11-19 — The DSH plugin's panel shows preset avatars

- **What:** The plugin's Teamwork panel draws each team preset's avatar, the assistant's included, in place of its generic icon. The plugin cannot import `@dsh-teamwork/shared`, so it keeps a byte-for-byte copy of `avatars.ts` (`src/web/avatars.ts` in its repository); the plugin end-to-end suite here fails when the two differ (`server/e2e/avatars_test.go`), so a change to the library is copied there in the same working session.
- **Why:** The console and the phone showed a preset's avatar; the panel in DSH, where most sessions start, did not.
- **Breaking:** None.
- **Upgrade:** Release the plugin.
- **Refs:** `server/e2e/avatars_test.go`, `docs/design.md` ("Preset avatars").

## 2026-11-19 — Provider marks in their makers' colours

- **What:** Each provider's mark is drawn in its maker's own colours and gradients (LobeHub's colour icons; OpenAI, Anthropic, xAI, Ollama and OpenRouter stay black) on a new `--mark-plate` tile, light in both themes, in the console, on the home page's diagram and in the phone app. `PROVIDER_MARKS` now holds shapes and gradients instead of single-colour paths, and the web app's `MarkSvg` draws one.
- **Why:** Single-colour marks were hard to tell apart; a maker is recognised by its colours.
- **Breaking:** `PROVIDER_MARKS` entries change shape (`MarkArt`), so every client drawing one changes with it.
- **Upgrade:** Nothing; the phone app's colours ship with its next build.
- **Refs:** `packages/shared/src/providers.ts`, `apps/web/src/components/provider-mark.tsx`, `docs/design.md` ("Icons").

## 2026-11-18 — A computer's sessions run over any link; the console's session parts take their client

- **What:** `@dsh-teamwork/relay-client` splits a computer's sessions (list, follow, start, prompt, answer, configure, upload) from the relay into `dsh-sessions.ts`: `createDshSessions` runs them over any `DshLink` (a unary call, a stream, a close), and the live relay is one such link. `bridgeValue` reads a plugin bridge's `{ status, body }` answer. The web console's session parts (`dsh-session.tsx`) speak to `SessionClientContext`'s client when a page provides one, and to this browser's relay otherwise. `relayed.ts` (`receiveRelayed`, `relayedPending`, `answerRelayed`), which only the hosted edition's cloud sessions used, is removed.
- **Why:** The hosted edition's Cloud DSH, a member's own computer its server reaches without the relay, uses the same screens as My DSH instead of a thinner copy.
- **Breaking:** An edition importing `relayed.ts` moves to `createDshSessions` over its own link.
- **Upgrade:** Nothing.
- **Refs:** `packages/relay-client/src/dsh-sessions.ts`, `apps/web/src/pages/team/dsh-session.tsx`, `docs/tech/relay.md`.

## 2026-11-18 — A computer's operating system, and My DSH's devices page

- **What:** The plugin's relay hello adds `os` (`macos`, `windows` or `linux`; any other value is refused 4400, none is allowed), stored in the new nullable `relay_hosts.os` and refreshed on every connection. `GET /relay/pairings` adds `hostOs` and `GET /relay/hosts` adds `os`; `@dsh-teamwork/relay-client`'s `Computer` adds `os`. My DSH shows each computer's operating system and, beside it, the number of devices paired with it, which opens a devices page of its own (`/teams/{teamId}/my-dsh/{hostId}/devices`) where each is removed; the computer's page no longer lists them.
- **Why:** A member with several computers tells them apart by their system, and the devices were folded away under a computer's sessions, where nobody looked for them.
- **Breaking:** None: a plugin that sends no `os` connects as before and its computer shows none.
- **Upgrade:** The migration `relay_host_os` runs at start. A computer shows its system once a plugin that reports it (the release after 0.11.3) reconnects.
- **Refs:** `server/relay/protocol.go`, `apps/web/src/pages/team/my-dsh.tsx`, `docs/tech/relay.md`.

## 2026-11-18 — Presets have avatars

- **What:** A preset carries `avatar`, the id of one of 18 vector avatars in `@dsh-teamwork/shared` (`avatars.ts`), which the web console and the phone app both draw: an abstract emblem of a role, a few flat shapes in paper and one accent on the role's own plate (team assistant, finance, administration, HR, marketing, sales, engineering, product, legal, design, support, operations, project management, training, development, research, data analysis, writing). The preset editor chooses one (a blank preset starts with a random one, a template with its role's, a new team assistant with `assistant`); the presets page, Team resources, review diffs and the DSH session bar show it. A preset with none, or one a client does not know, shows one picked from its name. The server checks only the id's shape (`^[a-z][a-z0-9-]{0,39}$`); the plugin passes it to the relay's session configuration.
- **Why:** Presets were text-only, hard to tell apart in a list or on a phone, and a team hands work to a preset as to an expert.
- **Breaking:** None; the field is optional and readers ignore it.
- **Upgrade:** Nothing. Release the plugin for the avatar to reach the phone and My DSH.
- **Refs:** `packages/shared/src/avatars.ts`, `apps/web/src/components/preset-avatar.tsx`, `docs/design.md` ("Preset avatars").

## 2026-11-18 — The listed providers are named as Models.dev names them

- **What:** The console's provider list (`PROVIDER_CATALOG`) uses Models.dev's provider ids as each provider's id and default name in the team (`deepseek`, `openai`, `alibaba-cn`, `moonshotai-cn`, `zhipuai`, `volcengine`, `minimax-cn`, `siliconflow-cn`, `openrouter`), at the address Models.dev states (DeepSeek moves to `https://api.deepseek.com`); OpenAI, which Models.dev gives no address, and MiniMax, whose address there is its Anthropic API, keep their OpenAI-compatible ones. `modelsDevId` is gone: a provider's name is the namespace its models' limits and prices are read under, and a renamed second account is matched by address. The display names' message keys follow the ids.
- **Why:** One id for a provider in the team and in its public reference, so a model maps straight to its metadata and price.
- **Breaking:** A provider connected earlier under `qwen`, `moonshot`, `zhipu`, `doubao`, `minimax` or `siliconflow` keeps its name and still reads Models.dev through its address; one renamed from DeepSeek at `…/v1` now searches every Models.dev provider for its exact model ids. Reconnect it to take the new name.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/lib/provider-catalog.ts`, `docs/tech/architecture.md`, the `/docs` admins page.

## 2026-11-18 — Providers and models by their logos; publishing a model sets its rate

- **What:** `@dsh-teamwork/shared` holds the marks of the mainstream model makers and providers (OpenAI, Anthropic, Gemini, DeepSeek, Qwen, Kimi, GLM, Doubao, MiniMax, Llama, Mistral, Grok, Ernie, Hunyuan, Step, Baichuan, SiliconFlow, OpenRouter, Ollama; LobeHub's icons, MIT) and `providerMark`, which picks one from a model's id, name, provider or address. The console shows them wherever it names a provider or a model (models, team resources, presets, usage, My usage, a DSH session's model menu, whose `Select` options take an icon), as does the home page's diagram, whose `provider-logos.ts` is gone. Publishing from a provider's list looks each ticked model up as it is ticked and publishes it with the limits and reference rate its agreeing public reference states (a missing cache rate charged as uncached input), so it can be called at once; the per-model form in that dialog is gone, kept for a model ID typed by hand. The models page lists models with no rate and fills them all from reference prices in one click, and a rate dialog for an unpriced model opens filled. `mountWeb` takes `models`, a section an edition shows first on the models page for the models it supplies.
- **Why:** A team admin published a model and then had to open a second form per model to price it before anyone could call it; and a model was a name with no sign of whose it is.
- **Breaking:** `CatalogProvider` loses `mark`.
- **Upgrade:** Nothing.
- **Refs:** `packages/shared/src/providers.ts`, `apps/web/src/components/provider-mark.tsx`, `apps/web/src/pages/team/models.tsx`, `apps/web/src/lib/model-metadata.ts`, `docs/design.md` ("Icons"), `docs/tech/architecture.md`, the `/docs` admins page.

## 2026-11-18 — The sign-in page is redesigned

- **What:** `/sign-in` is a split screen: the navy plate with the title and a layered sea beside a form that lists each OAuth door the server reports in `doors` (Google today, with its four-colour G), then the email door. The code step becomes *Check your email* with a six-digit field and a *Send a new code* link; the password field can be shown; an instance whose first account is unclaimed points to the setup link; errors and pending buttons are visible as such.
- **Why:** The page was a bare card that did not look like the product and gave no feedback while a request ran.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/sign-in.tsx`, `docs/design.md`.

## 2026-11-18 — Browser analytics send page views and nothing else, whatever the project enables

- **What:** The browser's PostHog client turns off heatmaps, dead clicks and web vitals in its own config, and its filter (`scrubEvent`) drops every event but `$pageview`. Before, a PostHog project with those switched on in its settings made the client send `$web_vitals` and heatmap events.
- **Why:** `docs/ops/analytics.md` and the hosted privacy policy promise page views only; the project's remote settings could break that promise without a code change.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/lib/analytics.ts`, `docs/ops/analytics.md`.

## 2026-11-18 — A new session from the console lands in the team's default workspace

- **What:** `teamwork/configuration` gains `teamDirectories`, each synced team's default workspace on the computer, which the member sets in the plugin's panel under My teams (the folder DSH was started in until then). `relay-client`'s `createSession` takes a `teamId` and, naming no folder, starts there ahead of the latest session's folder (`defaultDirectory`); My DSH passes the console's team. `latestDirectoryOf` is removed.
- **Why:** A member in several teams keeps each team's work in its own folder; a phone or browser should open there without a choice each time.
- **Breaking:** None. A plugin that sends no `teamDirectories` behaves as before.
- **Upgrade:** Nothing; the plugin release that sends it is `@dsh-teamwork/dsh-teamwork` after 0.11.3.
- **Refs:** `packages/relay-client/src/session-config.ts`, `docs/tech/relay.md`, the plugin's `src/team-workspaces.ts`.

## 2026-11-18 — Team DSH is offline

- **What:** The server no longer mounts any Team DSH route: `/api/teams/{teamId}/shared-hosts…`, `/api/teams/{teamId}/shared-archive…`, `/relay/shared…` are 404, a host token opens nothing on the relay, and no member reaches a shared host. The console drops **Team DSH** from Workspace and Team assets, the home page drops its Team DSH card, and the `/docs` site drops the Team DSH guide and every mention of it. The code, the tables and the tests stay: `relay.Extension` takes `teamDSH`, false in the binary, true in the tests.
- **Why:** The feature is being reconsidered before anyone relies on it.
- **Breaking:** A running Team DSH loses its relay connection and cannot renew its host token; the one it holds still reaches `GET /api/configs` and the gateway until it expires, within the hour. Its plugin's `share` commands fail with 404.
- **Upgrade:** Nothing.
- **Refs:** `server/relay/relay.go`, `docs/tech/shared-dsh.md`.

## 2026-11-18 — An open console survives a deploy

- **What:** A request under `/assets/` for a file the build does not hold is a 404 instead of the console's HTML; the console reloads itself once when a chunk fails to load (`vite:preloadError`), and a route that still throws shows a reload card in the reader's language instead of React Router's developer page.
- **Why:** A tab opened before a deploy asked for its old chunks, got HTML back, and showed "Failed to fetch dynamically imported module".
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/web/web.go`, `apps/web/src/app.tsx`.

## 2026-11-18 — My usage replaces My submissions in the workspace; overruns apart from calls to resolve

- **What:** The workspace's sidebar lists **My usage** (`/teams/{teamId}/my-usage`) where **My submissions** was: the limits that apply to the reader, a period's (7, 30 or 90 days) calls, points and tokens, points by day and by model, and the latest calls with a CSV, for everyone, an admin's own included. My submissions stays at `/submissions`, a link on **Team resources** (its Chinese label now matches the English), which now holds every way to submit: upload a plugin, import a preset file, write a preset. A new `GET /api/teams/{teamId}/usage/stats` serves the page, scoped as the usage list is. The team summary adds `overruns` (calls past their hold, which suspend budgeted calls on their route) and no longer counts them in `unresolved`; the team overview lists them second, after unpriced models.
- **Why:** Submissions are sent rarely and followed from where they are sent; a member's own spend and limits had no page at all.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/my-usage.tsx`, `server/internal/usage/stats.go`, `docs/tech/usage-budgets.md`.

## 2026-11-18 — Every model call needs a reference rate

- **What:** The gateway refuses a call on a team model that has no reference rate for the provider and upstream model it calls now, whether or not a budget applies: `403 model_unpriced`, before any hold or upstream request. It replaces `budget_model_unpriced`. `GET /api/teams/{teamId}/summary?scope=team` adds `unpricedModels`; the team overview lists them first among what waits, getting started counts a model ready only once it is priced, and the models page marks each and leads with **Set rates**. Edition-funded models are unaffected.
- **Why:** Points must be known for every call, not only where a cap is set; unpriced calls also filled the admin's list of calls to resolve with ones nothing depended on.
- **Breaking:** A team with a model that has no rate, or whose rate was set for another upstream model, has its members' calls on that model refused until an admin sets one (zero is allowed). Clients reading the old error code see `model_unpriced`.
- **Upgrade:** Set a rate on every team model. Nothing else.
- **Refs:** ADR 0050, `server/internal/usage/admission.go`, `server/internal/usage/service.go`.

## 2026-11-18 — Admins land on a team overview; the home is everyone's own

- **What:** A team's console now opens an admin on **Team overview** (`/teams/{teamId}/overview`, heading Team management): what waits on the team, its last 30 days, getting started, its resources and the instructions for a new member. The workspace's **Home** moves to `/teams/{teamId}/home` and is the reader's own for everyone, admins included: their submissions under review, the limits that apply to them (said, not linked to a page a member cannot open), their own figures, the team's recent updates, and the DSH steps folded once their DSH has called. `/teams/{teamId}` redirects by role. `GET /api/teams/{teamId}/summary` returns the caller's own by default; `scope=team` returns the team's and needs an admin.
- **Why:** The home mixed an admin's team view with a member's own, so an admin could not see their own use and a member's budget alarm linked to a page that sent them home.
- **Breaking:** `GET …/summary` without `scope` now answers an admin with their own figures; the console asks for `scope=team`.
- **Upgrade:** Nothing.
- **Refs:** ADR 0049, `apps/web/src/pages/team/overview.tsx`, `server/internal/httpapi/usage.go`.

## 2026-11-18 — A Team DSH's audit records survive a crash

- **What:** The plugin appends each audit record to a journal on the DSH's disk as it is made, instead of holding up to a minute of them in memory, and seals what a stopped process left at the next start, never the same batch twice.
- **Why:** A crash of the plugin lost the records of the minute before it, a gap in the record the admin relies on.
- **Breaking:** None; the archive's format (ADR 0045) is unchanged.
- **Upgrade:** Release the plugin.
- **Refs:** the plugin's `src/audit-archive.ts`, `docs/tech/shared-dsh.md` ("The audit archive").

## 2026-11-18 — The web console chooses a model's reasoning effort

- **What:** Beside the model on My DSH and Team DSH, a model that advertises reasoning efforts offers them (or its own default), for a new session and for an idle one, through `teamwork/selectModel`, as the phone app does.
- **Why:** The browser could choose a model but not how hard it reasons.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx` (`SessionSettings`), `docs/tech/relay.md`, the `/docs` members page.

## 2026-11-18 — The web console sends files

- **What:** On My DSH and Team DSH, a paperclip beside the composer adds files (the plugin's own limits and kinds), cards above the message show and remove them, and Send uploads them through the plugin's upload calls and submits them with the message, or alone; a message's files show in the conversation. The transfer rules move from the phone app into `@dsh-teamwork/relay-client` (`attachments.ts`), which both use. The web console transfers at Send; the app keeps transferring on selection.
- **Why:** Only the phone app could send a file to a computer.
- **Breaking:** None.
- **Upgrade:** Nothing; a plugin that takes no files shows no paperclip.
- **Refs:** `packages/relay-client/src/attachments.ts`, `apps/web/src/pages/team/dsh-session.tsx` (`useFiles`), `docs/tech/relay.md` ("File attachments"), `docs/tech/shared-dsh.md`, the `/docs` members page.

## 2026-11-18 — The web console chooses a session's folder, preset and model

- **What:** On My DSH and Team DSH, a new session offers the computer's folders, presets (one it cannot run yet shown with why, and not chosen) and models beside the composer before its first message, and a started session shows its folder and preset and changes its model while idle, for that session alone, as the phone app does. The console's `Select` gains disabled options.
- **Why:** The browser could only start a session with the computer's defaults, in its latest folder, and never change a session's model.
- **Breaking:** None.
- **Upgrade:** Nothing; a plugin that reports no configuration leaves the defaults, as before.
- **Refs:** `apps/web/src/pages/team/dsh-session.tsx` (`SessionSettings`), `docs/tech/relay.md`, `docs/tech/shared-dsh.md`, `/docs` members page.

## 2026-11-18 — Long sessions open from the phone and web (My DSH and Team DSH), and follows come back by themselves

- **What:** The plugin's bridge makes every frame it sends a phone or browser fit the encrypted channel's 1 MiB message: long strings are cut short, and a snapshot or `session/page` keeps its newest records and says `hasMore`. `@dsh-teamwork/relay-client` reads older history through `session/page` (`RelayClient.older`, the `older` event, `SessionState.earlier`), shown as "Show earlier messages" on the Team DSH page; and a follow whose socket, channel or computer went away retries with backoff and reopens with a fresh snapshot instead of ending.
- **Why:** A session with large tool output produced a snapshot over 1 MiB, which closed the channel, so it could never be opened remotely; and any dropped socket left the page showing an error until it was reopened.
- **Breaking:** `SessionState` has a required `earlier` and `RelayClient` an `older` method, so every implementation of either (the phone app's demo client) adds them.
- **Upgrade:** Release the plugin with this change; the oversized-snapshot fix lives there.
- **Refs:** `docs/tech/relay.md`, `packages/relay-client/src/live.ts`, the plugin's `src/bridge.ts` (`fitFrame`).

## 2026-11-18 — A device says what it is when it pairs

- **What:** The relay client takes the device it runs on (`device`: `ios`, `android` or `web`) and says it in `pairHello` and `shareJoin`, so a computer's Devices page can name each paired device: iOS phone, Android phone or Web browser. The console says `web`. My DSH and `/docs` point to the panel's page by its new name, Devices.
- **Why:** The plugin's panel said phone for every paired device, browsers included.
- **Breaking:** None; a computer whose plugin is older ignores the field, and a device paired before shows no kind.
- **Upgrade:** Nothing.
- **Refs:** `packages/relay-client/src/live.ts`, `apps/web/src/lib/relay.ts`; the plugin's `src/phone-security.ts`.

## 2026-11-18 — Team DSH is in every team's Workspace

- **What:** Workspace lists **Team DSH** in every team, not only once a member may reach one. Where the server has not enabled Team DSH for the team, the page says what it offers and that the platform operator enables it, sending an admin to support and a member to their admin; an admin of an enabled team with none is pointed to Team assets. `GET /relay/shared` adds `unavailableTeamIds`, and `@dsh-teamwork/relay-client`'s `sharedHosts()` answers `{ hosts, unavailableTeamIds }`.
- **Why:** The feature was invisible to the teams it was meant to reach first.
- **Breaking:** `sharedHosts()` answers an object instead of an array; its callers in this repository and the closed mobile app are updated.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/team-dsh.tsx`, `server/relay/access.go`, `docs/tech/shared-dsh.md`.

## 2026-11-18 — A Team DSH guide, and the console's key card says what comes next

- **What:** A new `/docs/team-dsh` page, in English and Chinese, takes an admin from installing DSH on a server to a member's first session, in shell commands (`dsh-teamwork share …`), with day-to-day tasks and troubleshooting; the admins page's Team DSH section now points to it. The console's Team DSH page links to it, and the key card shows the command in both forms (DSH's command input and a shell) and the steps that follow.
- **Why:** Admins setting up a Team DSH on a server had the commands scattered across three pages and a key card with one command.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/content/docs/{en,zh-CN}/team-dsh.md`, `apps/web/src/pages/team/team-dsh-hosts.tsx`.

## 2026-11-18 — A pasted pairing code keeps its last letter

- **What:** My DSH's pairing code field drops spaces before it holds the code to six characters, so a code pasted as the panel shows it ("PQP WGG") arrives whole.
- **Why:** The field's length limit cut the seventh character, the code's last letter, before the space was removed.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/my-dsh.tsx`.

## 2026-11-18 — My DSH opens the computer a pairing code came from

- **What:** When the code typed on one computer's page came from another of the member's computers (two records may share a name: two DSHs on one machine), My DSH now opens the computer the pairing belongs to once it confirms, instead of waiting on the first. Computers sharing a name show a short id beside it.
- **Why:** A member with two records named alike paired one and was left waiting on the other.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/my-dsh.tsx`.

## 2026-11-18 — My DSH says when pairing broke instead of waiting

- **What:** Pairing a browser on My DSH no longer waits forever when the encrypted channel to the computer fails before it accepts: it says so and starts again with a new code. A new e2e test pairs `packages/relay-client`, as the console runs it, with the plugin's own pairing code.
- **Why:** A member saw "approve this browser on the computer" stay on screen after approving it there.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/my-dsh.tsx`, `server/e2e/personal_pairing_test.go`.

## 2026-11-18 — An edition can choose which teams run a Team DSH

- **What:** `edition.Host` gains `GateTeamDSH` and `TeamDSHAllowed`. Where an edition sets a gate, a team it does not admit cannot create or rotate a Team DSH key (`403 team_dsh_unavailable`), its DSH gets no host token, and its members reach none; `GET /api/teams/{teamId}/shared-hosts` adds `available`, and the console's Team DSH page says the team is not enabled and offers no key. A self-hosted server sets no gate, so nothing changes there.
- **Why:** The hosted service opens Team DSH to chosen teams first, while its security is proven in use.
- **Breaking:** `GET /api/teams/{teamId}/shared-hosts` answers `available` beside `hosts`.
- **Upgrade:** Nothing.
- **Refs:** `server/edition/edition.go`, `server/relay/shared.go`, `server/relay/access.go`, `docs/tech/shared-dsh.md` ("Who may run one").

## 2026-11-18 — A Team DSH member can start a first session

- **What:** A computer's `teamwork/configuration` answer carries `directories`: the folder DSH was started in, then its workspaces. The relay client starts a new session in the reader's latest folder, else the first one offered, and accepts only those (`startableDirectories` in `packages/relay-client`), so the console's Team DSH page and the phone app work for a member with no session yet. On a Team DSH the plugin refuses a member's `session/create` in any other folder. `/docs` says to start `dsh web` in the project folder, and on pnpm 11 to let DSH's profile take a release from today and skip unneeded build scripts.
- **Why:** A client took the folder only from the reader's own sessions, and a Team DSH shows a member only theirs, so a new member got "no project folder on the machine" and could not start at all.
- **Breaking:** None. An older plugin offers no folders, so nothing changes against it.
- **Upgrade:** Update the plugin to 0.11.1 on each Team DSH, and restart DSH in the project folder.
- **Refs:** the plugin's `src/shared-owner.ts`; `packages/relay-client/src/session-config.ts`, `src/live.ts`; `docs/tech/shared-dsh.md`; `apps/web/content/docs/{en,zh-CN}/install.md`.

## 2026-11-18 — My DSH: a member's own computers in the web console

- **What:** Workspace → My DSH (`/teams/{teamId}/my-dsh`) lists the member's own computers, listed once one has connected. The browser pairs with one as the phone app does (code, safety code, approval on the desktop), unlocks it with the PIN, and drives its sessions end to end encrypted; each computer's devices, every phone and browser paired with it, are listed and removable. The relay adds `GET /relay/hosts` for the console's session, and `DELETE /relay/pairings/{id}` from that session revokes any pairing of the member's to their own computers (ADR 0048); an app token stays handset-scoped. Team DSH and My DSH now share their columns, conversation and PIN gate (`apps/web/src/pages/team/dsh-session.tsx`), and their shared messages moved to `team.dsh`. `/docs` (members) describes it.
- **Why:** A member could reach their own computers only from the phone app, and could remove a lost phone only at the desktop.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/adr/0048-the-console-manages-every-device.md`, `docs/tech/relay.md` ("My DSH in the web console").

## 2026-11-18 — Everything clickable shows the hand

- **What:** Buttons, menu items, options, disclosure summaries and the labels of checkboxes and file inputs show the pointer cursor from the base styles of the web app and of `/manage`; disabled ones keep the arrow. The per-component `cursor-pointer` classes are gone.
- **Why:** Tailwind 4 leaves buttons on the arrow, so most of the console looked unclickable on hover.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/globals.css`, `apps/manage/src/globals.css`, `docs/design.md` ("Component rules").

## 2026-11-18 — A question mark beside Team DSH says what it is

- **What:** The Workspace entry Team DSH carries a question mark whose hint says where the DSH runs, who manages it and who sees what (`nav.hints.teamDsh`). An edition's team page may carry one too (`TeamPage.hints`, per language).
- **Why:** Team DSH and the hosted edition's Cloud DSH sit side by side and read alike; the hint tells them apart.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `apps/web/src/lib/edition.ts`.

## 2026-11-18 — A DSH can be run and managed from a Linux shell

- **What:** `/docs` describes installing DSH and the plugin on a Linux server (DSH needs its exact prerelease version) and the plugin's new `dsh-teamwork` command. It does what the Teamwork panel does against the DSH running on that machine, with no browser: the server, sign-in by pasted code, status, sync and sign-out, phone pairing (a QR code in the terminal, accepted after comparing the safety code), and a Team DSH's `share` actions (enable, audit-key, status, members, invite, unlock, disable). The plugin now keeps its files in `$DSH_HOME/dsh-teamwork/` (else `~/.dsh/dsh-teamwork/`) instead of the directory DSH was started from.
- **Why:** A DSH on a server, a Team DSH above all, has no desktop: the only way in was an SSH tunnel to DSH's web UI; and a Team DSH started from another directory lost its key, roster and PIN locks.
- **Breaking:** With the plugin release carrying this change, a signed-in DSH signs in again, and a Team DSH needs a new key (**Rotate key**) and fresh invites: files left in the old start directory are not moved.
- **Upgrade:** Update the plugin (`dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork`), and on a server install its commands with `npm install -g @dsh-teamwork/dsh-teamwork`.
- **Refs:** the plugin's `src/teamwork-cli.ts` and `src/control-socket.ts`; `apps/web/content/docs/{en,zh-CN}/{install,commands,admins}.md`.

## 2026-11-18 — Shared DSHs are Team DSH, used in Workspace and managed under Team assets

- **What:** The console, `/docs` and every message call a shared DSH "Team DSH" in both languages. Using one and managing one are separate pages: Workspace's `/teams/{teamId}/team-dsh[/{computerId}[/{sessionId}]]`, listed in the navigation only when the team runs one the member may reach, lists the DSHs a member may reach, their sessions on the open one and the conversation in three columns, joins by invite and starts a session with its first message; Team assets' `/teams/{teamId}/team-dsh-hosts`, for the admin, keeps keys, access and the archive. `/teams/{teamId}/shared-hosts` is gone. A team page may fill the area beside the sidebar (`TeamPage.fill`, and the open pages' own `fill`), full height on a phone too.
- **Why:** "Shared DSH" read like the Workspace's "team shared" page, and a member's page mixed in the admin's keys and archive.
- **Breaking:** A bookmark to `/teams/{teamId}/shared-hosts[/…]` no longer opens. The API is unchanged.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/team-dsh.tsx`, `apps/web/src/pages/team/team-dsh-hosts.tsx`, `docs/tech/shared-dsh.md`.

## 2026-11-18 — Team resources has a new Chinese name

- **What:** The Workspace page listing what the team provides has a new zh-CN name, "team shared" rather than "team resources" (`team.nav.resources` in `zh-CN.json`); English stays "Team resources". `/docs` (zh-CN) follows.
- **Why:** In Chinese, "team resources" and the admin's "Team assets" group read as the same thing.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/messages/zh-CN.json`, `apps/web/content/docs/zh-CN/members.md`.

## 2026-11-18 — Team management folds at the foot of the sidebar

- **What:** The console sidebar's top group is **Workspace** (was Work), still the only one a member sees. A team admin's pages move to **Team management** at the foot of the sidebar, folded by default and opened by itself on one of its pages, in two groups: **Team assets** (models, presets, plugins, review, history), what the team publishes to its members' DSHs, and **Members and spend** (members, usage, budgets). An edition's `mountWeb` team page names its `group` (`work`, `assets` or `people`) in place of `audience`.
- **Why:** Nine management pages in one group under the work pages read as one flat list; folding them away at the foot keeps the workspace apart, and the two groups follow the two jobs an admin does.
- **Breaking:** An edition's team page passes `group` instead of `audience` (`admin` becomes `setup` or `people`).
- **Upgrade:** Nothing.
- **Refs:** ADR 0043, `apps/web/src/components/team/console-shell.tsx`, `apps/web/src/lib/edition.ts`.

## 2026-11-18 — Shared DSHs are finished: the panel, and the last decisions

- **What:** The plugin's Teamwork panel manages shared mode as `/teamwork share` does: turn it on with a team host key, set the audit key, see the members who may reach the DSH with their devices and locks, make an invite (link and QR code), unlock a member, turn it off. `docs/tech/shared-dsh.md` now describes what was built, with three decisions: the archive costs a team nothing on the hosted service with no limit, a deleted account's records stay in the team's archive, and a team may have any number of shared DSHs.
- **Why:** The last part of the shared DSH work, and the open questions it left.
- **Breaking:** None.
- **Upgrade:** Update the plugin for the panel.
- **Refs:** `docs/tech/shared-dsh.md`, the plugin's `src/web/TeamworkPanel.tsx` and `src/panel.ts`.

## 2026-11-18 — Every server sends the phone app its sign-in code

- **What:** `/plugin` accepts the official app's `redirect_uri`, exactly `dshteamwork://sign-in`, on every server with no setting, and nothing else beside the plugin's loopback address; `MOBILE_REDIRECT_URI` is removed, and the session's `mobileRedirectPrefix` is now `appRedirect`, that exact address. `/docs` tells self-hosters the app connects to their server.
- **Why:** The official app reaches self-hosted servers (ADR 0044, ADR 0046), which should need no variable whose only value is the app's own scheme.
- **Breaking:** A `redirect_uri` that merely started with the old prefix is refused. A deployment's `MOBILE_REDIRECT_URI` is ignored.
- **Upgrade:** Remove `MOBILE_REDIRECT_URI` where it is set.
- **Refs:** ADR 0046 (supersedes ADR 0010), `server/internal/wire/auth.go`.

## 2026-11-18 — Members reach a shared DSH from the web console

- **What:** **Shared DSHs** in the team console now shows every member the shared DSHs they may reach; pasting an invite joins this browser, and `/teams/{teamId}/shared-hosts/{computerId}` is the member's own sessions there, with the PIN, the conversation, answers and sending, end-to-end encrypted through the relay with a non-extractable WebCrypto key kept in IndexedDB. The relay admits the console by its session cookie: HTTP routes when no Bearer is sent (writes only from this site), and `/relay/phone` without a token only when the upgrade's `Origin` is `APP_URL`. `edition.Host.Session` no longer opens a session whose account still has an admin-set first password. The relay client gains `sharedHosts()` and each computer's `hostId`. `/docs` describes it.
- **Why:** Step 7 of `docs/tech/shared-dsh.md`: a member needs no phone to use the team's shared DSH.
- **Breaking:** An extension's session check refuses an account with an unchanged first password, as every core route already did.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/pages/team/shared-dsh.tsx`, `apps/web/src/lib/relay.ts`, `packages/relay-client/src/web-identity.ts`, `server/relay/relay.go`, `docs/tech/relay.md`.

## 2026-11-18 — The relay's client is an open package

- **What:** `packages/relay-client` (`@dsh-teamwork/relay-client`) holds the client side of the relay, moved from the closed phone app: the encrypted channel (the plugin's `secure-channel.ts`, byte for byte), the relay's frames, the live client with a WebCrypto AES-GCM default, DSH's Remote API read into session shapes, and the pure rules a session screen draws by. `server/e2e` now joins a shared DSH, is refused while locked and sets a PIN through this client, and checks its channel against the plugin's.
- **Why:** The web console becomes a relay client too (`docs/tech/shared-dsh.md`, step 7), and one copy serves both clients.
- **Breaking:** None.
- **Upgrade:** `pnpm install`.
- **Refs:** `packages/relay-client`, `docs/tech/relay.md`.

## 2026-11-18 — A shared DSH keeps an archive only the team's admin can read

- **What:** A shared DSH seals every frame its members exchange with it to the admin's audit key (HPKE, one-minute or 1 MiB segments in a signed hash chain) and uploads the segments to `POST /relay/shared/archive`; the server keeps them in `shared_archive_segments` until the team is deleted and cannot open them. The console's **Shared DSHs** page lists each archive and downloads it (`GET /api/teams/{teamId}/shared-archive[/{hostId}]`); `dsh-teamwork-audit keygen` and `read`, in the plugin's package, make the key and open a download. A shared DSH admits no member until `/teamwork share audit-key` is set. `/docs` describes it.
- **Why:** The team keeps a record of what members do on its machine without the server reading it (ADR 0045, `docs/tech/shared-dsh.md`).
- **Breaking:** A shared DSH already admitting members admits nobody new until its admin sets an audit key.
- **Upgrade:** One migration per dialect creates `shared_archive_segments`; the binary applies it at start. Update the plugin, then run `dsh-teamwork-audit keygen` and `/teamwork share audit-key` in each shared DSH.
- **Refs:** ADR 0045, `server/relay/archive.go`, the plugin's `src/audit-archive.ts` and `src/audit-cli.ts`.

## 2026-11-17 — A PIN locks every phone's channel to a DSH

- **What:** The plugin keeps a four-digit PIN per member (on a personal computer, its one owner) and refuses every call and stream from a phone's channel until the member sets or gives it, and again after fifteen idle minutes; five wrong PINs lock the member until `/teamwork share unlock <email>` or `/teamwork pin reset` clears it. The server sees none of it: the PIN goes inside the encrypted channel. `/docs` lists the two commands, and `server/e2e` has a joining member refused until they set a PIN.
- **Why:** A second lock on a phone that already proved its key (`docs/tech/shared-dsh.md`, "The PIN").
- **Breaking:** A phone app without the PIN screen can no longer use a computer whose plugin has it; both update together.
- **Upgrade:** Update the plugin and the app together.
- **Refs:** `docs/tech/shared-dsh.md`, the plugin's `src/pin-lock.ts`.

## 2026-11-17 — The relay admits members to a shared DSH

- **What:** A shared DSH's plugin connects to the relay with its host token and is sent who may reach it (`members`) at hello and at every ping; it cannot ask for a pairing code. Members list the shared DSHs they may reach (`GET /relay/shared`) and start a pending pairing with one (`POST /relay/shared/{hostId}/join`), which the DSH confirms once it has checked their invite. A team admin sets who may reach each one, the whole team or listed members (`PUT /api/teams/{teamId}/shared-hosts/{id}/members`, the console's **Access**); anyone taken off the list, or out of the team, loses their pairings with it. Deleting a shared DSH closes its socket.
- **Why:** Members reach a team's shared DSH through the server's list as well as the DSH's own roster (ADR 0044, `docs/tech/shared-dsh.md`).
- **Breaking:** None.
- **Upgrade:** One migration per dialect adds `shared_hosts.access` and `shared_host_members`; the binary applies it at start.
- **Refs:** `server/relay/access.go`, `docs/tech/relay.md`, `docs/tech/shared-dsh.md`. The plugin's roster, invites (`/teamwork share invite`, `members`) and session-owner filter land with it; `server/e2e` drives a member joining by invite. A pairing as the relay lists it now carries `userId`.

## 2026-11-17 — The relay is open: phone pairing and shared DSHs on every server

- **What:** The relay moved from the hosted edition into `server/relay`, an extension every binary's main imports: `GET /api/relay`, the `/relay/plugin` and `/relay/phone` sockets, phone pairing (`/relay/pair`, `/relay/pairings`), push through Expo, and shared DSHs (`/api/teams/{teamId}/shared-hosts`, `/relay/shared/challenge`, `/relay/shared/token`). Its tables (`relay_hosts`, `relay_pairing_offers`, `relay_pairings`, `shared_hosts`) join the open schema. The console gains **Shared DSHs** under collaboration, and `/docs` describes it.
- **Why:** A team's shared DSH must work on a self-hosted community server (ADR 0044).
- **Breaking:** None on a community server. The hosted service's pairings and shared hosts are not carried over (its own entry).
- **Upgrade:** One migration per dialect creates the relay's tables; the binary applies it at start. The plugin needs its shared-mode version for `/teamwork share`.
- **Refs:** ADR 0044, `server/relay`, `docs/tech/relay.md`, `docs/tech/shared-dsh.md`, `apps/web/src/pages/team/shared-hosts.tsx`.

## 2026-11-17 — The relay and shared DSHs join the community edition

- **What:** A decision, and the plan for it: the relay (phone pairing and end-to-end encrypted forwarding), shared DSHs and their audit archive move from the hosted edition into the open server and web app, and the closed phone app reaches any server. Nothing has moved yet; `docs/tech/shared-dsh.md` orders the work.
- **Why:** A team's shared DSH must work on a self-hosted community server (ADR 0044).
- **Breaking:** None yet. When the relay moves, the hosted service's pairings and shared hosts are not carried over.
- **Upgrade:** Nothing.
- **Refs:** ADR 0044, `docs/tech/shared-dsh.md`, `docs/tech/community-edition.md`.

## 2026-11-17 — Host tokens for a shared DSH

- **What:** A fourth sealed token kind, `auth.HostBearer`, minted only by an edition through `Host.MintHostToken` for a shared DSH: one team, no person, at most an hour. `GET /api/configs` returns that team alone (role `member`) and the gateway calls its models; no other route opens it. Its calls are recorded with `usage_requests.host_id` and an empty `user_id`, held to the team's and providers' budgets and to no member's; usage entries carry `hostId`, and the console's usage list names such a row "Shared DSH". `edition.FundingAdmission` gains `HostID`, so an edition funding hosted models sees which calls are a shared DSH's.
- **Why:** A team's shared DSH must sync its team and call its models without belonging to any member (ADR 0047).
- **Breaking:** `gateway.Completions` takes a `gateway.Caller` instead of a user id and team.
- **Upgrade:** One migration per dialect adds `usage_requests.host_id`; the binary applies it at start.
- **Refs:** ADR 0047, `server/internal/httpapi/identity.go`, `server/internal/gateway/gateway.go`, `server/internal/usage/admission.go`.

## 2026-11-17 — The home page explains shared workflows and team assets

- **What:** The opening copy explains sharing team models and workflows, with a labeled DSH plugin copy field. Both languages drop the edition label, and the English opening copy uses tighter type and spacing. Both languages share the same horizon position. The header links to the Teamwork plugin on GitHub. The first chapter gives an overview of how the whole team uses DSH, and the diagram shows Cloud DSH as a separate workspace in limited trial. Collaboration uses three steps and a review screenshot to show how an updated market research preset reaches the team. Team assets shows workflows from several roles and sample version records with approval actions, reviewers, and times. Desktop, browser, and phone are presented side by side. The phone preview matches the other frames on desktop and shows a status bar and check marks for iOS and Android. The open page shows shared DSH access by invitation, and the collaboration section covers sharing both workflows and a working environment. Governance answers three questions managers ask about budgets, security, and access. The pricing section compares free community self-hosting, prepaid model usage on Teamwork Cloud, and inquiries for enterprise private hosting. The home FAQ addresses plugin installation and compatibility, pricing, self-hosting, and how Teamwork handles conversations and provider keys.
- **Why:** Give each section one purpose and make the main story quicker to read.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`, `docs/design.md`.

## 2026-11-17 — The home page follows the whale from the surface to the seabed

- **What:** The home page pairs the logo’s indigo fluke with a white sky, two cloud banks and a blue engraved sea. The upper chapters use pale grounds before the dive into navy. Two traveling swells bend the engraved water around the whale fluke. The lower-right dive link scrolls smoothly to the opening chapter, *one person's work*. The opening fluke is engraved diagonally down to the right. A horizontally hatched humpback crosses behind the middle chapters, with a slow stroke that builds from its back to its tail. A viewport of open water separates the solitary whale from the other scenes during fast scrolls. Three solid whale silhouettes gather above a quiet, flat seabed, with a subdued blue-gray upper whale, a slightly darker second whale and an ink-blue calf. Tighter spacing above the closing invitation and two shallow sediment layers lead into a compact footer with the whale logo and name on the left and navigation on the right. Its rightmost link is underlined, points up and scrolls back to the surface. The layout follows the same dive on phones, with still artwork for reduced motion.
- **Why:** The brand's dive connects a member's work with the assets the team keeps, while each product section stays readable.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/sea.tsx`, `docs/design.md`.

## 2026-11-17 — The home page's first screen, redrawn around what a team gains

- **What:** The first screen fills the window with the hero centred above the wave line, and every section widens to `max-w-7xl`. Its left side is the title, one sentence and the plugin to copy (*Create a team* stays in the header; the three pillars are gone). The diagram keeps its layout with a compact hub listing the four features, each with one line of value; the lines carry no words. An amber pulse loops the story (the admin publishes, every member's card ticks, a call goes out to a model), and hovering a feature dims what it does not involve. The upstream column is one list of mainstream providers by their logos (Anthropic, OpenAI, DeepSeek, GLM, Kimi, and your own), copied from LobeHub's icons into `provider-logos.ts`; the phone shows the app's logo, and the Chinese page names its people in Chinese.
- **Why:** The old first screen read as an architecture diagram with crowded copy; a first-time visitor should see in one look that a team configures once and everyone gets it, under control.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/home.tsx`, `topology.tsx`, `provider-logos.ts`, `sea.tsx`, `apps/web/src/globals.css`, `docs/design.md` ("The landing page's first screen").

## 2026-11-17 — A language switch in the home page's header

- **What:** The home page's header carries the language menu beside the theme button, opening downwards; the footer keeps its own.
- **Why:** A visitor who lands in the wrong language can switch without scrolling to the foot of the page.
- **Breaking:** None
- **Upgrade:** Nothing
- **Refs:** `apps/web/src/public/controls.tsx`, `apps/web/src/public/home.tsx`.

## 2026-11-17 — Model information and reference prices fill in one click

- **What:** **Fill from public catalog** (model forms) and **Fill reference prices** (the rate form, estimated-cost basis) fill at once from the one catalog entry whose id is the model's own, and a note says where the values came from, what changed and, for prices, the exchange rate and its date, with an undo. No match, or the same id at several providers, changes nothing and offers a picker. The price multiplier is gone. `POST /api/teams/{teamId}/model-metadata/lookup` no longer requires `provider`; for Models.dev, one the catalog does not name searches every provider by exact id.
- **Why:** Choosing a source, a provider and a candidate before anything filled was slow for the common case, and a team's rates are its own budget shares, not resale prices that need a multiplier.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/model-metadata.tsx`, `server/internal/httpapi/model_metadata.go`, `docs/tech/usage-budgets.md`.

## 2026-11-17 — The team console is work first

- **What:** A team's sidebar has two groups: Work for everyone (Home, Team resources, My submissions, an edition's work pages) and Team management for its admin alone (models, presets, plugins, Review, history, members, usage, budgets); a member opening a management page is sent home. Team resources lists the models (with their rates), presets and plugins, and is where a member proposes a preset or a change to one. A member leaves from the team switcher. An edition's team page (`mountWeb`) names its `audience`, `work` or `admin`, and may give `visible(team)`, answered by the edition's own API, for a page only some teams have. `GET /api/teams/{teamId}/submissions` takes `mine=true`.
- **Why:** Most people who open a team work in it; cloud sessions, for every member of a team the operator admits, are the first edition work page.
- **Breaking:** An edition's `mountWeb` team page must name its `audience` (`work` or `admin`), and may give `visible(team)` for a page only some teams have. Members no longer see usage, budgets, history, or the models, presets and plugins management pages.
- **Upgrade:** Nothing.
- **Refs:** ADR 0043, `apps/web/src/lib/edition.ts`, `apps/web/src/components/team/console-shell.tsx`, `apps/web/src/pages/team/resources.tsx`.

## 2026-11-17 — Editions can store objects in the server's store

- **What:** `edition.Host.Objects` lends an edition the server's own object store (the data directory, or the `ARTIFACT_STORAGE_PROVIDER=s3` bucket) under keys `teams/{teamId}/{kind}/{id}`, beside the plugin archives and never among them (`plugins` is refused). `Put`, `Open` (a missing object is `fs.ErrNotExist`) and `Delete`; nil on a management process.
- **Why:** The hosted edition keeps each cloud session's record after its VM ends, in the store that already holds plugin archives rather than in a bucket of its own.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** ADR 0042, `server/internal/artifactstore`, `server/edition/edition.go`.

## 2026-11-17 — `apps/web`, one development address, and editions compose the web app

- **What:** The user frontend is `apps/web` (`@dsh-teamwork/web`) and the shared management app `@dsh-teamwork/manage`. `pnpm dev` runs the edition's outermost Go server on :3800 with `DEV_VITE=1`, which takes the console, its modules and the public pages from the web Vite on :3810 and `/manage` from the management Vite on :3811; Go sources, migrations and embedded JSON restart the server. An edition's web app composes the open one through `mountWeb` (`@dsh-teamwork/web/app`): it adds routes and team pages, replacing an open one at the same path, and adds or replaces public pages by file name, which the server now serves generically (`/{name}` from `{name}.{locale}.html` or `{name}.html`, also in the sitemap). `Host.SetWebConsole` hands the server an edition's web build. `Host.AddTeamPage` and the session's `teamPages` are removed.
- **Why:** One origin in development, as in production, so the web app and the management console run together and the public pages' routing exists once, in Go; and closed member pages become routes in the open console's shell rather than separate apps (ADR 0041).
- **Breaking:** `apps/console`, `@dsh-teamwork/console` and `@dsh-teamwork/manage-core` are gone; use the new paths and names. `GET /api/auth/session` no longer has `teamPages`, and editions lose `Host.AddTeamPage` (the closed billing page moves into the closed web app in the same change). Without legal pages, `/privacy` and `/terms` are the console's like any unknown path, rather than 404.
- **Upgrade:** Run `pnpm dev` and open `http://localhost:3800`; nothing else listens for the browser. Production builds and deployment are unchanged.
- **Refs:** ADR 0041 (supersedes 0028), `scripts/dev.mjs`, `server/scripts/dev.mjs`, `server/internal/web/web.go`, `apps/web/src/app.tsx`, `apps/web/scripts/vite-pages.mjs`, `apps/web/scripts/prerender.mjs`.

## 2026-11-17 — Live model metadata and price form suggestions

- **What:** Team model publication/editing can query Models.dev or OpenRouter, select a reference model and apply context/output limits and image support. Known domestic providers default to their Models.dev China-specific namespaces. Rate forms automatically convert supplier USD prices using live Frankfurter USD/CNY FX, apply a multiplier and round suggestions up to readable values. The plugin respects the saved optional `vision` flag.
- **Why:** Administrators can fill model specifications and reference prices without copying them manually or entering exchange rates.
- **Breaking:** None. Existing configurations keep their values and unknown capabilities remain unspecified.
- **Upgrade:** Nothing. No migrations, scheduled jobs, local catalog, persistent cache or upstream associations.
- **Refs:** `server/internal/httpapi/model_metadata.go`, `apps/web/src/components/team/model-metadata.tsx`, `docs/tech/architecture.md`, `docs/tech/usage-budgets.md`.

## 2026-11-17 — Presets are listed as rows, and a plugin pin needs only its package

- **What:** The console's presets are one list of rows instead of two columns of cards, as `docs/design.md` asks of lists; the templates below stay cards. Pinning a plugin asks for the npm package and version first, and its name defaults to the package.
- **Why:** Uneven card heights, and a name field that was easy to fill with the wrong thing.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/console/src/pages/team/presets.tsx`, `apps/console/src/pages/team/plugins.tsx`.

## 2026-11-17 — The landing page's first screen: three pillars, a diagram, and real screens below

- **What:** The hero drops its two buttons and its install card. On the left: one sentence, the three pillars (collaborate, govern, everywhere), *Create a team* with the plugin's package to copy, and a line to the install guide. On the right: a left-to-right diagram of how a team uses DSH Teamwork (`apps/console/src/public/topology.tsx`). Real captures of DSH Desktop's Teamwork panel, the web console, the phone app, the review comparison and the usage page, one set per language in `apps/console/public/home/`, now illustrate the *Everywhere*, *Collaborate* and *Govern* sections, replacing their text-only cells and the terminal transcript.
- **Why:** The first screen repeated the top bar's actions, buried installing, and showed no product; screens crowded into it were too small to read.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/console/src/public/home.tsx`, `apps/console/src/public/topology.tsx`, `docs/design.md`.

## 2026-11-17 — The console names its terms and offers only what the instance can do

- **What:** The Chinese console translates Provider and Key with the terms `/docs` already uses, instead of leaving them in English. Usage explains points (the team's own measure of cost, CNY 1 = 1,000 points at the reference rates, counted by budgets) and that a provider still bills its own key directly, in place of "BYOK". A budget form on an instance that sends no email offers no notification choice and creates the policy notifying nobody. A new budget reports "Budget created", not "updated". English budget labels write "token" in lower case, and the Chinese home page's eyebrow is no longer forced to capitals.
- **Why:** Terms a reader did not know, a mixed-language Chinese screen, and an email option that could never send.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/console/src/messages/`, `apps/console/src/pages/team/budgets.tsx`, `apps/console/content/docs/*/admins.md`.

## 2026-11-17 — A provider key is checked before it is saved; a new member is not asked for the password just used

- **What:** `POST /api/teams/{teamId}/providers/check` reads a model list with a typed address and key without saving either. The console calls it before connecting or re-keying a provider, so a key the provider answers 401 or 403 to (`provider_key_rejected`, also from `model-catalog`) or a refused address stays on the form beside its field. `provider_address_refused` is replaced by its reason: `provider_address_private`, `provider_address_plain_http`, `provider_address_unresolved`. A session that signed in with an admin-set password changes it without the current one (`ChangePassword.current` is optional; the session's user gains `changeWithoutCurrent`); a session issued before an admin reset still needs it. After that change a member in one team lands in it. The first password and the plugin's code have copy buttons; the plugin's authorization page names the account and how many teams it reaches, and offers Cancel. A wrong `/setup` token is `setup_link_invalid`, no longer `setup_closed`.
- **Why:** A wrong key was announced as connected; a refused address did not say why; a new member retyped a twenty-character password they had just used; the authorization page did not say who was being authorized.
- **Breaking:** `provider_address_refused` is gone; a client matching it matches the three reasons.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/team/network.go`, `server/internal/team/providers.go`, `server/internal/auth/auth.go` (`FirstPasswordProven`), `apps/console/src/pages/team/models.tsx`, `apps/console/src/pages/plugin.tsx`, `docs/tech/architecture.md`.

## 2026-11-17 — A new team's assistant is named in its creator's language

- **What:** Creating a team names its built-in assistant, and writes its description, in the creator's language by the pages' rule (profile, cookie, `Accept-Language`): `Acme assistant` in English, the Chinese form in Chinese. It was always the Chinese suffix. `web.ViewerLocale` is exported for the route, and `team.Service.CreateTeam` takes the locale.
- **Why:** English consoles and the now bilingual DSH panel showed every new team's assistant with a Chinese name.
- **Breaking:** None. Existing assistants keep their names; an edition calling `CreateTeam` passes a locale.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/team/assistant.go`, `server/internal/team/assistant.json`, `docs/tech/shared-resources.md`.

## 2026-11-17 — Analytics count pages only; the app's token can delete the account

- **What:** The server sends nothing to PostHog any more: the `user_signed_up` and `profile_updated` events and `server/internal/analytics` are gone. The browser stays cookieless and anonymous and now sends `$pageview` only, with page leaves off. `DELETE /api/profile` also takes a Bearer token with the email typed back, so the phone app can delete the account in place; the `browser_only` refusal is gone.
- **Why:** No tracking of what a person or an account does; the App Store requires in-app account deletion.
- **Breaking:** PostHog receives no account events from now on; queries over them stop growing. A plugin token can delete its account given the account's email.
- **Upgrade:** Nothing. `POSTHOG_KEY` keeps its meaning for the browser.
- **Refs:** ADR 0040, `docs/ops/analytics.md`, `apps/console/src/lib/analytics.ts`.

## 2026-11-17 — The operator console follows the visual system

- **What:** The operator console's rail ends in the operator's initial, the theme and signing out, with the address only on hover; `@dsh-teamwork/manage-core` exports the console's custom `Select` (`./components/ui/select`) so an edition's pages draw no native select. The landing page's Chinese install line names DSH Desktop's menu as the app does, `Plugins → Add plugin`.
- **Why:** The last screens that printed an email in the chrome or drew a native select; the install line now matches the plugin's own guide.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/design.md`, `apps/manage/src/components/layout/sidebar.tsx`, `apps/manage/src/components/ui/select.tsx`.

## 2026-11-17 — People can delete their own account, and an admin can hand the role over

- **What:** `DELETE /api/profile` (browser session, email typed back as `confirm`) deletes the account, its identities, password and memberships, and every team it is alone in with all of that team's rows and artifact bytes. It is refused (`admin_of_shared_team`) while the account administers a team with others in it; `POST /api/teams/{teamId}/members/{userId}/admin` hands the admin role to a member, and the caller becomes a member. Editions hear `TeamDeleted` and `AccountDeleted` through `Host.SubscribeTeams` and may refuse. The account page gets a Delete account section; the members page gets Make admin.
- **Why:** Deletion was by email only, and a team's one admin had no way to leave it.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** ADR 0039, `server/internal/team/account.go`, `apps/console/src/pages/account.tsx`.

## 2026-11-17 — The review and history pages show changes field by field

- **What:** `GET /api/teams/{teamId}/submissions` takes a `state` filter. Sharing and review opens on the review queue for an admin (on a member's own submissions otherwise), with the other view one tab away; submitting a preset or a plugin is a dialog with a drop zone (a plugin archive is still inspected in the browser and checked by digest); each submission is a row that opens to show its change field by field against the live version, and approve, reject (reason required) and withdraw confirm in a dialog. Versions and backups is a timeline with one row of filters (kind, resource, author, any / 7 / 30 days / a custom range of whole days); the live version is marked, any other shows what restoring it would change, and restoring confirms in a dialog that links to review.
- **Why:** Both pages were native file inputs, raw JSON side by side and inline confirmations.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/console/src/pages/team/sharing.tsx`, `apps/console/src/pages/team/history.tsx`, `apps/console/src/lib/config-diff.ts`, `docs/tech/shared-resources.md`.

## 2026-11-17 — A management process no longer prints or accepts the first-account link

- **What:** With `SERVICE_ROLE=manage`, the server no longer prints `/setup?token=…` at start and no longer serves `POST /api/auth/setup`. The combined and user processes keep both, so a single-process install's first run is unchanged.
- **Why:** A management service with no email door fell back to passwords and wrote a live first-account link into its log on every start, where a hosting provider's log viewer shows it, although its accounts are claimed on the shared database where members sign in.
- **Breaking:** None for a single-process install. A split install claims its first account on the user process.
- **Upgrade:** Nothing. A link already printed by a management process stops working there once it is updated.
- **Refs:** `server/app/app.go`, `server/internal/httpapi/server.go`, `docs/tech/system-management.md`.

## 2026-11-17 — Computer tokens for a cloud computer's plugin

- **What:** A new kind of sealed Bearer, the computer token: one member, one team, at most an hour, minted only through `edition.Host.MintComputerToken` for a member of that team. `GET /api/configs` returns that team alone for it, the model gateway refuses any other team's model, and every other route treats it as nobody. Membership is re-read on every request.
- **Why:** An agent in a cloud computer can read the plugin's token; a member's 30-day plugin token would let it act as the member everywhere.
- **Breaking:** None. `Gateway.Completions` takes the caller's team scope.
- **Upgrade:** Nothing.
- **Refs:** ADR 0038.

## 2026-11-17 — A redesigned /teams, a wider landing page, a theme switch and one select

- **What:** `/teams` gets the site's top bar and footer, team cards (initials on navy, with overview, models and members one click away) grouped by role, a welcome with the first steps for a person with no team, and create/join in dialogs; an `?invite=` link opens the join dialog filled in. The landing page widens from `max-w-5xl` to `max-w-6xl`. A theme button switches between light and dark (the system's setting until a person chooses; the choice is kept in `localStorage` under `theme`, the instance console's key, whose own picker drops its "system" option) and sits in the top bar and footer of the landing page, the docs and `/teams`, and beside the account in a team's sidebar; the first paint follows it. The person is shown by their avatar: a team's sidebar ends in a row of avatar, name and role (after Router9 Studio's rail) and top bars show the avatar alone, both leading straight to a new account settings page (`/account`: name edited in place, email, language, light or dark, password where the instance holds passwords, your teams, sign out). The account dropdown is gone, and the email is printed only on that page. Every native `<select>` is replaced by one custom select (`components/ui/select.tsx`), the language picker included; the public pages draw the same look without React. The old picker's menu was transparent (`bg-popover` is not a token); it now uses the card surface.
- **Why:** The teams page was a narrow column with forms always open, the theme could not be chosen, and native selects broke the visual system.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/console/src/pages/teams.tsx`, `apps/console/src/lib/theme.ts`, `apps/console/src/components/ui/select.tsx`, `apps/console/src/public/controls.tsx`, `docs/design.md` ("Colour", "Component rules").

## 2026-11-17 — The team overview opens with what waits on you

- **What:** `GET /api/teams/{teamId}/summary` returns, scoped to the caller, the last 30 days' calls and points, calls left unpriced, calls an admin must resolve, budget mail that failed, budget windows past a notice threshold (80, 95, 100 %), the caller's quota summary and submissions awaiting review. The console's overview opens with that list (each row links to the page that deals with it) and a strip of figures, keeps the getting-started checklist only until it is done, and explains joining in three steps with a copyable message for new members. An admin's sidebar marks "Sharing and review" with an amber dot while submissions wait.
- **Why:** The overview counted configuration rows and could not say what needed doing.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/usage/summary.go`, `apps/console/src/pages/team/overview.tsx`, `docs/tech/usage-budgets.md` ("API and console").

## 2026-11-17 — Editions can register meters with the budget engine

- **What:** An edition registers its own kinds of usage (`edition.Host.RegisterMeters`): it holds points for a member before metered work starts and settles the measured quantity and its points afterwards, in the same windows, reservations and transaction as model calls, with its funding participant. Team and member point budgets bound them; provider budgets and token limits do not. `usage_requests` gains `meter` and `quantity`; the usage API's entries gain `meter`, the CSV export gains `meter`, `quantity` and `unit`, and the console's Usage page names a metered row by its labels. An unsettled hold is marked lost and stays held; an administrator cannot resolve a metered row.
- **Why:** The hosted edition's cloud computers must count against the same member and team budgets as model calls, without a second budget engine.
- **Breaking:** None. The CSV export has three more columns at its end.
- **Upgrade:** One migration, applied at start. Nothing else.
- **Refs:** ADR 0036, `docs/tech/usage-budgets.md` ("Edition meters").

## 2026-11-17 — Documentation at /docs, and a one-line install on the home page

- **What:** Every instance publishes user documentation at `/docs` in English and Chinese: an overview, installing the plugin (Desktop, CLI and web, signing in, choosing the server, common problems), setting up a team, working in one, the command reference, and running your own server. Pages are Markdown in `apps/console/content/docs/{locale}/`, prerendered with the other public pages and served in the viewer's language like the home page; the sitemap lists them. The home page's first screen now shows one line for installing from DSH Desktop and links to the full guide; its header and footer link the docs, and the self-hosting guide button opens `/docs/self-hosting`. The community edition is no longer described as installable from npx, which is not published.
- **Why:** Installing the plugin is the step everything else depends on, and it needs more than a first screen can hold.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/console/src/public/docs.tsx`, `apps/console/content/docs/`, `server/internal/web/web.go`, `CLAUDE.md` ("Language", "In this repository").

## 2026-11-17 — The landing page tells the team story; the console's sidebar is grouped

- **What:** The home page is rewritten around "from super individual to super team": what changes when a team shares its agents, every platform the team works on (terminal and web console available, the mobile app on the hosted service, DSH in the cloud marked as coming), collaboration (presets, plugins, the team assistant, share and review), governance (budgets, usage, keys, membership) and, on the deep floor, the team's assets (versions, restore, export). Its primary call is "Create a team", with "Run it yourself" beside it. Narrow screens get a section menu. The FAQ no longer says a person can be in one team only, and states where provider keys really live. The team console's sidebar groups its pages into Team assets, Collaboration and Governance, gives each page its own icon, moves the account, password, language and sign-out into one menu, and becomes a sheet on narrow screens.
- **Why:** The page described only configuration sync, while usage, budgets, reviewed sharing, history and the assistant had shipped; and the flat nine-item sidebar mixed what a team publishes with what it governs.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/console/src/public/home.tsx`, `apps/console/src/components/team/console-shell.tsx`, `docs/design.md` ("Component rules").

## 2026-11-16 — Neutral black-and-white palette with navy and amber accents

- **What:** The web app and the console drop the warm paper and indigo-tinted scale for neutral greys: black primary buttons in light, white in dark, the same frame as DeepSeek Harness. `--brand` stays navy and marks team identity only; a new `--signal` (amber) marks what needs attention. The landing page drops its navy ocean for a black wave line with the fluke faint behind it and one navy closing band; the console's selected section is a grey fill with a navy bar, and pending reviews carry an amber dot. The share card is drawn on white.
- **Why:** Teamwork lives inside DSH; a neutral frame lets the plugin, the web app and the mobile app read as one product with it, while navy and amber set the team edition apart.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/design.md` ("Colour", "Component rules"), `apps/console/src/globals.css`, `apps/manage/src/globals.css`, `apps/console/src/public/home.tsx`.

## 2026-11-16 — The brand mark's fluke rises from a layered sea

- **What:** The mark's thin wave line becomes a full sea in three tones (deep water, a light surface, two swell bands) that covers the fluke's stalk; the fluke keeps its size and the surface its height. Every icon and logo is re-exported.
- **Why:** The stalk cut off below a thin line read as a severed tail.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** ADR 0035, `docs/design.md`, `docs/brand/icon.svg`.

## 2026-11-16 — Bilingual product documentation and self-hosting guide

- **What:** English-first and Simplified Chinese user READMEs explain team resources, reviewed sharing, service boundaries and supported installation paths. A self-hosting runbook covers retained local/S3 artifacts, verification and consistent backups.
- **Why:** Members and self-hosted teams need a usable first-run path and documentation that distinguishes the published DSH plugin from the unreleased server package.
- **Breaking:** None.
- **Upgrade:** No application migration or configuration change. Documentation checks allow only the requested root Chinese README and its language-navigation label.
- **Refs:** `README.md`, `README.zh-CN.md`, `docs/ops/self-hosting.md`.

## 2026-11-16 — Team-scoped private plugin paths

- **What:** Both storage providers use `teams/{teamId}/plugins/{artifactId}.tgz`. Startup and authenticated reads migrate referenced flat objects with size/SHA-256 verification; `--migrate-artifact-paths` runs the same pass offline.
- **Why:** Team-owned prefixes enable inventory and future cleanup without weakening authorization or losing existing archives.
- **Breaking:** Physical keys change; database identity and API URLs do not. Returning to an old binary requires verified flat copies of uploads made after this upgrade.
- **Upgrade:** Keep database/store backups and existing credentials. Startup verifies/migrates existing records before serving, retaining flat sources; missing or corrupt bytes stop readiness. No schema migration. Keep old copies until old writers retire; no automatic cleanup is introduced.
- **Refs:** ADR 0034, `docs/tech/shared-resources.md`.

## 2026-11-15 — Local and S3 private artifact storage

- **What:** Private plugin uploads, downloads, approval and backups use local-directory or S3-compatible storage. Environment variables select the provider; an offline migration command copies and verifies retained bytes.
- **Why:** Hosted archive files must survive container replacement, while community deployments keep a local default.
- **Breaking:** None; local directory keys and API metadata are unchanged.
- **Upgrade:** Local installations need no change. To select S3, provision a private bucket, configure `ARTIFACT_STORAGE_PROVIDER=s3` and its `ARTIFACT_S3_*` variables, stop writes and run `--migrate-artifacts` against the retained local directory before switching. Preserve database and archive backups together.
- **Refs:** ADR 0033, `docs/tech/shared-resources.md`.

## 2026-11-15 — Edition actions in the instance team directory

- **What:** The shared management console accepts team actions in directory rows and detail headers.
- **Why:** Editions can link a selected team to their operations without copying the directory.
- **Upgrade:** Nothing; the community default is unchanged.
- **Refs:** `docs/tech/system-management.md`.

## 2026-11-15 — Community instance management and explicit service roles

- **What:** Platform owns the shared `/manage` console and administrator API, user/team directories, instance counts and non-secret diagnostics. Editions extend its routes and UI. `SERVICE_ROLE` selects combined, user or management surfaces.
- **Why:** Self-hosted teams need instance administration, while separate operator services must not expose member workloads.
- **Breaking:** Isolated user processes refuse management; management processes refuse team APIs, plugin authorization and model calls. An instance administrator is an explicit `ADMIN_EMAILS` entry, not a team role.
- **Upgrade:** Build both console apps before embedding. Set `ADMIN_EMAILS`; optionally choose `SERVICE_ROLE`. No database migration. Separate user and management services share the database and provider encryption key but retain distinct session secrets.
- **Refs:** `docs/tech/system-management.md`, ADR 0032.

## 2026-11-15 — Reviewed resource sharing and historical backups

- **What:** Members submit preset/plugin creations and updates; admins approve frozen revisions. Direct admin writes share transactional history. Private archives are inspected, digest-pinned and access-controlled. Time-based history supports comparison, resource/dependency export and reviewed restoration, including deleted resources and retained plugin pins. Host-approved assistant tools connect sharing and supported management operations.
- **Why:** Teams need local-resource sharing without granting publication rights, and recoverable updates with exact plugin bytes.
- **Breaking:** Sync adds referenced historical plugin metadata. Publish the matching plugin with the server; new private archives are not public npm packages.
- **Upgrade:** Apply all append-only migrations and persist/back up both the database and the data directory's artifacts. Existing configs receive a legacy baseline before their first edit/deletion. Retained history is not automatically purged.
- **Refs:** `docs/adr/0030-reviewed-resources-and-publication-history.md`, `docs/tech/shared-resources.md`.

## 2026-11-15 — Default team assistant and inherited preset models

- **What:** Team creation includes a uniquely identified assistant preset. Presets may explicitly inherit the session model. The console and plugin preserve this choice, and scoped assistant tools read team resources, usage, budgets and membership or sync configuration.
- **Why:** New teams need an entry point that works before they configure a team model.
- **Breaking:** Config names accept up to 120 characters; preset data adds an exclusive inherited-model choice.
- **Upgrade:** Apply the new migrations on all three dialects and update the plugin with the platform. Existing teams are not automatically modified.
- **Refs:** `docs/tech/shared-resources.md`.

## 2026-11-15 — Linux CI with community distribution checks owned by Platform

- **What:** Both repositories run CI on Linux. Platform packs and smoke-tests npm packages in one job and owns Docker self-host verification; downstream editions retain the full integrated build gate. New runs cancel older runs for the same pull request or branch.
- **Why:** Avoid repeating community packaging and self-host checks in downstream editions, and remove the macOS/Windows runner matrix and artifact transfer between packing and installation.
- **Upgrade:** No runtime or database change. Release artifacts still target all supported platforms; routine CI installation checks exercise Linux only.
- **Refs:** `.github/workflows/ci.yaml`, `docs/tech/community-edition.md`.

## 2026-11-15 — Member quota summaries for companion clients

- **What:** Budget reads include the authenticated member's effective point availability after holds, token-cap status and uncertain usage. Administrator summaries exclude other members and provider-specific caps; reads create no accounting windows.
- **Why:** Companion clients need a small advisory display without reimplementing budget inheritance or claiming a prepaid wallet is a usage allowance.
- **Upgrade:** No schema change. Clients must still handle provider constraints at actual admission and treat an unknown summary as unavailable.
- **Refs:** `docs/tech/usage-budgets.md`.

## 2026-11-15 — Edition team pages in console navigation

- **What:** Installed editions register same-origin team page prefixes and localized labels. Session metadata exposes the entries, the sidebar keeps the selected team, and public sign-in returns load the edition document instead of falling through to the team list.
- **Why:** Separately embedded member apps need a discoverable entry without importing closed code or introducing another authentication flow.
- **Upgrade:** Session responses include an empty `teamPages` array on community installations. Navigation registration grants no API permissions.
- **Refs:** `docs/adr/0028-edition-team-navigation.md`.

## 2026-11-15 — Transactional edition team provisioning

- **What:** Edition subscribers receive actual team creation and member joins inside the public mutation transaction, through an owner-scoped borrowed SQL executor. Creation includes the true creator and emits no additional join. Both member-addition paths propagate callback failure before commit.
- **Why:** Edition records must not be lost after a membership commits or duplicated by browser retries.
- **Upgrade:** No schema change or community subscriber. Handlers run only for new mutations and must keep SQL work short; external work requires an extension-owned durable work item.
- **Refs:** `docs/adr/0026-transactional-team-events.md`.

## 2026-11-15 — Optional model funding shares budget transactions

- **What:** A named edition participant supplies protected model routes and immutable retail quotes, then reserves and settles through the public accounting transaction. The host lends a transaction-bound executor, team permissions and scoped model publication. Missing participants fail closed; BYOK never invokes funding. Hosted reconciliation is operator-only, and every strict request retains its admitted bounds even without a team policy. The console displays protected prices as read-only.
- **Why:** A separate prepaid check can overspend or leave wallet and budget counters inconsistent after failure.
- **Upgrade:** The binary applies the append-only route/bound migrations. Community installations register no funding participant and keep their existing BYOK behavior. No hosted credit or payment processor is activated by this change.
- **Refs:** `docs/adr/0024-atomic-model-funding.md`, `server/edition/funding.go`.

## 2026-11-15 — Community budgets, recovery and usage export

- **What:** Daily/monthly team, per-member default/override and provider point/token caps reserve atomically before dispatch and settle against immutable prices. Policy edits preserve consumption; timezone changes wait for a boundary. The console adds budget management, scoped CSV exports, explicit estimated reconciliation and optional 80/95/100 percent SMTP alerts with retry history. Lost calls retain their holds; observed bound overruns suspend the route until reviewed.
- **Why:** Teams need enforceable usage governance independently of hosted prepaid balances.
- **Breaking:** Enabled hard budgets require a verified route: initially direct DeepSeek text/function calls. Other BYOK routes remain measurable with enforcement disabled. Full-context input reservations are conservative; a small remaining allowance may not admit even a short prompt.
- **Upgrade:** The binary applies the new public migrations. Existing teams have no automatic caps. Configure model reference rates, then budgets. Existing SMTP settings enable budget mail; without SMTP use the console. No wallet or live payment is enabled.
- **Refs:** `docs/adr/0023-community-budget-reservations.md`, `docs/tech/usage-budgets.md`.

## 2026-11-14 — Community model reference prices and usage records

- **What:** Admins publish revisioned model reference rates from Models. The gateway snapshots rates before dispatch, observes JSON/SSE token usage and stores exact reference points; Usage shows team records to admins and only personal records to members. Unpriced and interrupted calls stay explicitly unpriced/pending. Referenced presets use their model's rates. Public schemas/migrations cover SQLite, Postgres and MySQL. Console routes load on demand to keep new administration forms out of the initial bundle.
- **Upgrade:** The binary applies the new public migrations. Set model rates to value future calls; existing calls are not repriced. This slice records usage and does not yet enforce budgets or charge money.
- **Refs:** `docs/adr/0021-community-usage-and-budgets.md`, `docs/adr/0022-reference-usage-accounting.md`, `docs/tech/usage-budgets.md`.

## 2026-11-14 — The Node server is gone; the Go binary is the only server

- **What:** `apps/web` (Next.js and Auth.js), `packages/db` (Prisma, PGlite and their migrations), the server half of `packages/shared` and the parity run are deleted. `packages/shared` keeps the languages and `matchLocale`, which `apps/console` now imports. `pnpm dev:setup` starts Postgres 16 and MySQL 8.4 for the Go suites and prints the four variables they read; `dev:shared`, `dev:web`, `build:web`, the `postinstall` and every `db:*` script but `db:drift` are gone, as are `railpack.json`, `DATABASE_URL` and `SHADOW_DATABASE_URL` in CI, and the PGlite test run. `CLAUDE.md`, the README, `docs/tech/architecture.md` and `docs/tech/community-edition.md` describe the Go server.
- **Why:** Phase 6 of `docs/tech/go-server.md`: the binary serves everything the Node server did (ADR 0014).
- **Breaking:** A local database made by Prisma or PGlite is not read by the binary; there is no move, as the plan decided. Contributors' `.env` files for `apps/web` and `packages/db` no longer do anything.
- **Upgrade:** `pnpm install`; `pnpm dev:setup` for the new dev stack, on volumes of its own, and export what it prints. The old stack's `pgdata` volume is no longer used: `docker volume rm dsh-teamwork-dev_pgdata`.
- **Refs:** `docs/tech/go-server.md`, `docs/adr/0014-one-go-binary.md`, `dev/docker-compose.yaml`.

## 2026-11-14 — The Go server reads PROVIDER_KEYS_SECRET as the Node server did

- **What:** `PROVIDER_KEYS_SECRET` is decoded like Node's `Buffer.from(s, 'base64')`: the standard and URL-safe alphabets, padding optional, whitespace ignored. It must still be 32 bytes.
- **Why:** A key the Node deployment held, copied onto the Go server, stopped it at start: the Go server read only padded standard base64.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/internal/config/config.go`.

## 2026-11-14 — The Go server has an extension point for a closed edition

- **What:** `server/app` runs the server, and `cmd/dsh-teamwork` only calls `app.Main`. `server/edition` is what a closed package registers from its `init`: its own migrations per dialect, applied after the open history and recorded in `schema_migrations` as `<name>:<version>` (a set missing the running dialect stops the start), its routes on the server's mux, and a `stop` the server calls on shutdown before the database closes. The host lends it the database, Bearer and session verification, the same-origin check and an accounts interface. `server/edition/editiontest` serves the real server with extensions mounted, on each reachable database, for closed tests. The language check admits locale files a Go package embeds (`server/**/messages/*.json`); CI and the pre-push hook run every Go module's `e2e` directory; the workspace globs include `premium/server`. The community binary registers nothing.
- **Why:** Phase 5 of `docs/tech/go-server.md`: the closed edition is the same binary with closed packages compiled in (ADR 0014).
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `server/app/`, `server/edition/`, `server/internal/db/migrate.go`, `docs/tech/go-server.md`.

## 2026-11-14 — Self-hosting runs the Go server: npx, release binaries and the image

- **What:** `compose.yaml` runs one container built from `server/Dockerfile` (the console embedded, a static binary on distroless), with the SQLite file and the generated secrets in a volume and no `.env` required; Postgres is no longer part of it, and `DATABASE_URL` in a `.env` beside it points the server at Postgres or MySQL instead. `apps/web/Dockerfile` is gone. A tag `v<version>` runs `.github/workflows/release.yaml`, which publishes `@dsh-teamwork/server` and its five platform packages to npm (`npx @dsh-teamwork/server`), the five binaries with `SHA256SUMS` on a GitHub release, and `ghcr.io/dsh-teamwork/server` for amd64 and arm64. CI also runs the Go suites on SQLite, Postgres 16 and MySQL 8.4, the Go drift check per dialect, the DSH plugin's end-to-end test, and the packed release through `npx` on Linux, macOS and Windows; `server/` is a workspace package, so the gate needs Go.
- **Why:** Phase 4 of `docs/tech/go-server.md`.
- **Breaking:** A self-hosted instance on the old `compose.yaml` keeps its data in the Postgres volume, which the new file no longer starts. Nothing has been released before this, so no instance is known to exist.
- **Upgrade:** Contributors install Go (`server/go.mod`). The repository needs an `NPM_TOKEN` secret, with publish rights to the `@dsh-teamwork` scope, before the first tag.
- **Refs:** `server/Dockerfile`, `server/scripts/pack.mjs`, `server/npm/launcher.js`, `.github/workflows/ci.yaml`, `.github/workflows/release.yaml`, `README.md` ("Self-hosting").

## 2026-11-14 — The Go server serves the whole API, and the console beside it

- **What:** `server/` is the Go binary of ADR 0014, with `apps/console`, a Vite and React console built into it. It serves every route of `apps/web`'s API, described in `api/openapi.yaml`, on SQLite, Postgres or MySQL: the first account's setup link, password sign-in, emailed codes over SMTP, Google (through `github.com/markbates/goth`, at Auth.js's callback path `/api/auth/callback/google`), `/plugin` and the token exchange, teams, members, invitations, configurations, providers, the model catalogue, the profile, `GET /api/configs` and the model gateway, with server analytics to PostHog. An account is no longer its email: an `identities` table records each door, and a Google sign-in with a verified email joins the account that address has. The console has every page of the Next app: sign-in, the teams list and each team's overview, models, presets, plugins and members, and the account with the language picker (`POST /api/locale`). The home page and the legal pages are prerendered at the console's build, home in each language and sign-in state, privacy and terms from `LEGAL_DIR` as before; the binary fills in `APP_URL` where they name the site, and serves `robots.txt`, `sitemap.xml`, the share card and the www/apex redirect. Not deployed: the Node server still serves every instance.
- **Why:** Phases 1 to 3 of `docs/tech/go-server.md`.
- **Breaking:** None. Nothing runs the binary yet.
- **Upgrade:** Nothing. For the binary, when it is deployed: `DATABASE_URL` also takes `mysql://` and `sqlite:///path`, and with none the database is SQLite in the data directory (`--data`, default `~/.dsh-teamwork`), which also holds `secrets.json`, written on first start; `HOST` and `--host` choose the address, loopback by default; `AUTH_SECRET` must be at least 32 characters; `AUTH_EMAIL_FROM`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` keep their meaning; analytics, the server's and the browser's, read `POSTHOG_KEY` and `POSTHOG_HOST` at run time in place of `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST`; `LEGAL_DIR` is read when the console is built (`pnpm --filter @dsh-teamwork/console build`), and `APP_URL` only at run time.
- **Refs:** `docs/adr/0014-one-go-binary.md`, `docs/tech/go-server.md`, `server/`, `apps/console/`, `api/openapi.yaml`.

## 2026-11-13 — The team console gets a sidebar and a page per task

- **What:** `/teams/{teamId}` is a console with a sidebar: a team switcher (every team the person is in, with their role; switching keeps the page), one link per page, and the account. `/teams` groups the person's teams into those they manage and those they joined. Members have their own page, `/teams/{teamId}/members`, as a table with invitations or account creation beside it; a member leaves the team from there. Models have their own page, `/teams/{teamId}/models`: an admin picks a provider from a list of nine OpenAI-compatible ones (DeepSeek, OpenAI, Qwen, Kimi, Zhipu GLM, Doubao, MiniMax, SiliconFlow, OpenRouter), pastes only its key, reads its model list and publishes several models at once; any other provider is entered by address. Each team model shows which presets use it, and a model or plugin a preset still uses cannot be removed (`409 model_in_use`, `plugin_in_use`). Presets have their own page, `/teams/{teamId}/presets`: an admin starts one from three persona templates (writer, data analyst, research analyst) or from nothing, and edits it in three tabs (basics; DSH tools, each required, optional or off, and plugins; persona and method). Plugins have their own page, `/teams/{teamId}/plugins`. `GET /api/teams/{teamId}/model-catalog` now requires `?provider=`. The overview, `/teams/{teamId}`, counts the team's models, presets, plugins and members, gives an admin a four-step setup checklist and members the command to connect DSH, and lists the latest configuration changes.
- **Why:** The single long `/team` page mixed every task; each task now has a page.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `apps/web/src/components/team/console-shell.tsx`, `apps/web/src/app/teams/[teamId]/layout.tsx`, `apps/web/src/lib/provider-catalog.ts`, `apps/web/src/lib/preset-templates.ts`.

## 2026-11-13 — A person may be in several teams

- **What:** A membership is keyed by user and team, so one account can be in any number of teams, admin in some and member in others. The console moves from `/team` to `/teams` (the list, create, join) and `/teams/{teamId}`; the API from `/api/team/*` to `/api/teams/{teamId}/*`, where a team the caller is not in is `404 team_not_found`. The plugin's snapshot moves to `GET /api/configs` and lists every team: `{ teams: [{ teamId, teamName, role, configs }] }`. The gateway resolves a model to its own team and calls that team's provider. Invitation links are `/teams?invite=…`; `no_team` is gone. An admin cannot reset the password of a member who is also in another team (`member_in_other_team`).
- **Why:** One person working for more than one team needed one account per team. ADR 0013.
- **Breaking:** Plugin 0.6 cannot read the new snapshot and stops syncing until upgraded to 0.7.0. Links to `/team` and `/team?invite=…` answer 404. Any script calling `/api/team/*` moves to `/api/teams/{teamId}/*`.
- **Upgrade:** `pnpm db:deploy` (migration `memberships_per_team`: the key becomes `(user_id, team_id)`; existing rows are unaffected). Publish plugin 0.7.0 the same day as this server.
- **Refs:** `docs/adr/0013-one-person-many-teams.md`, `apps/web/src/lib/team.ts`, `apps/web/src/lib/llm-gateway.ts`, `packages/shared/src/team.ts`.

## 2026-11-13 — The DSH plugin gets its sign-in code back on loopback

- **What:** `/plugin` also accepts a `redirect_uri` of `http://127.0.0.1:<port>/…`, on every deployment and with no configuration. Pressing Authorize sends the browser there with `?code=…`, and the `/teamwork authorize <code>` line stays on screen in case it does not arrive. `localhost`, `[::1]`, https and a missing port are refused, and still make the link invalid.
- **Why:** The first sign-in no longer has a copy-and-paste step. The plugin listens on that address from `/teamwork login` (plugin 0.6.0). ADR 0012.
- **Breaking:** Plugin 0.6.0 sends `redirect_uri` on every login, and a server without this change shows its link as invalid. Upgrade the server with the plugin.
- **Upgrade:** Nothing.
- **Refs:** `docs/adr/0012-the-plugin-gets-its-code-back-on-loopback.md`, `packages/shared/src/server/auth/nextauth/plugin.ts`, `apps/web/src/components/plugin-authorize.tsx`.

## 2026-11-13 — A phone app gets its sign-in code back by redirect

- **What:** `/plugin` takes an optional `redirect_uri`. When it starts with the new `MOBILE_REDIRECT_URI`, pressing Authorize sends the browser to `redirect_uri?code=…` instead of showing the code for pasting, and the code stays on screen in case the app does not open. A `redirect_uri` outside the prefix makes the link invalid. With the variable unset, no code is sent anywhere.
- **Why:** The phone app no longer has to paste a long code. ADR 0010.
- **Breaking:** None.
- **Upgrade:** Optional `MOBILE_REDIRECT_URI` on `web`; the hosted service sets `dshteamwork://sign-in`. Self-hosted instances leave it unset.
- **Refs:** `docs/adr/0010-the-app-gets-its-code-back.md`, `packages/shared/src/server/auth/nextauth/plugin.ts`, `apps/web/src/app/plugin/page.tsx`.

## 2026-11-13 — Auth.js takes its origin from APP_URL

- **What:** With `AUTH_URL` unset, `createNextAuth` sets it from `APP_URL`, so Auth.js builds its OAuth callback from the deployment's public origin instead of the request. `AUTH_URL` leaves `apps/web/.env.example`; one still set wins.
- **Why:** Behind Railway's proxy the request names the container (`localhost:8080`), so Google refused the token exchange with `redirect_uri_mismatch` and the browser landed on `https://localhost:8080/sign-in?error=Configuration`.
- **Breaking:** None.
- **Upgrade:** Set `APP_URL` to the public origin; `AUTH_URL` can be dropped where it equals it.
- **Refs:** `packages/shared/src/server/auth/nextauth/index.ts`.

## 2026-11-12 — The www twin redirects to APP_URL; APP_URL reaches the build

- **What:** In production, the `www`/apex twin of the deployment's origin (`AUTH_URL`, else `APP_URL`) answers a 308 to that origin, path and query kept (`apps/web/canonical-host.mjs`, compiled into the build's redirects). `turbo.json` now passes `APP_URL` and `AUTH_URL` to `@dsh-teamwork/web#build`: strict env mode had stripped them, so the static `robots.txt`, sitemap and canonicals named `http://localhost:3800`.
- **Why:** Auth.js cookies are host-only and Google returns to one callback, so signing in on the twin host failed. The hosted service serves `dshteamwork.com` and `www.dshteamwork.com`.
- **Breaking:** None.
- **Upgrade:** Set `APP_URL` where the web app is built, not only where it runs (on Railway the service variable already is; `compose.yaml` now passes it as a build argument). Redeploy, or `docker compose up --build`.
- **Refs:** `apps/web/canonical-host.mjs`, `turbo.json`; router9's `apps/web/canonical-host.mjs`.

## 2026-11-12 — The web app is the home page; legal pages from LEGAL_DIR

- **What:** The web app's `/` is now the landing page on every instance (what DSH Teamwork is, as a project and a service, and the way in), with its share card and JSON-LD; the start page is gone. `/privacy` and `/terms` are rendered at build from the Markdown in `LEGAL_DIR`, a deployment's own directory; unset, the routes answer 404 and the footer and sitemap leave them out. `next.config` inlines `LEGAL_DIR`, so links follow the build, and `turbo.json` passes it to `@dsh-teamwork/web#build` with any `docs/legal/*.md` in the cache key (strict env mode had stripped it). `react-markdown` and `remark-gfm` join the web app.
- **Why:** ADR 0007: the hosted service drops its separate landing site and `alpha.` subdomain and serves the web app on `dshteamwork.com`, which is also the DSH plugin's default server.
- **Breaking:** A self-hosted instance's `/` changes from the start page to the landing page. Browsers on the hosted service sign in again once its origin moves.
- **Upgrade:** Optional `LEGAL_DIR` at build. The hosted service sets `LEGAL_DIR=premium/docs/legal` and `APP_URL=https://dshteamwork.com` on `web`, and adds Google's OAuth callback for the root domain.
- **Refs:** `docs/adr/0007-one-domain-one-app.md`, `apps/web/src/lib/legal.ts`, `docs/tech/community-edition.md`.

## 2026-11-12 — The plugin's snapshot names the team and the caller's role

- **What:** `GET /api/team/configs` answers `{ teamId, teamName, role, configs }`: the team's name and whether the caller is its `admin` or a `member`, beside the configurations. The plugin's new DSH sidebar panel shows both, and links an admin to `/team`.
- **Why:** The Teamwork panel in DSH names the team a member is in and offers admins the way to the console, without a second request.
- **Breaking:** A plugin that parses the snapshot strictly must accept the two fields; the plugin build released with the panel does.
- **Upgrade:** Nothing.
- **Refs:** `packages/shared/src/team.ts`, `apps/web/src/lib/team.ts`, `docs/tech/architecture.md`.

## 2026-11-12 — The DSH command is /teamwork

- **What:** The plugin's command is `/teamwork` instead of `/team` (`/teamwork login`, `/teamwork authorize <code>`, `/teamwork sync`, …). The plugin sign-in page shows `/teamwork authorize <code>` to paste back, and the web app's copy and these documents name the new command. The web console stays at `/team`.
- **Why:** The developer's call: `/teamwork` names the product, and leaves `/team` to DSH's own team features.
- **Breaking:** A member on a plugin build from before this change types `/team`; the pages now show `/teamwork`. Update the plugin.
- **Upgrade:** Update `@dsh-teamwork/dsh-teamwork`.
- **Refs:** `dsh-teamwork/dsh-teamwork` ac2fe24.

## 2026-11-11 — Providers belong to teams

- **What:**
  - A team's admin adds its model providers in `/team`: a name, an OpenAI-compatible base URL and a key. They are stored in a new `team_providers` table, the key sealed with AES-256-GCM under `PROVIDER_KEYS_SECRET`, write-only.
  - The gateway calls the caller's team's provider. A team model must name one, and a provider in use cannot be removed.
  - `LLM_ROUTES_JSON` and its key variables are removed.
  - New `ALLOW_PRIVATE_PROVIDERS`: without it, only public https addresses; with it, loopback and private networks too, plain http only there. It is checked on save, before each call, and in the connection's own DNS lookup.
  - New routes: `GET`/`POST /api/team/providers` and `PUT`/`DELETE /api/team/providers/:id`.
  - New exact dependency: `undici` 7.30.1.
- **Why:** ADR 0006, Phase 4 step 4 of `docs/tech/community-edition.md`. A team brings its own keys, and an instance needs no operator to write provider routes.
- **Breaking:**
  - Every deployment: team models stop answering (`provider_not_configured`) until the team's admin adds a provider of the same name.
  - The hosted service becomes bring-your-own-key.
  - A self-hosted instance calling a private-network model needs `ALLOW_PRIVATE_PROVIDERS=true`, which `compose.yaml` now sets.
- **Upgrade:**
  - Migration `20261111145658_team_providers`.
  - Set `PROVIDER_KEYS_SECRET` (`openssl rand -base64 32`) and drop `LLM_ROUTES_JSON` and its key variables.
  - Each team's admin adds its providers in `/team`.
- **Refs:** ADR 0006, `apps/web/src/lib/provider-network.ts`, `apps/web/src/lib/provider-keys.ts`.

## 2026-11-11 — Passwords when SMTP_URL is unset

- **What:**
  - Without `SMTP_URL`, sign-in is an email and a password instead of an emailed code. Passwords are kept as scrypt in a new `passwords` table, with ten guesses per account per fifteen minutes.
  - The server prints a link at start that claims the first account.
  - A team admin creates members with a first password, shown once, which they must change before `/team` or `/plugin` open, and resets it the same way.
  - New routes: `POST /api/team/members` and `POST /api/team/members/:userId/password`.
  - A session's `via` can be `password`; the console refuses it.
  - The development fallback that printed a code to the console without SMTP is gone.
- **Why:** ADR 0006, Phase 4 step 3 of `docs/tech/community-edition.md`: an instance with no mail server still has a way in.
- **Breaking:** A development server without `SMTP_URL` now asks for a password instead of printing a code.
- **Upgrade:** Migration `20261111143836_passwords` (`pnpm db:deploy`, or automatic on PGlite). An instance with `SMTP_URL` set needs nothing else.
- **Refs:** ADR 0006, `packages/shared/src/server/auth/nextauth/passwords.ts`.

## 2026-11-11 — PGlite when DATABASE_URL is unset

- **What:** Without `DATABASE_URL`, the apps run on PGlite, an in-process Postgres. Its data directory is `PGLITE_DIR` (default `~/.dsh-teamwork/db`). It applies the committed migrations on first connect and records them as Prisma does. The suites that needed Postgres now always run, on PGlite in memory, and CI runs them on both databases. The apps no longer fall back to the `pnpm dev:setup` stack; the Prisma CLI still does. New exact dependencies: `@electric-sql/pglite` 0.5.16 and `pglite-prisma-adapter` 0.7.2.
- **Why:** ADR 0006: the community edition runs from one command; Phase 4 step 2 of `docs/tech/community-edition.md`.
- **Breaking:** A process started with no `DATABASE_URL` now opens a PGlite directory instead of connecting to `localhost:5432`.
- **Upgrade:** `pnpm install`. Keep `DATABASE_URL` set (as `apps/web/.env.example` does) to stay on Postgres.
- **Refs:** ADR 0006, `packages/db/src/pglite.ts`.

## 2026-11-11 — The community edition is public

- **What:** This repository, `dsh-teamwork/dsh-teamwork-platform`, is the community edition's own home and the upstream of the closed edition. Open changes are made here and merged there. The pre-push hook and CI also run the edition boundary check wherever the closed edition's script exists, which is never in this repository.
- **Why:** ADR 0005; Phase 3 of `docs/tech/community-edition.md`.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/community-edition.md`.

## 2026-11-11 — Apache-2.0, and CI on pull requests

- **What:** The repository is licensed Apache-2.0 (`LICENSE`), with a `NOTICE` keeping the name and the whale mark out of the licence, and a README section asking for a `Signed-off-by:` line on every commit (the DCO). CI runs on every pull request as well as on `main`, and a `self-host` job builds `apps/web/Dockerfile`, starts `compose.yaml` and checks the web app answers. The root `dev:manage` script is gone.
- **Why:** The community edition is about to be published (ADR 0005, `docs/tech/community-edition.md`).
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `README.md`, `NOTICE`, `.github/workflows/ci.yaml`.

## 2026-11-10 — The web app's home page becomes a start page

- **What:** `/` in `apps/web` is a short start page: the logo, the name and tagline, and one way in (sign in, or open your team). The landing page, the share card, the JSON-LD, `/privacy`, `/terms` and their build step (`pull-legal.mjs`) are no longer part of the web app, which drops `react-markdown` and `remark-gfm`. The language check exempts every app's `messages/`; the root `CLAUDE.md` copies seed's lint-docs and Documentation section (a second documentation tree; legal pages only where published).
- **Why:** A self-hosted instance needs a way in, not the hosted service's landing page or its legal pages, which name Shushuo as the controller (`docs/tech/community-edition.md`).
- **Breaking:** `/privacy` and `/terms` are gone from the web app's origin.
- **Upgrade:** Nothing.
- **Refs:** `docs/tech/community-edition.md`, `docs/design.md`.

## 2026-11-10 — The schema moves to a folder; the icon script finds every app

- **What:** The Prisma schema is `packages/db/prisma/schema/schema.prisma`, a folder other `.prisma` files can join; the generator's output, `prisma.config.ts`, the drift script and turbo's input follow it. `pnpm-workspace.yaml` also matches `premium/apps/*` and `premium/packages/*`, which match nothing in the community edition. `generate-icons.mjs` exports for every app it finds instead of a fixed list, so every app gets the same tab, home-screen and logo files.
- **Why:** The community edition split (`docs/tech/community-edition.md`): the open schema and scripts must name nothing they cannot find.
- **Breaking:** None.
- **Upgrade:** `pnpm install`.
- **Refs:** `docs/tech/community-edition.md`.

## 2026-11-10 — The web app can be self-hosted

- **What:**
  - Sign-in codes go over SMTP (`SMTP_URL`, sent with nodemailer) instead of Resend's HTTP API.
  - The Google provider and its button exist only when `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set.
  - The gateway accepts a plain `http://` provider only when its host resolves to loopback or private addresses.
  - `apps/web/Dockerfile` and `compose.yaml` run Postgres and the web app, and the README's self-hosting section explains them.
- **Why:** The community edition must run without Shushuo's services (ADR 0005, `docs/tech/community-edition.md`), including against a model the team serves itself.
- **Breaking:** `RESEND_API_KEY` is no longer read: a deployment sends no sign-in code until it has `SMTP_URL`.
- **Upgrade:** Set `SMTP_URL` (any SMTP server; Resend's is `smtps://resend:<API key>@smtp.resend.com:465`) and drop `RESEND_API_KEY`. Locally, leave it unset to have codes printed.
- **Refs:** `docs/tech/community-edition.md`, `README.md`.

## 2026-11-10 — The product gets its mark and palette

- **What:** `docs/brand/icon.svg` is the whale mark: a paper fluke tilted into a calm sea on an indigo plate (`#1E2F6D`). Both apps' token scales move from seed's greyscale to the brand's: warm paper grounds and indigo ink in light, indigo-black in dark, `--brand` indigo. The in-app logo keeps its plate with rounded corners, so each app has one `public/logo.svg` for both themes; `logo-dark.svg` is gone and `scripts/generate-icons.mjs` exports the logos that way. The share card shows the logo beside the name and tagline, on paper, set in Onest, whose two latin `.woff` files and OFL licence live in `apps/web/assets/fonts`.
- **Why:** The product had seed's placeholder mark and greyscale scale; this is the identity chosen for it.
- **Breaking:** None.
- **Upgrade:** Nothing.
- **Refs:** `docs/design.md`.

## 2026-11-10 — The platform is rebuilt from seed

- **What:** The repository starts again from `~/code/shushuo/seed` at `3f2e262` (`pnpm rename dsh-teamwork 38 --auth nextauth`): Next.js 16 / React 19, Prisma 7 in `packages/db`, Zod 4, Turborepo, the husky gate and seed's docs layout. The MVP's rules are ported onto it: teams, single-use invitations, team configuration (models, presets, plugin pins) with optimistic versions, and the model gateway. The API moved from `/api/v1/*` to one route per resource under `/api/*`, answering `{ error: <code> }` with `TEAM_ERRORS`. Sign-in is Google or an emailed code; the plugin signs in through `/plugin` and `POST /api/auth/plugin/token` with a stateless 30-day token. `apps/api`, `apps/bot-lark`, `website/`, `infra/`, `packages/core`, the mobile app, the store pipeline and `packages/s3` are gone. Local Postgres comes from this repository's `dev/` (`pnpm dev:setup`) or from the shared `~/code/shushuo/dev` stack (`pnpm dev:shared`), with the same database names in both.
- **Why:** Every Shushuo product shares seed's stack, gate and deployment; the MVP had drifted from all three and could not be deployed safely (its only sign-in was a fixed development code).
- **Breaking:** The plugin's API paths, its sign-in exchange and the error shape. `@dsh-teamwork/dsh-teamwork` changes in step; nothing was deployed.
- **Upgrade:** `pnpm install`, `pnpm dev:setup` (or `pnpm dev:shared`), copy each `.env.example`, `pnpm db:deploy`. New variables: `AUTH_SECRET`, `AUTH_GOOGLE_*`, `RESEND_API_KEY`, `LLM_ROUTES_JSON` and the keys it names. Removed: `NEXTAUTH_*`, `DEV_FIXED_OTP*`.
- **Refs:** `docs/adr/0001-plugin-sign-in.md`, `docs/adr/0002-platform-from-seed.md`, `docs/tech/architecture.md`.

## Before 2026-11-10

The MVP (`60d681c`…`4f83905`): a Next.js 15 app with a fixed development OTP
and a hand-written SQL migration runner, which nothing deployed. Its tables
are not carried over; the migration history starts with seed's.
