<p align="center"><img src="https://raw.githubusercontent.com/dsh-teamwork/dsh-teamwork-platform/main/apps/web/public/icon.png" width="72" height="72" alt="DSH Teamwork"></p>

# DSH Teamwork Platform

[English](README.md) · 简体中文

[![CI](https://github.com/dsh-teamwork/dsh-teamwork-platform/actions/workflows/ci.yaml/badge.svg)](https://github.com/dsh-teamwork/dsh-teamwork-platform/actions/workflows/ci.yaml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

**从一个人的 DSH，到整个团队的 AI 工作空间。**

既要商业 AI 产品的完整体验，也要开源生态的自由与掌控。

**模型自己选，数据自己管，成果留给团队。**

DSH Teamwork 基于 DeepSeek Harness（DSH）开源生态构建。在桌面或终端开始工作，用网页或手机跟进进度，把报告分享给同事审阅。团队可以自主选择模型，统一管理权限和预算，也可以在自己的服务器上部署开源社区版。

这里是 [DSH Teamwork](https://www.dshteamwork.com) 开源社区版服务器与网页控制台。成员通过 [DSH 插件](https://github.com/dsh-teamwork/dsh-teamwork)连接，供应商密钥保留在网关服务器上。

![演示团队的中文主页](apps/web/public/docs-media/zh-CN/home.webp)

## 团队可以使用的功能

| 能力 | 社区版提供的功能 |
| --- | --- |
| 团队协作 | 引用知识文档，发布有版本记录的共享页面，通过协作事项发起审阅或交接。 |
| 多端协同 | 配对浏览器或手机，跟进在线电脑上的 DSH 会话，批准操作。 |
| 团队资源 | 共享模型、精确插件版本和技能；一个人可以加入多个团队。 |
| 团队工作区 | 在团队工作区开始的会话为该团队工作：使用团队的技能和知识库，预设仍是成员自己的 DSH 预设。 |
| 团队资产 | 成员上传插件和技能到团队目录，管理员选择团队默认版本。 |
| 版本与备份 | 保留发布历史，支持对比、资源导出及历史恢复。 |
| 使用量与预算 | 使用量报表、模型参考价格，以及团队／成员／供应商限额；参考积分不是现金钱包。 |
| 私有插件存储 | 本地目录或兼容 S3 的私有存储、认证下载与摘要校验。 |
| 实例管理 | 独立的实例管理员角色、目录和不含秘密值的诊断。 |

网页控制台支持英文和简体中文，截图来自本地演示团队。发布使资源可供团队成员使用，不会自动在成员电脑上安装插件。

## 选择使用方式

| 方式 | 从这里开始 |
| --- | --- |
| 托管服务 | 打开 [www.dshteamwork.com](https://www.dshteamwork.com)，创建／加入团队，再安装 DSH 插件。 |
| 自建社区版 | 用 Docker Compose 运行预编译镜像，或用 `npx @dsh-teamwork/server`、发行版二进制运行。 |
| DSH 插件 | 在 DSH 宿主中安装 `@dsh-teamwork/dsh-teamwork`，可连接托管或自建服务。 |

托管中转和匹配的 Teamwork 手机 App 不属于社区版服务器。托管服务另有商业账号／支付功能；社区版的团队配置、资产目录及参考预算不依赖这些组件。

## 使用 Docker 自建

需要 Docker 和 Docker Compose。把 `compose.yaml` 下载到一个空目录，Compose 会拉取预编译镜像 `ghcr.io/dsh-teamwork/server`（支持 amd64 和 arm64）：

```sh
mkdir dsh-teamwork && cd dsh-teamwork
curl -fsSLO https://raw.githubusercontent.com/dsh-teamwork/dsh-teamwork-platform/main/compose.yaml
docker compose up -d
docker compose logs server
```

如果想从源码构建，请克隆本仓库，在仓库目录中运行 `docker compose up -d --build`。

打开控制台创建首个账号：在第一个账号创建之前，登录页只提供这一项操作，谁先打开谁就能创建，所以请在公开地址之前完成。默认本地控制台为 `http://localhost:3000`；Compose 的 `data` 卷保留数据库、密钥和本地插件包。在控制台创建团队并添加成员。

供其他电脑访问时，将 `APP_URL` 设置为实际 HTTPS 地址并部署 TLS 反向代理。成员在 Teamwork 登录面板选择该服务器，再授权 DSH。插件只在本机回环地址上接受明文 HTTP。

不用 Docker 时，`npx @dsh-teamwork/server`（需要 Node.js 18 或更高版本）或[发布页](https://github.com/dsh-teamwork/dsh-teamwork-platform/releases/latest)上的二进制会在 `127.0.0.1:3800` 运行同一个服务器，数据保存在 `~/.dsh-teamwork`。[自建运维指南](docs/ops/self-hosting.md)（英文）涵盖配置、存储、首个账号、升级、验证和备份。

## 连接 DSH 并开始团队会话

**DSH 桌面版：**在应用内 **Plugins → Add plugin（插件 → 添加插件）** 安装 `@dsh-teamwork/dsh-teamwork`，启用并按提示重启。

**CLI web profile：**

```sh
dsh plugin --profile web add @dsh-teamwork/dsh-teamwork
dsh web
```

在 Teamwork 登录面板选择自建服务器，授权并同步。在团队工作区新建会话（其他会话在 `/teamwork` 询问团队时绑定一次），再选择团队模型。用 `/teamwork` 查询团队配置或个人使用量。

成员可上传插件和技能，管理员可管理团队默认、配置和预算，也可恢复历史配置。供应商密钥和初始账号密码使用网页安全表单输入。命令和本机审批行为见[插件使用指南](https://github.com/dsh-teamwork/dsh-teamwork/blob/main/docs/zh-CN/guide.md)。

## 数据与管理

- 一个 Go 程序提供 API、控制台、模型网关和实例管理控制台。本地默认 SQLite，也支持 Postgres 和 MySQL。
- 供应商密钥通过服务端密钥加密保存；团队提示词和模型上下文经过网关发送给配置的供应商。
- 完整运维备份需包含数据库、私有插件文件和生成的密钥。资源导出不能替代完整服务器备份。
- 实例管理员由 `ADMIN_EMAILS` 明确指定，与团队成员身份独立，通过获授权账号访问 `/manage`。`SERVICE_ROLE` 支持合并、用户和管理进程；提供插件文件的多个进程需要访问同一份保留数据。

两种存储均使用 `teams/{teamId}/plugins/{packageId}.tgz`。启动时会校验并复制数据库引用的旧平铺文件，再对外提供成员服务，保留原文件；`--migrate-artifact-paths` 可离线执行该过程。升级或回滚前请阅读[存储迁移说明](docs/tech/shared-resources.md#private-plugin-packages)。

[文档索引](docs/README.md)（英文）提供架构、团队资源契约、使用量核算、存储和管理说明。

![保留的发布版本与资源备份操作](docs/tech/images/versions-and-backups-zh.png)

## 从源码构建与贡献

使用 `.nvmrc` 中的 Node 版本、pnpm 10.18.1，以及 `server/go.mod` 中的 Go 版本：

```sh
pnpm install --frozen-lockfile
pnpm build
./server/dist/dsh-teamwork
```

本地默认地址为 `http://127.0.0.1:3800`，私有数据保存在 `~/.dsh-teamwork`，启动后按照输出链接创建首个账号。[CLAUDE.md](CLAUDE.md)（英文）包含开发命令和完整推送前检查。PR 会运行这些检查；提交使用 `git commit -s` 加入 `Signed-off-by:`，确认 [DCO](https://developercertificate.org/)。问题反馈到 [Issues](https://github.com/dsh-teamwork/dsh-teamwork-platform/issues)。

## 许可证

[Apache License 2.0](LICENSE)。DSH Teamwork 名称和鲸鱼标识另受 [NOTICE](NOTICE) 约束，分叉项目应使用自己的品牌。带独立许可证的目录以其文件为准。
