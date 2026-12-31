---
title: Self-hosting the community edition
searchTitle: Self-host the AI workspace with Docker or a binary
description: Deploy the open-source DSH Teamwork server with or without Docker, connect team members, back up your data and upgrade the server.
---

The community edition is open source under Apache-2.0: teams, models,
plugins and skills, recommendations and history, usage and budgets, the gateway,
and the relay. The hosted service's prepaid models are not
part of it. The DSH Teamwork phone app connects to your own server as
installed: on its sign-in screen, choose **Use another server** and enter the
`APP_URL` your members open, which must be HTTPS; the server needs no setting
for it.

## Choose how to run it

All three run the same server, from the same release:

- **[Docker image](#docker-image)**, recommended: the prebuilt image, started
  with one `docker run` and no file to keep.
- **[From the GitHub repository](#from-the-github-repository)**: the
  repository's `compose.yaml` and a `.env` keep the settings for Docker
  Compose, and an upgrade is two commands.
- **[Without Docker](#without-docker)**: `npx @dsh-teamwork/server` with
  Node.js 18 or later, or one downloaded program.

Whichever you pick, open it once it starts and create the first account, which
the sign-in page offers to whoever arrives first until one exists, so do it
before you share the address. Then create a team.

## Docker image

Start the image `ghcr.io/dsh-teamwork/server` directly. It is built for amd64
and arm64 and tagged `latest` and with each version:

```sh
docker run -d --name dsh-teamwork --restart unless-stopped \
  -p 3000:3000 -v dsh-teamwork_data:/data \
  -e APP_URL=https://teamwork.example.com \
  ghcr.io/dsh-teamwork/server:latest
docker logs dsh-teamwork
```

It listens on port 3000 and keeps its SQLite database, generated secrets and
private plugin archives in the `dsh-teamwork_data` volume, the one the
GitHub repository's `compose.yaml` uses, so either can take over the other's
data. Leave out `-e APP_URL=…` to try it at
`http://localhost:3000`.

Each setting is another `-e NAME=value`, or put them in a `.env` and pass
`--env-file .env`. To change one, remove the container with
`docker rm -f dsh-teamwork` and run the same command again; the volume keeps
the data. Unlike `compose.yaml`, it leaves `ALLOW_PRIVATE_PROVIDERS` off: add
`-e ALLOW_PRIVATE_PROVIDERS=true` to let a team's model provider live on your
own network (see below).

## From the GitHub repository

Download `compose.yaml` into an empty folder and write the address members will
open into a `.env` beside it:

```sh
mkdir dsh-teamwork && cd dsh-teamwork
curl -fsSLO https://raw.githubusercontent.com/dsh-teamwork/dsh-teamwork-platform/main/compose.yaml
echo 'APP_URL=https://teamwork.example.com' > .env
docker compose up -d
docker compose logs server
```

Compose pulls the prebuilt image `ghcr.io/dsh-teamwork/server`, for amd64 and
arm64. To build it from source instead, clone the repository and run
`docker compose up -d --build` in it.

Leave `.env` out to try it on this machine at `http://localhost:3000`. The
server listens on port 3000 and keeps its SQLite database, generated secrets
and private plugin archives in the `data` volume.

Every setting goes in `.env`, one `NAME=value` per line. After changing it, run
`docker compose up -d` again.

## Without Docker

The same server runs as one program. With Node.js 18 or later:

```sh
npx @dsh-teamwork/server
```

Or download the program for your system from the
[releases](https://github.com/dsh-teamwork/dsh-teamwork-platform/releases/latest), for Linux and macOS (x64 and arm64) and
Windows (x64), and check it against `SHA256SUMS`. On Linux x64:

```sh
V=0.1.2   # the latest version on the releases page
curl -fsSLO https://github.com/dsh-teamwork/dsh-teamwork-platform/releases/download/v$V/dsh-teamwork-$V-linux-x64
curl -fsSLO https://github.com/dsh-teamwork/dsh-teamwork-platform/releases/download/v$V/SHA256SUMS
sha256sum -c --ignore-missing SHA256SUMS
chmod +x dsh-teamwork-$V-linux-x64
./dsh-teamwork-$V-linux-x64
```

Either way it listens on `127.0.0.1:3800` and keeps its SQLite database,
generated secrets and private plugin archives in `~/.dsh-teamwork`; `--data`
moves them. Settings are environment variables with the same names as in
`.env`, such as `APP_URL=https://teamwork.example.com`. Run it under your
system's service manager so it starts again after a restart, and point the
HTTPS proxy below at port 3800 instead of 3000. To back up, stop it and archive
the data directory; to upgrade, back up, then run `npx @dsh-teamwork/server@latest`
or the newer download.

## Make it reachable

Serve it over HTTPS at the `APP_URL` address. For example, with Caddy in front
of port 3000 (3800 without Docker):

```sh
caddy reverse-proxy --from teamwork.example.com --to localhost:3000
```

`docker run -p 3000:3000` and Compose publish port 3000 on every network
interface, as plain HTTP. Once a
proxy serves HTTPS, close port 3000 to everything but the proxy, for example
with your firewall.

Without `SMTP_URL`, people sign in with a password the admin creates for them;
with it, they get emailed codes and invitation links. Postgres or MySQL can
replace SQLite through `DATABASE_URL`.

With `ALLOW_PRIVATE_PROVIDERS=true`, an admin may point a team's model
provider at a machine on your own network, plain HTTP included. The Docker
image leaves it off; the repository's `compose.yaml` turns it on. On an
instance people you do not trust can use, keep it off (in Compose, add
`ALLOW_PRIVATE_PROVIDERS=false` to `.env`): otherwise their team admins can
make the server call addresses inside your network.

To have loops briefed and their replies summed up, and a new loop filled in
from one sentence, give the instance a model of its own in its settings:
`PLATFORM_MODEL_URL` (an OpenAI-compatible address, such as
`https://api.deepseek.com`), `PLATFORM_MODEL_KEY` and `PLATFORM_MODEL`. Your
instance pays for those calls, not a team's quota, and what is in a loop is
sent to that provider. Without them, loops work the same, without briefs.

## Connect members

In each member's DSH, change the server on Teamwork's sign-in screen to your
`APP_URL`, then sign in. See [Install and sign in](/docs/install#sign-in).

## Back up and upgrade

Back up the database, the private plugin archives and the generated secrets
together: with the default settings all three are the `dsh-teamwork_data`
volume. Stop the server so the SQLite file is consistent, copy the volume into
a dated archive, and start it again:

```sh
docker stop dsh-teamwork
docker run --rm -v dsh-teamwork_data:/data -v "$PWD":/backup busybox \
  tar czf /backup/dsh-teamwork-$(date +%F).tar.gz -C /data .
docker start dsh-teamwork
```

To upgrade, take a backup, pull the new image and remove the container, then
run the same `docker run` command again. The volume and its secrets carry
over, and the server applies its migrations before it serves:

```sh
docker pull ghcr.io/dsh-teamwork/server:latest
docker rm -f dsh-teamwork
```

From the GitHub repository, back up with `docker compose stop` and
`docker compose start` around the same `busybox` line, and upgrade in the same
folder with:

```sh
docker compose pull
docker compose up -d
```

In a source checkout, run `git pull` and `docker compose up -d --build`
instead.

Keep the same secrets across upgrades. The full runbook, with every setting,
upgrades and recovery, is
[Self-hosting the community server](https://github.com/dsh-teamwork/dsh-teamwork-platform/blob/main/docs/ops/self-hosting.md).
