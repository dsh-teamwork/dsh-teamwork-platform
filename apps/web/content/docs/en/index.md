---
title: Getting started
description: From your own DSH to an AI workspace for your whole team.
---

Get the full experience of a commercial AI product with the freedom and control of open source.

DSH Teamwork builds on the DeepSeek Harness (DSH) ecosystem. Start on your desktop or in the terminal, follow up from a browser or phone, and share a report with teammates for review. Your team chooses the models, manages access and budgets, and can run the open-source community server on its own infrastructure.

Try a weekly report. Ask your agent to cite team knowledge, publish a versioned Artifact, share it and open a Loop for a teammate to review it.

![The console's Home: work waiting on you, the team's models, recent knowledge and your DSH](/docs-media/en/home.webp)

## Where to start

- **Joining a team:** [install the plugin and sign in](/docs/install), then
  [use your team in DSH](/docs/use-in-dsh).
- **Setting up a team:** [connect models and set budgets](/docs/models), then
  [share plugins and skills](/docs/team-resources) and
  [bring people in](/docs/members).
- **Working with the team:** [knowledge](/docs/knowledge),
  [loops](/docs/loops) and [artifacts](/docs/artifacts), also
  [from Claude Code, Codex or OpenCode](/docs/coding-agents).
- **Away from your computer:** [use your DSH from a browser or the phone
  app](/docs/my-dsh).
- **Running your own server:** [self-hosting](/docs/self-hosting).

## The parts

| Part | Where it runs | What it does |
| --- | --- | --- |
| Teamwork plugin | Each member's DSH | Signs in, syncs the team's resources, sends team-model calls to the server |
| Console | This website | The team's knowledge, loops and artifacts; your DSH from a browser; and, for the admin, models, resources, members and budgets |
| Phone app | iOS and Android | Your DSH, loops and artifacts on the go |
| Server | The hosted service, or your own | Keeps provider keys, checks membership on every call, records usage |

## What stays where

- **Provider keys** are encrypted on the server. They cannot be read back and
  never reach a member's computer.
- **Conversations** stay in each member's DSH. The server forwards team-model
  calls and records their token counts, never the prompt or the reply. A
  browser or phone paired with your DSH talks to it end to end encrypted.
- **Your own setup** stays yours. Team resources sit next to it and overwrite
  nothing; nothing the team shares is installed until you install it.

## Words used in these pages

| Word | Meaning |
| --- | --- |
| Team model | A model the admin published; members call it without a key |
| Points | The team's measure of model cost: CNY 1 is 1,000 points at reference rates |
| Team workspace | The folder a team's sessions start in; a session there works for the team |
| Knowledge | Documents in spaces, readable by people and by their agents |
| Loop | A request to a teammate, tracked until its owner closes it |
| Artifact | A page an agent published: a report, a deck, a dashboard |
