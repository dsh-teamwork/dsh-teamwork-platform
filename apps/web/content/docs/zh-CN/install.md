---
title: 安装 Teamwork 插件并登录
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

DSH 用 pnpm 安装插件，所以在启动 DSH 的终端里 `pnpm --version` 必须能运行；不能的话先 `npm install -g pnpm`。pnpm 11 及以上，先按 [Linux 服务器](#linux-服务器)第 3 步加两项配置。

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

DSH 可以运行在没有桌面的服务器上，再从浏览器或手机 App 使用（[我的 DSH](/docs/my-dsh)）。在 Ubuntu 或 Debian 上，以将要运行 DSH 的用户执行：

1. 安装 Node.js 24 或更高版本：

   ```sh
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

2. 安装 DSH 和 pnpm（DSH 用它安装插件）。NodeSource 的 Node.js 把全局包装在系统目录，所以需要 `sudo`，否则 npm 会报 `EACCES`：

   ```sh
   sudo npm install -g @deepseek-ai/dsh pnpm
   ```

3. 添加任何插件之前，允许 DSH 的配置安装当天发布的版本，并跳过依赖中不需要的构建脚本。否则 pnpm 11 及以上会装上旧版本，或报 `ERR_PNPM_IGNORED_BUILDS`：

   ```sh
   dsh plugin --profile web list
   printf 'minimumReleaseAge: 0\nstrictDepBuilds: false\n' >> ~/.dsh/profiles/web/pnpm-workspace.yaml
   ```

   第一行只是让 DSH 创建配置。请在第 4 步之前执行：已经尝试安装过插件的配置会一直保留它记下的旧版本，直到运行 `dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork`。

4. 安装插件，然后在 `tmux` 会话里启动 DSH，这样退出登录后它仍在运行。请在会话要工作的项目目录里启动：

   ```sh
   dsh plugin --profile web add @dsh-teamwork/dsh-teamwork
   tmux new -s dsh
   cd /path/to/project
   dsh web --no-open
   ```

   按 `Ctrl+B` 再按 `D` 离开；`tmux attach -t dsh` 回到它。

5. 在同一台机器的另一个终端里，安装 Teamwork CLI，让这个 DSH 登录。服务器上不需要浏览器：在任意设备上打开打印出的链接，再把授权码粘贴回来。

   ```sh
   sudo npm install -g @dsh-teamwork/cli
   teamwork dsh login
   ```

   自己部署服务器的团队先运行 `teamwork dsh server https://teamwork.example.com`。其余 `teamwork dsh` 命令见[命令与 CLI](/docs/commands#在服务器上-teamwork-dsh)。

插件的文件保存在 `~/.dsh/dsh-teamwork/`（或 `$DSH_HOME/dsh-teamwork/`），与从哪个目录启动 DSH 无关。

## 更新

用安装时的方式更新：桌面版在应用的 **Plugins** 页面。CLI 要加 `--latest`，否则不会更新到新的次版本（例如从 0.10 到 0.11）。服务器上还要更新 Teamwork CLI，然后重启 DSH：

```sh
dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork
sudo npm install -g @dsh-teamwork/cli
```

## 常见问题

**装好了，但桌面版里看不到。** CLI 安装改的是 CLI 的配置，不是桌面版的。请在应用里安装。

**DSH 拒绝这个版本。** 检查 DSH 和插件的版本，从 [npm 版本页](https://www.npmjs.com/package/@dsh-teamwork/dsh-teamwork?activeTab=versions)选一个兼容的版本安装。

**新版本装不上。** 有些宿主会在版本发布后等待一段时间。请指定一个 npm 上已经列出的确切版本。

**面板说我不在任何团队里。** 向管理员要一个邀请链接，再等管理员审核通过（[成员与设置](/docs/members#加入团队)）。

**还是解决不了？** 在那台电脑上运行 `teamwork dsh status`，去掉其中的 token 和授权码后，附在 [issue](https://github.com/dsh-teamwork/dsh-teamwork/issues) 里。
