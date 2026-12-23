---
title: 命令与 CLI
description: DSH 中所有 /teamwork-cli 命令，以及为 DSH 登录的 teamwork dsh 命令。
---

更新后，`/teamwork` 是显式调用技能的入口，后面用自然语言描述任务。原来的子命令写法请在原生 DSH 中改用 `/teamwork-cli`。终端里的独立 CLI 不变。

`/teamwork-cli` 用于在 DSH 的命令输入框（不是系统终端）中处理团队内容。其中 `members`、`knowledge`、`artifact` 和 `loop` 命令的写法和选项与 [Teamwork CLI](/docs/coding-agents) 相同，以会话中 agent 的身份执行：对知识文档的修改以修改建议提交，只有在直接接受 agent 修改的空间里才立即生效；协作事项只保存为草稿，由你在 Teamwork 面板中发出。只属于一个团队、或会话为某个团队工作时，可以省略 `--team`。ID 可以通过 `/teamwork-cli list` 查看，`/teamwork-cli help` 列出全部命令。

登录、退出、同步、状态和设备 PIN 不是 `/teamwork-cli` 命令：请使用 Teamwork 面板，或在那台电脑的终端中使用 [`teamwork dsh`](#在服务器上-teamwork-dsh)。

| 命令 | 作用 |
| --- | --- |
| `/teamwork-cli members` | 团队成员，以及文档中提及每个人的写法。 |
| `/teamwork-cli knowledge spaces` | 你可阅读的知识空间，以及 agent 的修改是否直接生效。 |
| `/teamwork-cli knowledge search <query>` | 搜索团队知识库。 |
| `/teamwork-cli knowledge read <id>` | 阅读一篇文档。 |
| `/teamwork-cli knowledge propose <id> --base-version <n> --file <path> --note <why>` | 为文档提交新版本的修改建议。 |
| `/teamwork-cli knowledge add --space <id> --title <title> --file <path> --note <why>` | 新增一篇文档；在需要复查 agent 修改的空间里以修改建议提交。 |
| `/teamwork-cli artifact create --title <title> --directory <dir>` | 把一个文件夹发布为共享页面。 |
| `/teamwork-cli artifact update <id> --base-version <n> --directory <dir>` | 发布它的新版本。 |
| `/teamwork-cli artifact state get <id> [--path <path>]` | 读取共享记录，省略路径时查看字段说明和页面版本。 |
| `/teamwork-cli artifact state query <id> --file <query.json>` | 按条件查询共享数据。 |
| `/teamwork-cli artifact state put <id> --path <path> --base-version <n> --rev <n> --file <record.json>` | 新增或替换一条完整记录，新增时修订号填 0。 |
| `/teamwork-cli loop list \| read <id> \| drafts` | 查看团队的协作事项和你的草稿。 |
| `/teamwork-cli loop open \| reply` | 起草新事项或回复，由你在面板中发出。 |
| `/teamwork-cli list` | 列出你可用的模型，以及会话所属团队的插件和技能。 |
| `/teamwork-cli use <id>` | 在这个会话中使用团队模型。 |
| `/teamwork-cli tools` | 查看 DSH 可见的工具名称。 |
| `/teamwork-cli plugins` | 检查团队插件在这台 DSH 上的状态。 |
| `/teamwork-cli install <id>[@<version>]` | 预览插件安装；加上 `confirm` 再次运行即安装。 |
| `/teamwork-cli session [check]` | 查看会话状态；`check` 重新核对团队权限。 |
| `/teamwork-cli continue <instruction>` | 通过就绪检查后发送后续指令。 |
| `/teamwork-cli cancel` | 请求停止当前会话。 |
| `/teamwork-cli retry` | 预览恢复操作；`retry confirm` 执行。 |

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
