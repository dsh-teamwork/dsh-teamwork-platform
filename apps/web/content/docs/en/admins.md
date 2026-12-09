---
title: Set up a team
description: Create a team, connect a provider, publish models and presets, bring members in and set budgets.
---

A team is ready when it has a model members can call, a preset to start from,
and its members. Every new team starts with the **Team assistant** preset, and
on the hosted service with its platform models too. A team you just created
opens on its **Team overview**; afterwards a team opens on your Workspace
**Home**, as it does for everyone, and the overview is the first page of Team
management. Until your own DSH is connected the overview opens with that:
sign in to Teamwork from DSH on your computer, then pair a browser (**My DSH**)
or the phone app with it. Below that it tracks what the team still lacks, and
once the team is running opens with what waits on you:
budgets near their limit and budget mail that failed. It heads **Team management** at the foot of the sidebar,
which only the team's admin sees, with **Team resources** (models, DSH presets,
DSH plugins, skills and MCP servers), **Members**, **Spend** (team usage and budgets) and **Team settings**
in a dedicated neutral second sidebar, slightly deeper than the primary sidebar.
The full-width **Team management** entry shares its background while a management page is open. Entering returns to this
team's last management section in the current browser tab, or overview on first
use. Choosing a Workspace page replaces the management column. **Alt+M**
(**Option+M** on a Mac) enters management or focuses its navigation; on a phone
it opens the management drawer. **Esc** closes dialogs and drawers, not the
management workspace. On narrow screens the page header opens its navigation. The **Workspace** pages at the top are the same for
you as for every member: your own **Home** shows your own calls and budget.
Use **Collapse the sidebar** beside the team name to switch to an icon rail.
Hover or focus the team icon to reveal **Expand the sidebar**. The browser
remembers your choice; management navigation stays open beside the rail.

## 1. Create the team

Sign in to the console and choose **Create team** on the teams page. You
become its admin. Every new team gets a **team assistant** preset.

## 2. Connect a provider and publish models

The team model table shows input, output, cache-read and cache-write prices in
**points per million tokens**. Open **Models → BYOK model service** to manage
connections: add a provider on the left, and publish more models, replace a key
or remove a connected provider from the list on the right. On narrow screens,
the two sections stack vertically.

Pick a provider from the list and paste its API
key (each listed provider is named as [Models.dev](https://models.dev) names it,
such as `alibaba-cn` or `moonshotai-cn`, which is where its models' limits and
prices are read), or enter any OpenAI-compatible address under **Custom**. Kimi and
MiniMax offer several accounts: choose the **Region** (mainland China or
international) and the **Billing** (pay as you go, or the Kimi Coding Plan or
MiniMax Token Plan subscription) your key belongs to, and the address and name
follow. Each is its own catalog entry with its own model IDs and prices; a
subscription's models use the same vendor and region's pay-as-you-go reference
prices for matching model IDs, not the subscription catalog's zero token costs.
If no exact reference exists, enter the rate manually. The connection still uses
the key issued for the subscription. The key is checked
with the provider before it is saved: a key the provider refuses, or an address
this server may not call, is shown on the form with what to change. The key is
stored encrypted and can never be read back. Then tick the models the team
should use. As you tick one, its public reference is looked up and shown beside
it; publishing gives each model the context window the provider or that
reference states, and its reference rate, converted from the public prices as
**Fill reference prices** does below. A model priced this way can be called at
once. A model with no exact, agreeing reference is published without a rate
and cannot be called until you give it one (its **Set rates** button, which
opens filled from the reference when there is one); the models page and the
team overview list it until it has one, and **Fill from reference prices** on
the models page retries every such model at once. A rate of zero is allowed.
A rate belongs to the upstream model it was set for, so pointing a model at
another one needs a new rate.

Each provider and model is shown with its maker's logo, here and wherever the
console or the phone app names a model.

Members see team models only: never the address or the key.

Each model has an **ID in DSH**, shown under its name on the models page: what
DSH, session logs and usage tools call it. It is the upstream model's own
name, such as `deepseek-v4-pro`, with `-2` added when the team already has a
model by that name. **Edit** changes it (letters, digits and `. _ : -`, unique
in the team); sessions that use the old ID choose a model again.

When typing a model ID by hand, or editing a model, **Fill from public catalog** fills the
context window, maximum output and image understanding at once from the entry
whose ID is exactly the model's: OpenRouter for OpenRouter, Models.dev for
every other provider, under the listed provider's entry, found by its name or
else its address (for a provider that matches no listed entry, such as your own
proxy, it looks up only the exact ID across all of Models.dev's providers, and
says so when nothing is found). A note under the button
says where the values came from and what changed, with **Undo**. Unknown values
leave your entries alone. When there is no exact match, or several providers
list the same ID, nothing changes and **Choose a reference…** lets you pick one
by another name. The call ID never changes, and nothing is published until you
save.

For an exact provider and model match, the catalog can also fill the supported
reasoning efforts. Review or edit the choices before publishing. Members see
those efforts in the DSH, App and Web model pickers after the plugin syncs. With
no efforts selected, the model uses the provider's default behavior.

In a model's reference-rate dialog, while the rate is an estimated cost rather
than an internal weight, **Fill reference prices** does the same with the
public prices, converted to CNY per million text tokens at the latest reference
exchange rate and rounded up; the note shows the rate and its date. Review the
supplier's actual pricing, then save. These only fill the form: nothing is
synchronized later and no catalog link is saved.


To manage picture input, edit a BYOK model and set **Image understanding**.
**Fill from public catalogue** looks up the current model.


## 3. Add presets, plugins, skills and MCP servers

Team management gives each kind its own page under **Team resources**, in this
order: **DSH presets**, **DSH plugins**, **Skills** and **MCP servers**. Each
lists the team's own items and every item a member shared. What you add there
is the team's own; nothing is installed until a member installs it, in DSH, on
the computer they want it on. Members share theirs from DSH's Teamwork panel or
the Teamwork CLI, so their items appear on these pages for you to recommend or
withdraw.

- **Presets** are roles the team shares: the tools a preset needs and the way
  it works. As in DSH, a preset names no model; members choose that in the
  session. A preset depends on no plugin, skill or MCP server: members install
  those on their own pages. Import one from **Starter set** (writer, data analyst,
  research analyst, presentation master, progress report, experience capture
  or team knowledge Q&A), in your language, optionally
  recommending it in the same step, or start from a blank preset, and give it an
  avatar, which members see beside it in the console and the phone app. The
  presentation master plans a talk, writes the slides and their speaker notes,
  and publishes the deck as an artifact that presents full screen and exports to PDF
  and an editable PowerPoint file. The research analyst reads primary sources
  and publishes a report with numbered citations, gaps and dated sources, which
  prints to PDF and saves as Markdown. Progress report reads a repository's
  recent history and publishes a private report; experience capture turns a
  session or notes into proposals to the team's knowledge; team knowledge Q&A
  answers only from that knowledge, citing each source. A preset may **start
  its sessions read-only** (the knowledge Q&A does): DSH's sandbox then lets
  them read and run nothing that writes, until the member relaxes it with
  `/permission`. For web search a member chooses
  **Teamwork** under Web search and fetch in DSH, where the server offers it
  (the hosted service does), or adds a DeepSeek API key; without either it
  works from the pages it can open.
- **Plugins** pin npm packages at exact versions, so everyone runs the same
  build: on **DSH plugins**, choose **Add from npm** and type the package
  with its version, such as `@scope/name@1.0.0`; a name, a description and
  the tools it provides are optional, under **More options**. When you save,
  the server reads that version from npm: the icon its package declares
  (`icon` in its `package.json`, as DSH reads it), shown here and in DSH, and
  its description where you left yours empty. A skill shows
  the icon its folder declares (`icon` in `SKILL.md`, or an `icon.svg` or
  `icon.png` beside it), and an MCP server the one it announces, else its
  site's. Members still
  confirm each installation in their own DSH.
- **Skills** are folders with a `SKILL.md` at the top: on **Skills**, choose
  **Publish a skill** and upload the folder itself, or a `.zip` or `.tgz` of it; the server
  checks it first (see "Team skills" in the member guide).
- **MCP servers** are remote servers shared as templates: on **MCP servers**
  choose **Share an MCP server**, then type its address or paste its
  configuration from DSH, Claude Code, Cursor or OpenCode, and give it a
  name. A secret in a header becomes a credential each member enters on their
  own computer, never part of the template (see "Team MCP servers" in the
  member guide); its server name and how each credential is asked for are
  under **More options**.

Every change is kept as a version under **Version history**, linked from the
top of each of these pages, and reaches the computers that installed the item
at their next sync.

## 4. Bring people in

Every member can choose **Invite a colleague** in the workspace without
opening management. A link works once, for 24 hours, and submits an application
rather than admitting its holder. **All invitations need final admin review,
even links you created yourself**: a link can be forwarded and does not prove
who is using it. In **Team management → Members → Requests to join**, check the
applicant's name, handle, account email when present, and inviter; choose
**Approve and admit** or **Decline**, then confirm. Before approval the applicant
cannot read team content or use team resources. A rejected applicant may apply
again with a fresh link. Revoking a pending invitation rejects its application;
removing its inviter invalidates their outstanding invitations and sponsorships.

Sign-in and account creation are unchanged. With email or Google sign-in, the
colleague uses the existing sign-in flow. On password instances, invitations
work for existing accounts; to create a new account, enter the person's email
in **Members**, copy the first password shown once and give it to them. They
sign in with it and choose their own. An invitation itself never creates an
account or opens password registration.

Send new members the [install guide](/docs/install).

A team has one admin. To hand the role to someone else, choose **Make admin**
beside them; you become a member.

To rename the team, change **Team name** in **Team settings** and save.
Members, links and DSH connections stay as they are; each member's DSH shows
the new name at its next sync.

Each team has an icon, shown beside its name in the sidebar and on the
teams page. Until you choose one, it is the team's initials over a
background picked for it. In **Team settings**, pick another background, or
choose **Upload a picture** and crop it; **Use the default** goes back.

To delete the team, choose **Delete team** in **Team settings** and type
the team's name. Everyone in it loses it at once, and its models, presets,
plugins, versions, usage and budgets are deleted with it. This cannot be undone.

## 5. Set budgets

Every model has its reference rate from step 2. Under **Budgets**,
add daily or monthly caps for the whole team, a default for each member, or a
provider. A call reserves its largest possible cost before it runs, and one that
would pass a cap is refused. Only models whose largest cost the server can work
out run under an enabled budget: today the official DeepSeek API and the
service's hosted models. Calls to any other provider of your own are refused
while a budget is on. Budgets count **points**, the team's own measure of
cost: CNY 1 is 1,000 points at the reference rates. With your own provider key,
the provider still bills you directly. Where the server sends email, a budget
can also warn admins or the member as it nears its cap. **Team usage** opens on the
period at a glance: the team budget used and left, the totals, each day's points,
and who and which models spent them, each member against their own limits. Below
it lists measured and automatically estimated calls by member and model and
exports them as CSV. Serving exceptions are metered automatically; the rare
record with no usable evidence stays with the service operator rather than
becoming your work.

**Gateway keys**, under Team management beside Budgets, are the team's keys
for calling its models from a coding tool other than DSH, such as OpenCode or
a CI job. Only admins make, see and revoke them; each secret is shown once,
with the settings OpenCode reads. A key's calls are no member's: they spend
the team's points under the team's and the provider's budgets, **Usage**
counts each key on its own line, and **Budgets** can give a key a daily or
monthly limit of its own. A key keeps working when the admin who made it
leaves, until it expires or is revoked.

## 6. Recommend what members share

Open an item on one of Team management's four pages (**DSH presets**, **DSH
plugins**, **Skills** or **MCP servers**) and choose
**Recommend to the team**: members see it marked at that version, first in
their list. A recommendation installs nothing; each member installs it where
they want it. When a newer version is published, the row says the
recommendation is behind and the **Recommendation behind** filter collects
them; read the change, then choose **Recommend v…** to move it. **Stop
recommending** leaves it where it is installed; **Withdraw** takes a member's
item out of the list for everyone, though the computers that have it keep it.
Each page sorts by **Recently updated** (the default), **Most installed**,
**Name** or **Recommended first**, chosen to the right of the list's title.

## 7. Share what the team knows

Under **Knowledge**, choose **New space** (in the sidebar beneath Knowledge, or on its home) for each body of knowledge: a
glossary, the product's rules, the runbooks. A new space is read by the whole
team. Its menu adds folders and documents, and **Space settings** renames it,
narrows reading to chosen members, names the members who edit it besides you,
names its owner, chooses the folder whose documents are its templates, or
deletes it with everything in it. It also chooses how agents' changes land:
**Saved directly**, the default, saves an editor's agent's change at once and
shows it to the owner on the Knowledge home with a way to undo it; **Reviewed
first** makes every agent's change a proposal, for a space where a mistake is
costly. Every member's agent reads the spaces its member may read; the
proposals are decided under **Proposals**.
