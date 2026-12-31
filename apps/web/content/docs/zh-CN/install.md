---
title: 安装 Teamwork 插件并登录
searchTitle: DeepSeek Harness 插件安装教程：接入团队 AI 工作空间
description: 在 DeepSeek Harness 中安装或更新 Teamwork 插件，通过浏览器确认登录，排查常见安装问题。
---

插件是 npm 包 `@dsh-teamwork/dsh-teamwork`。把它装进你实际使用的 DSH，然后在 **Teamwork** 面板里登录，大约一分钟。

## 安装插件

### DSH 桌面版

1. 在应用中打开 **Plugins → Add plugin**（插件 → 添加插件）。
2. 输入包名，安装并启用：

   ```text
   @dsh-teamwork/dsh-teamwork
   ```

3. 按提示重启。

桌面版管理自己的配置，所以请在应用内安装和更新插件。用 CLI 安装的插件不会出现在桌面版里。

### DSH CLI 与网页版

DSH 用 pnpm 安装插件，所以在启动 DSH 的终端里 `pnpm --version` 必须能运行；不能的话先 `npm install -g pnpm@latest`。pnpm 11 及以上，先按 [Linux 服务器](#linux-服务器)第 3 步加两项配置。

装到你使用的配置里（下面是 `web`，如果你的配置名不同请替换）：

```sh
dsh plugin --profile web add @dsh-teamwork/dsh-teamwork
dsh web
```

如果网页版进程已经在运行，按宿主的说明重新加载或重启。

## 登录

![登录前的 Teamwork 面板](/docs-media/zh-CN/panel-sign-in.webp)

1. 在 DSH 侧边栏打开 **Teamwork**。
2. 如果团队用的是自己部署的服务器，先点 **服务器** 旁的 **更改**，填入它的地址。默认是 `https://www.dshteamwork.com`。
3. 点 **在浏览器中继续**。浏览器会打开本网站；还没登录的话先登录或注册。
4. 确认页面上显示的是你要用的账号，然后点 **确认授权**。

   ![授权页面](/docs-media/zh-CN/plugin-authorize.webp)

5. 浏览器把授权码交回 DSH，DSH 自动完成登录并同步团队资源。

![登录过程：面板、浏览器确认、DSH 登录完成](/docs-media/zh-CN/plugin-sign-in.gif)

页面会直接把授权码交给 DSH，不再显示。如果浏览器和 DSH 不在同一台电脑上，页面无法交回，请在面板里点 **浏览器在另一台电脑上？改用授权码登录**，页面会显示授权码，粘贴到面板即可。授权码两分钟内有效。在没有浏览器的电脑上，可以在终端运行 `teamwork dsh login` 开始同样的登录（见[命令与 CLI](/docs/commands#在服务器上-teamwork-dsh)）。

之后插件每 60 秒同步一次，DSH 重启后仍保持登录。登录 30 天不使用才会失效；在面板中退出（或运行 `teamwork dsh logout`）会同时在服务器上结束它。要让一台已经不在手边的电脑退出，在控制台打开 **账号设置 → 已授权设备**，切换到 **DSH 插件**标签。

更换服务器会退出登录，并清除上一个服务器的团队资源。除本机回环地址外必须使用 HTTPS。

## Linux 服务器

DSH 可以运行在没有桌面的服务器上。下面在 Ubuntu 或 Debian 的普通用户终端中安装；只有系统安装命令使用 `sudo`。启动 DSH、安装插件和运行 `teamwork dsh` 必须使用同一个用户；如果设置了 `DSH_HOME`，各终端也必须使用同一个值。

1. 安装 Node.js 24 的最新补丁版。需要可用的 `sudo` 权限：

   ```sh
   sudo apt-get update
   sudo apt-get install -y ca-certificates curl
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
   sudo apt-get install -y nodejs
   node --version
   npm view @deepseek-ai/dsh@latest engines
   ```

   Node 必须满足最后一行列出的要求，而不只是主版本达到 24。当前 DSH `0.3.0-rc.5` 要求 `^24.22.3 || >=26.13.1`；本指南的安装与启动已在 Node `24.24.0` 上验证。已有符合要求的 Node 时可跳过安装。没有 `sudo` 时，请让管理员安装，或使用已有的用户目录 Node。

2. 安装 DSH、pnpm 和 Teamwork CLI。显式写 `@latest`，避免 npm 把只有预发布版的 DSH 按 `*` 解析时报 `ETARGET`：

   ```sh
   sudo npm install -g @deepseek-ai/dsh@latest pnpm@latest @dsh-teamwork/cli@latest
   dsh --version
   pnpm --version
   teamwork --version
   ```

   上面的 `sudo` 用于 NodeSource 的系统安装。使用用户目录 Node、全局 npm 目录可写时，去掉 `sudo`。如果只有 npm 的全局目录不可写，也可以使用用户目录安装：

   ```sh
   npm install -g --prefix "$HOME/.local" @deepseek-ai/dsh@latest pnpm@latest @dsh-teamwork/cli@latest
   export PATH="$HOME/.local/bin:$PATH"
   ```

   把这行 `export` 加入 shell 启动文件，并在后续每个终端中确认上面的三个版本命令可用。

3. 首次安装插件之前，创建 `web` 配置，允许安装当天发布的版本，并跳过插件不需要的依赖构建脚本。pnpm 11 及以上否则可能装上旧版本，或报 `ERR_PNPM_IGNORED_BUILDS`：

   ```sh
   dsh plugin --profile web list
   printf 'minimumReleaseAge: 0\nstrictDepBuilds: false\n' >> "${DSH_HOME:-$HOME/.dsh}/profiles/web/pnpm-workspace.yaml"
   dsh plugin --profile web add @dsh-teamwork/dsh-teamwork
   dsh plugin --profile web list
   ```

   第一行会创建配置目录。两项配置只添加一次；已有同名配置时修改原值，不要重复追加。如果此前已经装过旧版本，配置完成后运行 `dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork`。最后的列表应显示插件及其版本。本次验证使用 pnpm `12.31.0`、插件 `0.40.4`；安装时仍出现 peer dependency 和 `protobufjs` 待构建审批提示，但启动及下面的状态命令可用。如果插件未加载，请保留安装输出排查，不要仅凭安装命令退出成功判断。

4. 在会话要工作的项目目录中启动 DSH，把 `/path/to/project` 换成实际目录：

   ```sh
   cd /path/to/project
   dsh web --no-open
   ```

   这是前台进程，保持该终端运行；`Ctrl+C` 停止，关闭终端也可能使它退出。启动会打印类似 `http://127.0.0.1:3080/?token=…` 的地址；保留完整地址，远程浏览器的访问方法见下文。端口以实际输出为准。

5. 在同一台服务器上另开一个终端，让正在运行的 DSH 登录。自建服务器的团队先选择服务器；使用官网时跳过此行：

   ```sh
   teamwork dsh server https://teamwork.example.com
   ```

   然后开始授权：

   ```sh
   teamwork dsh login
   ```

   在你自己电脑或手机的浏览器中打开输出的链接，登录或注册，确认账号后授权。回到服务器终端，把页面显示的两分钟有效授权码替换到下面的 `CODE_FROM_PAGE`：

   ```sh
   teamwork dsh authorize CODE_FROM_PAGE
   teamwork dsh status
   ```

   `login` 输出链接后就退出，不会等待你直接粘贴授权码；需要单独运行 `authorize`。过期时重新运行 `login`。状态应显示 `Signed in: yes` 和所属团队；没有团队时先加入团队，再运行 `teamwork dsh sync`。连接不到插件时，检查 DSH 是否仍在运行，以及用户和 `DSH_HOME` 是否一致。这组命令登录的是 DSH 插件；`teamwork login` 是其他编码代理的独立登录。其余命令见[命令与 CLI](/docs/commands#在服务器上-teamwork-dsh)。

插件的文件保存在 `~/.dsh/dsh-teamwork/`（或 `$DSH_HOME/dsh-teamwork/`），与从哪个目录启动 DSH 无关。

### 从远程浏览器访问

默认 Web 只监听服务器的 `127.0.0.1:3080`，不能在另一台电脑上直接打开服务器 IP 加端口。使用 SSH 转发：在你自己的电脑上另开终端，替换 `user@server` 为服务器的 SSH 用户和地址：

```sh
ssh -N -L 3080:127.0.0.1:3080 user@server
```

保持 SSH 连接和服务器上的 DSH 都在运行，再在自己电脑的浏览器里打开 DSH 启动时打印的**完整地址**，包括 `?token=…`。服务器使用其他端口时，把 SSH 命令中的两处 3080 都换成该端口；本机 3080 被占用时，可以用 `-L 13080:127.0.0.1:3080`，浏览器地址中的端口也改成 13080。不要分享带令牌的地址。

手机 App 或团队控制台的远程入口使用另一条路径：完成上面的插件登录后，按[我的 DSH](/docs/my-dsh)配对并配置远程访问；无需把 DSH 端口暴露到公网。

## 更新

用安装时的方式更新：桌面版在应用的 **Plugins** 页面。CLI 要加 `--latest`，否则不会更新到新的次版本（例如从 0.10 到 0.11）。服务器上还要更新 DSH 和 Teamwork CLI，然后重启 DSH：

```sh
dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork
sudo npm install -g @deepseek-ai/dsh@latest pnpm@latest @dsh-teamwork/cli@latest
```

npm 使用与安装时相同的目录：可写的用户目录 Node 去掉 `sudo`；使用上面的显式用户目录方案时，改用 `npm install -g --prefix "$HOME/.local"` 安装同样的包。升级前用 `npm view @deepseek-ai/dsh@latest engines` 检查当前 Node 要求。

## 常见问题

**装好了，但桌面版里看不到。** CLI 安装改的是 CLI 的配置，不是桌面版的。请在应用里安装。

**DSH 拒绝这个版本。** 检查 DSH 和插件的版本，从 [npm 版本页](https://www.npmjs.com/package/@dsh-teamwork/dsh-teamwork?activeTab=versions)选一个兼容的版本安装。

**新版本装不上。** 有些宿主会在版本发布后等待一段时间。请指定一个 npm 上已经列出的确切版本。

**面板说我不在任何团队里。** 向管理员要一个邀请链接，再等管理员审核通过（[成员与设置](/docs/members#加入团队)）。

**还是解决不了？** 在那台电脑上运行 `teamwork dsh status`，去掉其中的 token 和授权码后，附在 [issue](https://github.com/dsh-teamwork/dsh-teamwork/issues) 里。
