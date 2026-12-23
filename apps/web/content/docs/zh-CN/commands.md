---
title: Teamwork 命令
description: 在 DSH 会话里描述团队任务，或在终端管理 DSH。
---

在 DSH 会话中输入 `/teamwork`，后面直接写想做的事。例如：`/teamwork 帮我找最新的发布检查清单，给我文档链接，不要修改。` 如果出现团队选择，请选本次任务所属的团队。安装插件和技能请使用 Teamwork 面板。

需要在脚本里搜索或更新内容，请在终端使用独立的 [Teamwork CLI](/docs/coding-agents)。它与 DSH 分开登录。

## 在服务器上：teamwork dsh

在 DSH 所在的机器上，Teamwork CLI 的 `teamwork dsh`（`npm install -g @dsh-teamwork/cli` 安装）可以在终端里完成 Teamwork 面板的操作，不需要浏览器，适合运行在服务器上的 DSH，或手边正好有终端的时候。DSH 必须以同一个用户在这台机器上运行；命令通过 `~/.dsh`（或 `$DSH_HOME`）中的插件目录找到它。支持 Linux 和 macOS。`teamwork dsh login` 为这台 DSH 登录；CLI 的其他命令（从 `teamwork login` 开始）是给 DSH 以外的编程 Agent 用的独立登录（见[其他编程 Agent](/docs/coding-agents)）。

| 命令 | 作用 |
| --- | --- |
| `teamwork dsh server [url]` | 查看或设置 Teamwork 服务器；自托管团队先设置这一项。 |
| `teamwork dsh login` | 打印登录链接，在任意浏览器中打开。 |
| `teamwork dsh authorize <code>` | 用页面上显示的授权码完成登录。 |
| `teamwork dsh status` | 查看登录、团队、同步、中继和已配对的设备。 |
| `teamwork dsh sync` | 立即同步团队配置。 |
| `teamwork dsh logout` | 退出登录，并移除团队资源。 |
| `teamwork dsh pin set` | 设置设备 PIN，同时解除多次输错后的锁定；`pin clear` 关闭 PIN。 |
| `teamwork dsh device pair` | 打印配对码，并在终端里画出手机 App 的配对二维码；浏览器在 My DSH 里输入这个配对码。 |
| `teamwork dsh device list` | 查看已配对和等待中的设备，以及等待中设备的安全码。 |
| `teamwork dsh device accept <id>` | 设备显示相同的安全码后确认它；`reject <id>` 拒绝。 |
| `teamwork dsh device revoke <id>` | 移除一台已配对的设备。 |
