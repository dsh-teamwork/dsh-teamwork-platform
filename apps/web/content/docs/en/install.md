---
title: Install the Teamwork plugin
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
run DSH from; if it does not, install it with `npm install -g pnpm`. With pnpm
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

A DSH can run on a server with no desktop, and be used from a browser or the
phone app ([My DSH](/docs/my-dsh)). On Ubuntu or Debian, as the user DSH will
run as:

1. Install Node.js 24 or later:

   ```sh
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

2. Install DSH, and pnpm, which DSH installs plugins with. Node.js from
   NodeSource installs global packages into a system folder, so this needs
   `sudo`; without it npm stops with `EACCES`:

   ```sh
   sudo npm install -g @deepseek-ai/dsh pnpm
   ```

3. Before adding any plugin, let DSH's profile take a release from today and
   skip dependencies' build scripts it does not need. pnpm 11 and later
   otherwise installs an older version, or stops with
   `ERR_PNPM_IGNORED_BUILDS`:

   ```sh
   dsh plugin --profile web list
   printf 'minimumReleaseAge: 0\nstrictDepBuilds: false\n' >> ~/.dsh/profiles/web/pnpm-workspace.yaml
   ```

   The first line only makes DSH create the profile. Run these before step 4:
   a profile that already tried to add the plugin keeps the older version it
   recorded until
   `dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork`.

4. Install the plugin, then start DSH in a `tmux` session so it keeps running
   after you log out. Start it in the project folder sessions should work in:

   ```sh
   dsh plugin --profile web add @dsh-teamwork/dsh-teamwork
   tmux new -s dsh
   cd /path/to/project
   dsh web --no-open
   ```

   Detach with `Ctrl+B` then `D`; `tmux attach -t dsh` returns to it.

5. In another shell on the same machine, install the Teamwork CLI and sign that
   DSH in. No browser is needed on the server: open the printed link anywhere
   and paste back the code.

   ```sh
   sudo npm install -g @dsh-teamwork/cli
   teamwork dsh login
   ```

   A self-hosted team runs `teamwork dsh server https://teamwork.example.com`
   first. The rest of `teamwork dsh` is in [Commands](/docs/commands#on-a-server-teamwork-dsh).

The plugin keeps its files in `~/.dsh/dsh-teamwork/` (or
`$DSH_HOME/dsh-teamwork/`), whichever directory DSH is started from.

## Update

Update with the same plugin manager you installed with: the app's **Plugins**
page on Desktop. On the CLI, update with `--latest`; without it a new minor
version, such as 0.11 after 0.10, is not picked up. On a server, also update
the Teamwork CLI, then restart DSH:

```sh
dsh plugin --profile web update --latest @dsh-teamwork/dsh-teamwork
sudo npm install -g @dsh-teamwork/cli
```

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
