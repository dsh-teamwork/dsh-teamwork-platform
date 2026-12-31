---
title: Models and budgets
searchTitle: Set up a DSH team: models, access and budgets
description: Connect a provider to DeepSeek Harness, share models without distributing API keys, invite teammates and set spending limits for the team or individual members.
---

Setting up a DSH team for the first time? Create the team and publish a model below, then [invite members](/docs/members) and [share plugins and skills](/docs/team-resources).

A team is ready to use once it has a model members can call. You connect the
provider and its key here; members get the models in their DSH, never the
address or the key. Budgets then cap what the team, each member, a provider or
a key may spend.

Everything on this page is under **Team admin** at the foot of the
console's sidebar, which only the team's admin sees (**Alt+M**, or **Option+M**
on a Mac).

## Create the team

Choose **Create team** on the teams page and give it a name. You become its
admin, and the team opens on its **Team overview**, which tracks what it still
lacks: a model and members. On the hosted service, a new team gets its
platform models too.

## Connect a provider

![Connecting a provider: pick it on the left, manage connected ones on the right](/docs-media/en/models.webp)

1. Open **Models** and choose **BYOK model service**.
2. Pick the provider under **New provider**, or **Custom** for any
   OpenAI-compatible address. For Kimi and MiniMax, also choose the **Region**
   and the **Billing** your key belongs to.
3. Paste the API key. It is checked with the provider before it is saved, and
   stored encrypted; nobody can read it back.
4. Tick the models the team should use, then publish them.

Each model is published with its context window and a **reference rate** read
from the public catalogues, so it can be called at once. A model with no exact
reference is published without a rate and cannot be called until you give it
one: its **Set rates** button, or **Fill from reference prices** on the models
page for all of them at once. A rate of zero is allowed.

Connected providers are listed on the right of the same dialog: add more models,
replace the key, or remove the provider.

## Edit a model

**Edit** on a model's row changes:

- its **ID in DSH**, what DSH, logs and usage call it: by default the upstream
  model's own name, with `-2` added when the team already has one by that name;
- its context window, maximum output and **Image understanding**, which **Fill
  from public catalog** fills at once from the catalogue entry with exactly that
  model ID;
- the reasoning efforts members may pick. With none selected, the model uses
  the provider's default.

Rates are in **points per million tokens**, for input, output, cache reads and
cache writes. Points are the team's own measure of cost: CNY 1 is 1,000 points
at reference rates. With your own provider key, the provider still bills you
directly.

## Set budgets

![Budgets: a daily and a monthly cap for the team, and a daily default for each member](/docs-media/en/budgets.webp)

1. Open **Budgets** and choose **Add budget**.
2. Choose what it covers: the whole team, a default for each member, one
   member, a provider or a gateway key.
3. Choose a daily or monthly period and its time zone, and the point ceiling.
4. Where the server sends email, choose who is warned as it nears its cap.

A call reserves its largest possible cost before it runs, and a call that would
pass a cap is refused. Only models whose largest cost the server can work out run
under an enabled budget: today the official DeepSeek API and the hosted
service's own models. Calls to other providers are refused while a budget is on.

**Team usage** shows the period at a glance: the team budget used and left,
each day's points, and who and which models spent them. Below that it lists
calls by member and model, and exports them as CSV.

## Gateway keys

A **gateway key** lets a coding tool other than DSH, such as OpenCode or a CI
job, call the team's models.

1. Open **Gateway keys** and choose **New key**.
2. Name it and choose when it expires, then **Create key**.
3. Copy the secret, shown once, with the settings OpenCode reads. Give them to
   whoever runs the tool.

A key's calls are the team's, not a member's: they spend the team's points
under its budgets, **Team usage** lists them by the key's name, and **Budgets**
can give a key a limit of its own. A key keeps working when the admin who made
it leaves, until it expires or is revoked.

## Common questions

**Why can't members call a model?** It has no rate yet, or a budget is on and
its provider is not one whose cost the server can bound. The team overview
lists models without a rate.

**Do members see the key or the address?** No. They see team models only.

**Can a model point at a server on our own network?** Only on a self-hosted
server that allows it ([self-hosting](/docs/self-hosting#make-it-reachable)).
