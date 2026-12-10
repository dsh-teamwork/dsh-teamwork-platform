---
title: 部署自己的服务器
description: 启动开源社区版，让成员的 DSH 连接它，并保管好它的数据。
---

社区版以 Apache-2.0 开源：团队、模型、预设、插件、团队助理、推荐与版本、用量与预算、网关，以及中继。托管服务的预付费模型不包含在内。DSH Teamwork 手机 App 安装后即可连接你自己的服务器：在登录页选择**使用其他服务器**，输入成员访问的 `APP_URL`（必须是 HTTPS）；服务器无需为此做任何设置。

## 选择运行方式

三种方式运行的是同一个服务器、同一个发布版本：

- **[Docker Compose](#docker-compose)**（推荐）：一个 `compose.yaml` 加一个 `.env` 保存全部配置，升级只要两条命令。
- **[docker run](#docker-run)**：同一个预编译镜像，一条命令启动，不用保存任何文件。
- **[不用 Docker](#不用-docker)**：装有 Node.js 18 或更高版本时用 `npx @dsh-teamwork/server`，或者下载单个程序运行。

无论选哪种，启动后打开它并创建首个账号：在第一个账号创建之前，登录页会把这一步提供给最先访问的人，所以请在公开地址之前完成。然后创建团队。

## Docker Compose

把 `compose.yaml` 下载到一个空目录，再把成员将要访问的地址写进它旁边的 `.env`：

```sh
mkdir dsh-teamwork && cd dsh-teamwork
curl -fsSLO https://raw.githubusercontent.com/dsh-teamwork/dsh-teamwork-platform/main/compose.yaml
echo 'APP_URL=https://teamwork.example.com' > .env
docker compose up -d
docker compose logs server
```

Compose 会拉取预编译镜像 `ghcr.io/dsh-teamwork/server`，支持 amd64 和 arm64。如果想从源码构建，请克隆仓库，在仓库目录中运行 `docker compose up -d --build`。

只想在本机试用时可以不写 `.env`，访问 `http://localhost:3000`。服务器监听 3000 端口，SQLite 数据库、生成的密钥和私有插件包都保存在 `data` 卷中。

所有配置项都写在 `.env` 里，每行一个 `NAME=value`。修改后再运行一次 `docker compose up -d`。

## docker run

直接启动镜像 `ghcr.io/dsh-teamwork/server`。它支持 amd64 和 arm64，标签有 `latest` 和每个版本号：

```sh
docker run -d --name dsh-teamwork --restart unless-stopped \
  -p 3000:3000 -v dsh-teamwork_data:/data \
  -e APP_URL=https://teamwork.example.com \
  ghcr.io/dsh-teamwork/server:latest
docker logs dsh-teamwork
```

它监听 3000 端口，SQLite 数据库、生成的密钥和私有插件包都保存在 `dsh-teamwork_data` 卷里。这个卷和 Compose 用的是同一个，所以下面的备份命令可以原样使用。只想在本机试用时可以去掉 `-e APP_URL=…`，访问 `http://localhost:3000`。

每个配置项多加一个 `-e NAME=value`，也可以都写进 `.env`，再加上 `--env-file .env`。要修改配置，先用 `docker rm -f dsh-teamwork` 删除容器，再运行同一条命令；数据保存在卷里，不会丢失。和 Compose 不同，它默认不开启 `ALLOW_PRIVATE_PROVIDERS`：如果团队的模型服务商在你的内网里，请加上 `-e ALLOW_PRIVATE_PROVIDERS=true`（见下文）。

## 不用 Docker

同一个服务器也可以作为单个程序运行。装有 Node.js 18 或更高版本时：

```sh
npx @dsh-teamwork/server
```

也可以从[发布页](https://github.com/dsh-teamwork/dsh-teamwork-platform/releases/latest)下载对应系统的程序（Linux 和 macOS 的 x64、arm64，以及 Windows x64），并用 `SHA256SUMS` 校验。以 Linux x64 为例：

```sh
V=0.1.2   # 换成发布页上的最新版本
curl -fsSLO https://github.com/dsh-teamwork/dsh-teamwork-platform/releases/download/v$V/dsh-teamwork-$V-linux-x64
curl -fsSLO https://github.com/dsh-teamwork/dsh-teamwork-platform/releases/download/v$V/SHA256SUMS
sha256sum -c --ignore-missing SHA256SUMS
chmod +x dsh-teamwork-$V-linux-x64
./dsh-teamwork-$V-linux-x64
```

两种方式都监听 `127.0.0.1:3800`，SQLite 数据库、生成的密钥和私有插件包都保存在 `~/.dsh-teamwork`，可以用 `--data` 换位置。配置项是同名的环境变量，例如 `APP_URL=https://teamwork.example.com`。请用系统的服务管理器运行它，让它在重启后自动启动，并把下面的 HTTPS 反向代理指向 3800 端口而不是 3000。备份时先停止它，再打包数据目录；升级时先备份，再运行 `npx @dsh-teamwork/server@latest` 或换上新下载的程序。

## 对外提供访问

在 `APP_URL` 这个地址上通过 HTTPS 提供服务。例如在 3000 端口（不用 Docker 时为 3800）前放一个 Caddy：

```sh
caddy reverse-proxy --from teamwork.example.com --to localhost:3000
```

Compose 和 `docker run -p 3000:3000` 都会在所有网卡上以明文 HTTP 发布 3000 端口。反向代理提供 HTTPS 之后，请用防火墙等方式让 3000 端口只对代理开放。

没有配置 `SMTP_URL` 时，成员使用管理员为其创建的密码登录；配置后，使用邮件验证码和邀请链接。可以通过 `DATABASE_URL` 改用 Postgres 或 MySQL。

Compose 默认设置 `ALLOW_PRIVATE_PROVIDERS=true`，管理员可以把团队的模型服务商指向你内网中的机器，包括明文 HTTP 地址。如果实例会被你不信任的人使用，请在 `.env` 中加入 `ALLOW_PRIVATE_PROVIDERS=false`，否则他们团队的管理员可以让服务器去访问你内网中的地址。

如果希望协作事项有一句话简报、回复有汇总，并能用一句话填好新事项，可以在 `.env` 中为实例配置平台自己的模型：`PLATFORM_MODEL_URL`（兼容 OpenAI 的地址，例如 `https://api.deepseek.com`）、`PLATFORM_MODEL_KEY` 和 `PLATFORM_MODEL`。这些调用由实例承担，不占用团队额度；事项里的内容会发送给该服务商。不配置时，协作事项照常可用，只是没有简报。

## 连接成员

在每位成员的 DSH 中，把 Teamwork 登录界面上的服务器改为你的 `APP_URL`，然后登录。参见[安装与登录](/docs/install#登录)。

## 备份与升级

把数据库、私有插件包和生成的密钥一起备份：默认配置下三者都在 `data` 卷里。先停止服务器，让 SQLite 文件处于一致状态，把卷打包成带日期的归档，再启动：

```sh
docker compose stop
docker run --rm -v dsh-teamwork_data:/data -v "$PWD":/backup busybox \
  tar czf /backup/dsh-teamwork-$(date +%F).tar.gz -C /data .
docker compose start
```

升级前先备份，然后在同一目录拉取新镜像。卷和其中的密钥会保留，服务器在提供服务前自动执行数据库迁移：

```sh
docker compose pull
docker compose up -d
```

如果使用源码目录，改为运行 `git pull` 和 `docker compose up -d --build`。

使用 `docker run` 时，按容器名操作：先 `docker stop dsh-teamwork`，运行同一条 `busybox` 命令，再 `docker start dsh-teamwork`。升级时先备份，然后拉取新镜像、删除容器，再运行同一条 `docker run` 命令：

```sh
docker pull ghcr.io/dsh-teamwork/server:latest
docker rm -f dsh-teamwork
```

升级时保持密钥不变。完整的运维手册（所有配置项、升级与恢复）见 [Self-hosting the community server](https://github.com/dsh-teamwork/dsh-teamwork-platform/blob/main/docs/ops/self-hosting.md)（英文）。
