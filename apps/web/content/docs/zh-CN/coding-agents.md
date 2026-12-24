---
title: 接入编程 Agent 和聊天应用
description: 为 Claude Code、Codex 或 OpenCode 安装 Teamwork CLI 和技能，或通过 MCP 连接 Claude、ChatGPT，让它们查阅团队知识文档。
---

DSH 以外的编程 Agent，比如 Claude Code、Codex 或 OpenCode，通过 **Teamwork CLI**（`teamwork` 命令）和 **Teamwork 技能** 接入团队：技能告诉 Agent 什么时候、怎样用这个命令。装好以后，Agent 可以搜索团队知识文档并注明引用的版本，把经验作为修改建议提交回去，把报告发布成共享页面，还能读取协作事项并起草回复，由你确认发送。

Claude、ChatGPT 这类聊天应用没有终端，改为[通过 MCP 连接](#连接-claude-chatgpt-或其他-mcp-客户端)，无需安装任何东西。DSH 两者都不需要，它用 [Teamwork 插件](/docs/install)。

## 用一段提示词安装

1. 复制下面的提示词。
2. 粘贴给你的 Agent。它会先检查现状，再安装 CLI 和技能，并告诉你改了什么。
3. 它请你登录时，自己完成：[授权 CLI](#授权-cli)。
4. 新开一个 Agent 会话，让它加载技能。

```text
请帮我把你接入我的 DSH Teamwork 团队，让你可以搜索团队知识文档、提交经验、发布共享页面和读取协作事项。需要两部分，缺一不可：
- Teamwork CLI：`teamwork` 命令，来自 npm 包 `@dsh-teamwork/cli`。
- Teamwork 技能：告诉你什么时候、怎样使用这个命令。

如果你能在我的电脑上运行命令，就自己完成下面的步骤；如果不能，就一步一步带我做，每一步请我把输出贴回给你。

1. 先检查现状，暂时不要改动任何东西。
- 我的操作系统，以及 Node.js：运行 `node --version`，需要 20 或更新。
- CLI：运行 `teamwork --version`；如果能运行，再运行 `teamwork team status`。
- 你是哪个 Agent，以及你的技能目录：Claude Code 是 ~/.claude/skills，Codex 是 ~/.codex/skills，OpenCode 是 ~/.config/opencode/skills。
- 技能：这个目录里是否已经有 `teamwork/SKILL.md`。
告诉我你发现了什么、还缺什么。

2. 如果没有 Node.js 或版本低于 20，停下来，请我从 https://nodejs.org 安装。

3. 安装或更新 CLI：`npm install -g @dsh-teamwork/cli@latest`，然后运行 `teamwork --version`。

4. 登录由我自己完成。请我在自己的终端运行 `teamwork login`（如果我的团队用自己的服务器，加上 `--server <地址>`，先问我地址），打开它打印的链接，确认页面标题是"连接 Teamwork CLI"，再点"授权 Teamwork CLI"。不要替我登录，也不要打开或打印 CLI 配置目录里的文件。我说完成后，运行 `teamwork team status`，把我的团队列给我看。

5. 把技能装进第 1 步找到的技能目录，例如 `teamwork skill export ~/.claude/skills`。它会在那里写入 `teamwork/SKILL.md`，不需要登录。如果你不读取技能目录，告诉我，并改为在你的指令文件里加一句：`teamwork` 命令可以访问我的团队，`teamwork --help` 列出它能做什么。

6. 收尾：
- 提醒我新开一个会话，让技能生效。
- 在新会话里用 `teamwork knowledge search "<我工作中的一个词>" --json` 检查一下。

如果哪一步失败，请查看 https://www.dshteamwork.com/docs/coding-agents
```

## 手动安装

需要 Node.js 20 或更新版本。

1. 安装 CLI：

   ```bash
   npm install -g @dsh-teamwork/cli
   ```

2. 登录：[授权 CLI](#授权-cli)。
3. 把技能写进 Agent 的技能目录：

   | Agent | 命令 |
   | --- | --- |
   | Claude Code | `teamwork skill export ~/.claude/skills` |
   | Codex | `teamwork skill export ~/.codex/skills` |
   | OpenCode | `teamwork skill export ~/.config/opencode/skills` |
   | 其他 Agent | `teamwork skill export <它的技能目录>` |

4. 新开一个 Agent 会话。

更新 CLI 以后，再运行一次同样的 `teamwork skill export`，技能就会更新到最新；它不会覆盖别的同名为 `teamwork` 的技能。

## 授权 CLI

CLI 以你的身份通过浏览器登录，和 DSH 插件一样。

1. 在你自己的终端运行 `teamwork login`。如果团队用自己的服务器，加上地址：`teamwork login --server https://teamwork.example.com`。
2. 在已登录控制台的浏览器里打开它打印的链接。
3. 确认页面标题是 **连接 Teamwork CLI**，选择它可以访问的范围（见下文），点 **授权 Teamwork CLI**。这和 Claude、ChatGPT 连接时显示的是同一个授权页面。终端会自动完成登录。
4. 运行 `teamwork team status`，会列出你的团队。

如果浏览器和终端不在同一台电脑上，运行 `teamwork login --paste`，把页面显示的授权码粘贴进去。

加上 `--read-only` 和 `--team <id>[,<id>…]`，授权页会预先选好只读和这些团队；最终仍由你在页面上确认。

请自己登录，不要让 Agent 代劳：授权是你的决定，页面也写明只在你自己运行了命令时才继续。

### CLI 能做什么

在授权页上，你可以选择 **读写** 或 **只读**，以及 **全部团队** 或勾选的团队。从最后一次使用起 30 天内，在你选择的团队里，CLI 可以：

- 读取团队知识文档，对文档提交修改建议，或新增文档；如果知识空间要求审核 Agent 的修改，会先交给编辑审核；
- 发布共享页面并追加版本，在你于控制台分享之前只有你能看到；
- 在支持共享数据的页面上查询记录，有权限时可新增或替换单条记录；
- 读取协作事项并保存草稿，由你自己在控制台或 DSH 里发送；
- 列出、发布和安装团队技能；
- 用 `teamwork team members` 列出团队成员，在文档里把某人设为负责人或提及他们（`@[名字](id)`）。

选择只读时，它只能做其中的读取。无论怎么选，它都不能调用团队模型，不能在协作事项里替你处理或发送草稿，也不能修改成员、预算或任何团队设置。无论 Agent 收到什么要求，都只能在这个范围内行动。

### 让它退出登录

- 在这台电脑上：`teamwork logout`。
- 在任何地方：控制台 **账户** → **已授权设备**，找到 **Teamwork CLI**，点 **退出登录**。它的下一次请求就会失效。

你被移出某个团队后，CLI 也会立即失去对那个团队的访问。

## 连接 Claude、ChatGPT 或其他 MCP 客户端

每个 Teamwork 服务器同时也是一个远程 MCP 服务器，地址是服务器地址加上 `/mcp`：托管服务是 `https://www.dshteamwork.com/mcp`，自己的服务器则类似 `https://teamwork.example.com/mcp`。

1. 在应用里添加自定义连接器（Claude：**设置** → **连接器** → **添加自定义连接器**；ChatGPT：在开发者模式下添加连接器），粘贴这个地址。客户端 ID 和密钥留空。
2. 应用会打开 Teamwork 的 **连接** 页面。确认上面写的是哪个应用，选择 **读写** 或 **只读**，以及 **全部团队** 或勾选的团队，点 **授权** 加应用名的按钮。
3. 直接向它询问团队的事：它可以列出你的团队、搜索和阅读知识文档；有写权限时，还能提交修改建议、发布共享页面，以及起草协作事项由你发送。

它能做的与 CLI 相同，并且限于你选择的范围。技能和 MCP 服务器仍由 CLI 负责，因为它们要安装到你的电脑上。这个应用会以 **MCP 客户端** 出现在 **账户** → **已授权设备** 中，可以在那里让它退出登录。

## 怎样选入口？

下表只比较 Agent 能执行的操作。你可以在网页、手机或 Teamwork 面板上检查并发送已保存的草稿，Agent 不能代发。无论从哪个入口搜索，都只能看到你有权阅读的文档。

| 操作 | DSH | `/teamwork` | CLI | MCP |
| --- | --- | --- | --- | --- |
| 查看当前团队功能和授权 | ✓ | ✓ | ✓ | ✓ |
| 列出已授权团队或已有草稿 | — | — | ✓ | ✓ |
| 查找成员用户名 | — | ✓ | ✓ | ✓ |
| 浏览、搜索、读取文档，提交新增或修改建议 | ✓ | ✓ | ✓ | ✓ |
| 在允许智能体直接编辑的空间重命名文档 | ✓ | — | ✓ | ✓ |
| 管理文件夹、恢复文档或审核建议 | ✓ | — | — | — |
| 列出、查看和发布页面及新版本 | ✓ | ✓ | ✓ | ✓ |
| 打开可编辑的副本或局部修改页面文件 | ✓ | ✓ | — | — |
| 重命名、恢复、分享或删除页面 | ✓ | — | — | — |
| 查询或更新页面共享数据 | ✓ | ✓ | ✓ | ✓ |
| 查看协作事项，起草请求或回复 | ✓ | ✓ | ✓ | ✓ |
| 管理 OpenCode 的团队技能 | — | — | ✓ | — |
| 使用任务指南或执行管理员操作 | — | ✓ | — | — |

DSH 指团队会话中的原生工具。`/teamwork` 任务会先加载对应指南再编辑页面文件，读写共享数据需要动态页面指南。实际权限取决于团队设置、你的角色和资源授权。草稿只能由你发送。

## 确认团队能力和查看后续结果

用 `teamwork team status --json` 或 MCP 的 `team_status` 查看服务版本、成员角色、当前连接的读写权限和团队已开通的功能。`assistant` 表示团队助手可用，`cloudDsh` 表示团队已开通云端 DSH，不代表当前连接能操作助手或已有云电脑在运行。共享数据需要团队启用 `artifactState` 并具备相应的页面权限，无需启动云电脑。

- 知识搜索每个团队每页最多 30 条。网页、手机和 Teamwork 面板都能查看第一页之后的结果。查看下一页可用 `teamwork knowledge search "发布" --team TEAM --before CURSOR`，或在 `knowledge_search` 里传入 `before`，保持团队和关键词不变。
- 用 `teamwork artifact list --team TEAM` 查自己的页面，加 `--list shared` 查别人分享的页面。翻页时保留原列表并加 `--before`。`teamwork artifact read PAGE --team TEAM` 查看页面信息和版本，不返回文件正文。MCP 对应 `artifact_list` 的 `list`、`before` 参数和 `artifact_read`。
- 知识搜索和共享记录查询都会返回总数 `total` 和下一页标记 `next`。查询记录时，将 `next` 填入查询对象的 `before`，保持集合、筛选和排序不变。`next` 为空时已到最后一页。

## 从结果打开网页

MCP 和 CLI 的内容查询和写入结果会带上网页链接。CLI 直接显示地址；使用 `--json` 或 MCP 时，读取结果的 `url`，搜索时每条命中都有自己的链接。可以告诉 Agent：“把查到的文档标题和链接一起给我。”

- 已保存的文档打开正文，待审核的修改打开建议页。指定历史版本读取时，链接指向那个版本。
- 发布、更新共享页面或读写共享数据时，链接打开对应页面。查询记录时用外层的 `url`，不要把记录内容里的网址当成页面地址。
- 协作事项和草稿分别打开对应详情。转发链接不会改变谁能查看，也不会发送草稿。

用 `teamwork team list` 或 `team_list` 选择团队。用 `knowledge_tree` 浏览知识树，`knowledge_create` 新建文档，`knowledge_update` 携带刚读取的版本提交修改。根据结果区分已生效和待审核。用 `artifact_create` 创建作品，`artifact_update` 携带作品 ID 和基础版本更新作品。用 `loop_draft_reply` 携带协作事项 ID 保存回复草稿，草稿不会发送。

要查已归档的协作事项，运行 `teamwork loop list --box archived`，或给 `loop_list` 传入 `box: "archived"`。在 MCP 中起草请求时，把 `team_members` 返回的成员用户名传给 `loop_draft_request`，带不带 `@` 都可以。

## 更新共享页面里的数据

只改订单金额，不改页面布局时，用共享数据，不要重新发布页面。页面要先定义共享数据。更新 CLI 后，重新导出 Teamwork 技能并新开会话；使用 MCP 时刷新工具列表。

可以直接告诉 Agent：“读取这个页面的字段说明，查出金额至少为 10 的订单，按金额从高到低列出前 10 条。先不要修改。”

### 先读字段，再读记录

从页面地址 `/teams/TEAM/artifacts/PAGE` 取出团队和页面编号，替换示例中的 `TEAM` 和 `PAGE`。可用 `teamwork artifact state --help` 查看命令示例。MCP 先用 `team_list` 和 `artifact_list` 查编号。调用 `artifact_state_dictionary` 时先只传 `teamId` 和 `artifactId`，查看页面版本 `version`、字段、单位和允许的操作；再调用 `artifact_state_get` 并传入 `path: "orders/1"` 读取这条记录的内容和修订号 `rev`。对应的 CLI 命令是：

```sh
teamwork artifact state dictionary PAGE --team TEAM --json
teamwork artifact state get PAGE --team TEAM --path orders/1 --json
```

### 按条件查一组记录

将下面的内容保存为 `query.json`。用 MCP 时，把相同字段连同 `teamId` 和 `artifactId` 传给 `artifact_state_query`。`docs` 只包含你能读取的下一级记录。最多 8 个筛选条件，须全部满足；最多按 2 个字段排序，默认升序，降序用 `dir: "desc"`。默认返回 100 条，最多 500 条。

```json
{"collection":"orders","where":[{"field":"amount","op":">=","value":10}],"orderBy":[{"field":"amount","dir":"desc"}],"limit":10}
```

```sh
teamwork artifact state query PAGE --team TEAM --file query.json --json
```

### 新增或替换一条记录

需要读写授权和页面写入权限。假设页面版本是 2，订单修订号是 3，完整记录只有金额一个字段。把金额改为 20 时，`artifact_state_put` 的参数是：

```json
{"teamId":"TEAM","artifactId":"PAGE","path":"orders/1","version":2,"rev":3,"data":{"amount":20}}
```

CLI 的 `record.json` **只放完整记录**，本例为 `{"amount":20}`，不加 `data` 外层。若还有其他字段，要保留原值。版本和修订号请使用刚才读到的值。

```sh
teamwork artifact state put PAGE --team TEAM --path orders/1 --base-version 2 --rev 3 --file record.json --json
```

`create` 只允许新增，`replace` 只允许替换，`upsert` 两者都允许。仅当记录不存在且允许新增时用 `rev: 0`。写入后核对返回的金额和新修订号。字段说明不全时不要猜；遇到冲突就停下，重新读取并核对差异，不要直接覆盖。

## 常见问题

**CLI 会保存我的密码或密钥吗？** 它只保存自己的登录凭据，位于 `~/.config/dsh-teamwork/account.json`，只有你能读取。Teamwork 技能也要求 Agent 不要读取它。

**设备列表里的 CLI 和我的 DSH 是一回事吗？** 不是。两者各自登录，可以分别退出。

**怎样卸载？** 删除 Agent 技能目录里的 `teamwork` 文件夹，运行 `teamwork logout`，再运行 `npm uninstall -g @dsh-teamwork/cli`。

**Agent 提示 `cli_forbidden`。** 这个操作不对 CLI 开放，或者你只授权了只读。请在控制台里完成，或以 **读写** 重新授权。
