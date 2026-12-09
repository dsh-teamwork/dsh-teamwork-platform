# docs-shots

Draws the screenshots and GIFs the published `/docs` pages show, in English
and Chinese, from a real server and a real DSH, into
`apps/web/public/docs-media/{locale}/`. Run it again when a screen the docs
show has changed, and commit what it writes.

```sh
node apps/web/scripts/docs-shots/make.mjs            # both languages
node apps/web/scripts/docs-shots/make.mjs zh-CN      # one
```

It needs, on this machine:

- the server built: `pnpm build` writes `server/dist/dsh-teamwork`;
- the plugin checkout built, at `../dsh-teamwork` or `DSH_TEAMWORK_PLUGIN`
  (`pnpm build` there);
- DSH on `PATH` (`npm i -g @deepseek-ai/dsh`), or `DSH_CLI` naming its
  `lib/bin.js`, with pnpm, as DSH installs plugins with it;
- Playwright with its Chromium, from this workspace or the global install;
- `ffmpeg` and ImageMagick's `convert`.

Each language gets a fresh server on a free port and a throwaway database, the
demonstration team from `content/{locale}.json` (seeded through the API alone,
by `seed.mjs`, with a stand-in model provider on loopback), and `dsh web` in a
throwaway `DSH_HOME` with the plugin checkout linked. It then signs that DSH in
and pairs a browser with it through the real screens, and visits the console.
Nothing outside `public/docs-media/` is written; `KEEP_WORK=1` keeps the
temporary directory, with the server's and DSH's logs, for a run that failed.

`content/{locale}.json` holds everything a screen shows or a step clicks in
that language: the team, its people and documents, and under `labels` the
words of the buttons the script presses. A button renamed in the console or
the plugin is renamed there.
