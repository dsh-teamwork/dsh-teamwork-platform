---
title: Install the Teamwork plugin
searchTitle: Install the Teamwork plugin for DeepSeek Harness
description: Install or update the Teamwork plugin in DeepSeek Harness, sign in through your browser and troubleshoot installation problems.
---

The plugin is the npm package `@dsh-teamwork/dsh-teamwork`. Install it into the
DSH you actually run, then sign in from its **Teamwork** panel. It takes about a
minute.

## Install the plugin

### DSH Desktop

1. Open **Plugins → Add plugin** in the app.
2. Enter the package name, install it and enable it:

   ```text
   @dsh-teamwork/dsh-teamwork
   ```

3. Follow any restart prompt.

Desktop manages its own profile, so install and update the plugin from the
app. A CLI install does not reach Desktop.

### DSH CLI and web

DSH installs plugins with pnpm, so `pnpm --version` must work in the shell you
run DSH from; if it does not, install it with `npm install -g pnpm@latest`. With pnpm
11 or later, first add the two profile settings in step 3 of
[A Linux server](#a-linux-server).

Install into the profile you run (`web` below; use your own profile name if it
differs):

```sh
dsh plugin --profile web add @dsh-teamwork/dsh-teamwork
dsh web
```

For a web process that is already running, follow the host's reload or restart
instructions.

## Sign in

![The Teamwork panel in DSH before signing in](/docs-media/en/panel-sign-in.webp)

1. Open **Teamwork** in the DSH sidebar.
2. If your team runs its own server, choose **Change** beside **Server** first
   and enter its address. The default is `https://www.dshteamwork.com`.
3. Choose **Continue in your browser**. The browser opens this website; sign
   in, or create an account, if you have not yet.
4. Check that the page names the account you expect, then choose **Authorize**.

   ![The authorization page](/docs-media/en/plugin-authorize.webp)

5. The browser hands the code back to DSH, which finishes signing in by itself
   and syncs the team's resources.

![Signing in: the panel, the browser's confirmation, and DSH signed in](/docs-media/en/plugin-sign-in.gif)

The page hands the code to DSH without showing it. If the browser runs on
another computer than DSH, which it cannot hand the code to, choose **Browser
on another computer? Sign in with a code instead** in the panel: the page then
shows a code to paste into the panel. The code works for two minutes. On a computer with no browser, `teamwork dsh login`
starts the same sign-in from a shell ([Commands](/docs/commands#on-a-server-teamwork-dsh)).

After that the plugin syncs every 60 seconds and stays signed in when DSH
restarts. A sign-in lapses after 30 days unused; signing out in the panel (or
`teamwork dsh logout`) ends it on the server too. To sign out a computer you no longer have, open **Account
settings → Devices** in the console and select the **DSH plugin** tab.

Changing the server signs you out and clears the previous server's team
resources. HTTPS is required except on loopback.

## A Linux server

DSH can run on a server with no desktop. Use a regular user's shell on Ubuntu
or Debian; only system installation commands use `sudo`. Run DSH, its plugin
manager and `teamwork dsh` as the same user. If you set `DSH_HOME`, use the same
value in every shell.

1. Install the latest Node.js 24 patch release. This needs working `sudo` access:

   ```sh
   sudo apt-get update
   sudo apt-get install -y ca-certificates curl
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
   sudo apt-get install -y nodejs
   node --version
   npm view @deepseek-ai/dsh@latest engines
   ```

   Node must satisfy the last command's requirements, not just have a major
   version of at least 24. DSH `0.3.0-rc.5` requires `^24.22.3 || >=26.13.1`;
   installation and startup in this guide were checked on Node `24.24.0`.
   Skip installation if your Node already qualifies. Without `sudo`, ask an
   administrator to install it or use an existing user-local Node installation.

2. Install DSH, pnpm and the Teamwork CLI. Write `@latest` explicitly: npm can
   otherwise resolve a prerelease-only DSH as `*` and fail with `ETARGET`:

   ```sh
   sudo npm install -g @deepseek-ai/dsh@latest pnpm@latest @dsh-teamwork/cli@latest
   dsh --version
   pnpm --version
   teamwork --version
   ```

   `sudo` above is for NodeSource's system installation. Omit it with a
   user-local Node whose global npm directory is writable. If only npm's global
   directory is unwritable, you can also install into your own directory:

   ```sh
   npm install -g --prefix "$HOME/.local" @deepseek-ai/dsh@latest pnpm@latest @dsh-teamwork/cli@latest
   export PATH="$HOME/.local/bin:$PATH"
   ```

   Add that `export` to your shell startup file. Check that all three version
   commands above work in each shell you use next.

3. Before the first plugin installation, create the `web` profile, allow
   releases from today and skip dependency build scripts the plugin does not
   need. pnpm 11 and later can otherwise install an older version or stop with
   `ERR_PNPM_IGNORED_BUILDS`:

   ```sh
   dsh plugin --profile web list
   printf 'minimumReleaseAge: 0\nstrictDepBuilds: false\n' >> "${DSH_HOME:-$HOME/.dsh}/profiles/web/pnpm-workspace.yaml"
   dsh plugin --profile web add @dsh-teamwork/dsh-teamwork
   dsh plugin --profile web list
   ```

   The first command creates the profile directory. Add the two settings only
   once; edit existing values rather than append duplicate keys. If an older
   plugin is already installed, run
   `dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork`
   after setting them. The final list should show the plugin and its version.
   This was checked with pnpm `12.31.0` and plugin `0.40.4`: installation still
   reported peer dependency issues and pending build approval for `protobufjs`,
   but startup and the status command below worked. If the plugin does not load,
   keep the install output for diagnosis; a successful install exit alone is
   not a loading check.

4. Start DSH in the project folder sessions should work in, replacing
   `/path/to/project` with your actual directory:

   ```sh
   cd /path/to/project
   dsh web --no-open
   ```

   This is a foreground process: keep the terminal running. `Ctrl+C` stops it;
   closing the terminal may also stop it. Startup prints an address such as
   `http://127.0.0.1:3080/?token=…`. Keep the complete address for browser access
   below. Use the port actually printed by DSH.

5. Open another shell on the same server to sign the running DSH in. A
   self-hosted team selects its server first; skip this command for the hosted
   service:

   ```sh
   teamwork dsh server https://teamwork.example.com
   ```

   Then begin authorization:

   ```sh
   teamwork dsh login
   ```

   Open the printed link in a browser on your computer or phone, sign in or
   register, check the account and authorize. Back in the server shell, replace
   `CODE_FROM_PAGE` below with the code shown on the page, valid for two minutes:

   ```sh
   teamwork dsh authorize CODE_FROM_PAGE
   teamwork dsh status
   ```

   `login` exits after printing the link; it does not wait for a pasted code.
   Run `authorize` separately. If the code expires, run `login` again. Status
   should show `Signed in: yes` and your teams. If you have no team, join one,
   then run `teamwork dsh sync`. If the command cannot reach the plugin, check
   that DSH is still running and the user and `DSH_HOME` match. These commands
   sign the DSH plugin in; `teamwork login` is a separate sign-in for other
   coding agents. See [Commands](/docs/commands#on-a-server-teamwork-dsh) for the rest.

The plugin keeps its files in `~/.dsh/dsh-teamwork/` (or
`$DSH_HOME/dsh-teamwork/`), regardless of the directory DSH starts in.

### Access from a remote browser

By default, Web listens only on the server's `127.0.0.1:3080`. A browser on
another computer cannot reach it through the server's public IP and port.
Forward it over SSH: in a terminal on your own computer, replace `user@server`
with the server's SSH user and address:

```sh
ssh -N -L 3080:127.0.0.1:3080 user@server
```

Keep both SSH and DSH on the server running, then open the **complete address**
DSH printed in your computer's browser, including `?token=…`. If DSH uses
another port, replace both occurrences of 3080 in the SSH command with that
port. If local port 3080 is
busy, use `-L 13080:127.0.0.1:3080` and change the browser URL's port to 13080.
Do not share the token-bearing URL.

The phone app and team console use a separate remote entry: after signing the
plugin in above, follow [My DSH](/docs/my-dsh) to pair and configure remote
access. You do not need to expose the DSH port to the public internet.

## Update

Update with the same plugin manager you installed with: the app's **Plugins**
page on Desktop. On the CLI, update with `--latest`; without it a new minor
version, such as 0.11 after 0.10, is not picked up. On a server, also update
DSH and the Teamwork CLI, then restart DSH:

```sh
dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork
sudo npm install -g @deepseek-ai/dsh@latest pnpm@latest @dsh-teamwork/cli@latest
```

Use the same npm installation directory as before: omit `sudo` for a writable user-local Node installation, or use `npm install -g --prefix "$HOME/.local"` with the same packages for the explicit user-local prefix above. Check the current DSH Node requirement with `npm view @deepseek-ai/dsh@latest engines` before upgrading.

## Common questions

**I installed it, but Desktop does not show it.** A CLI install changes the CLI
profile, not Desktop's. Install it from the app.

**DSH rejects the version.** Check the DSH and plugin versions, and install a
compatible version from the
[npm versions page](https://www.npmjs.com/package/@dsh-teamwork/dsh-teamwork?activeTab=versions).

**A new release is not picked up.** Some hosts wait a minimum time after a
release. Choose an exact version npm already lists.

**The panel says I am in no team.** Ask your admin for an invitation, then
wait for them to approve it ([Members](/docs/members#join-a-team)).

**Still stuck?** Run `teamwork dsh status` on that computer and include its output, with
tokens and codes removed, in an
[issue](https://github.com/dsh-teamwork/dsh-teamwork/issues).
