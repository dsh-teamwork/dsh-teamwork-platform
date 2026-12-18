---
title: 在 DSH 里用团队
description: 在 DSH 里使用团队模型、会话、插件、技能和 MCP 服务器，以及分享你自己的。
---

登录后，团队模型会出现在你的模型列表里，团队共享的其他内容都在 **Teamwork** 面板中。除了模型，其余内容都不会自动装上：装什么、装在哪台电脑上，由你决定。

## 使用团队模型

团队模型和你自己的模型一起出现在 DSH 的模型菜单里。调用经团队服务器转发，你的电脑不需要密钥，团队预算对这些调用生效。在控制台的 **我的用量** 里，可以看到每个团队模型的单价、适用于你的限额，以及按模型和按天统计的消耗。

支持推理强度的模型，会在模型旁显示推理强度选项，默认使用模型自己的默认值。

## 为团队开启会话

1. 打开 **Teamwork**，在团队首页点 **新会话**。会话在团队工作区打开，使用 DSH 的默认预设。
2. 选择模型（团队模型或你自己的），发送第一条消息。

在团队工作区或其中的子文件夹开启的会话为该团队工作：它能用团队的技能、MCP 服务器和知识，`/teamwork` 也为该团队操作。在其他地方开启的会话不属于任何团队，直到你用 `/teamwork` 选定一个团队；之后它一直属于这个团队。预设始终是 DSH 自己的：和不用 Teamwork 时一样，选你习惯的那个。

## 安装插件、技能和 MCP 服务器

面板里的 **DSH 插件**、**Skill 技能** 和 **MCP 服务器** 页面用法相同：团队共享的每一项一张卡片，推荐的在前，**安装到这台**、**跟随最新版本** 和 **卸载** 都只对这台电脑生效。

- **插件**固定到确切版本，所有人运行同一份构建。DSH 会显示确切版本，并在运行插件代码前征求你的同意。在命令输入框用 `/teamwork-cli plugins` 和 `/teamwork-cli install <id>` 也可以。
- **技能**是一个文件夹，当它的描述与任务相符时 Agent 会读取它。装好后，这台电脑上为该团队工作的会话都能用。
- **MCP 服务器**以模板形式共享远程服务器。安装后在它的卡片上填入你自己的 **凭据**，凭据只保存在这台电脑的 DSH 里，不会发给团队。如果新版本会把你的凭据发往另一个地址，它会保持关闭，直到你确认。

## 问 `/teamwork`

在为团队工作的会话里，`/teamwork` 可以回答团队知识、资源、你的用量和预算方面的问题。管理员还可以让它管理成员、邀请、预算、模型和资源目录；它要做的任何修改都会准确展示，并等你同意。

## 分享好用的东西

在 Teamwork 面板对应类别的页面里分享。分享的内容以你的名义发布，全队可见；它不会被安装到任何地方，管理员可以把它设为推荐。

- **插件：** **本地插件** 列出这个配置里的插件；点 **上传到团队**，本地版本更新时点 **更新到团队**。上传前你会看到确切的打包内容。
- **技能：** **本地技能** 列出 DSH 技能文件夹（`~/.agents/skills`）里的技能。分享时先展示文件，你确认后才上传。服务器会拒绝链接、文件夹外的路径，以及 `.env`、密钥这类私密文件。
- **MCP 服务器：** **本地 MCP 服务器** 可以分享 DSH 设置里的远程服务器。请求头里的密钥会变成每位成员自己填写的凭据。本地（stdio）服务器永远不会被分享。

打开你分享过的内容可以发布新版本，或点 **下架**。已经装了的人会保留它。

## 在其他编程工具里用团队

- **在 OpenCode 或任何兼容 OpenAI 的工具里调用团队模型：** 向管理员要一个 **网关密钥**（[模型与预算](/docs/models#网关密钥)）。它的调用记在团队名下，单独一行统计，不算你的。
- **在 OpenCode、Claude Code 或 Codex 里使用知识文档、共享页面、技能和协作事项：** 安装 Teamwork CLI，以你自己的身份登录。把下面这段发给你的 Agent，它会自己完成设置：

  ```text
  Help me set up the DSH Teamwork CLI (npm package @dsh-teamwork/cli, command
  `teamwork`) so you can use my Teamwork team: its knowledge, artifacts, skills,
  MCP servers and loops.

  If you can run commands on my computer, do the steps yourself. If you can't,
  walk me through them one at a time and ask me to paste back each output.

  1. Check what's already there. Don't change anything yet.
  - Node.js 20 or newer: `node --version`.
  - The CLI: `teamwork --version`. If it is there, `teamwork status` says
    whether it is signed in, to which server, and in which teams.
  - Which coding agent you are. Only OpenCode has a `teamwork connect` target;
    any other agent uses the commands directly.
  Tell me what you found and what's missing.

  2. Install or update the CLI: `npm install -g @dsh-teamwork/cli`
  (with sudo if npm's global folder needs it). Then `teamwork --version`.

  3. Sign in, if `teamwork status` says I'm not signed in:
  - Run `teamwork login` and show me the link it prints. I open it, sign in and
    confirm. If the browser is on this computer, it finishes on its own.
  - If my browser is on another machine, I run `teamwork login --paste` myself
    in a terminal and paste the code the page shows.
  - A self-hosted team adds `--server <its address>`.
  Then run `teamwork status` and show me my teams.

  4. Connect:
  - OpenCode: run `teamwork connect --target opencode` and show me what it
    would change, then run it again with `--yes`. It writes the Teamwork skill
    and each team's provider into OpenCode's settings. To call team models, I
    ask a team admin for a gateway key and set the variable it names.
  - Any other agent: read `teamwork --help`. Every command takes `--json`.
    Search before you write: `teamwork knowledge search <query>`.

  5. Finish: restart OpenCode if you connected it, and tell me what is set up.
  `teamwork disconnect --target opencode --yes` undoes the connection, and
  `teamwork logout` signs out.
  ```

  CLI 不会调用团队模型；它的登录记录在你账号的 **已授权设备** 里，可以随时撤销。

## 常见问题

**我在好几个团队里。** 插件会同步所有团队；Teamwork 面板里的团队选择器只是切换你正在浏览的团队。

**团队模型调用被拒绝。** 可能是团队预算或你自己的额度用完了：控制台的 **我的用量** 会显示适用的限额。否则请联系管理员，没有设置单价的模型无法调用。

**想让每台电脑都有某个技能。** 需要在每台电脑上分别安装：安装按电脑进行，笔记本和服务器上可以装不同的东西。
