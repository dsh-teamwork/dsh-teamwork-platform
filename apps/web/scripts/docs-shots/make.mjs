#!/usr/bin/env node
/**
 * Draws every screenshot and GIF the /docs pages show, in each language, from
 * a real server and a real DSH: `node apps/web/scripts/docs-shots/make.mjs
 * [en] [zh-CN]`. See README.md beside this file for what it needs.
 *
 * Per language it starts a fresh server on a throwaway database, seeds the
 * demonstration team (seed.mjs, content/{locale}.json), starts `dsh web` in a
 * throwaway DSH_HOME with the plugin checkout linked, signs that DSH in and
 * pairs a browser with it through the real screens, then visits the console.
 * Stills land in apps/web/public/docs-media/{locale}/*.webp and recorded
 * flows as *.gif beside them; nothing else in the repository is touched.
 */

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Api, seed, startUpstream } from './seed.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const media = join(root, 'apps/web/public/docs-media');
const binary = join(root, 'server/dist/dsh-teamwork');
const plugin = resolve(process.env.DSH_TEAMWORK_PLUGIN ?? join(root, '../dsh-teamwork'));
const { chromium } = loadPlaywright();

const W = 1440;
const H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadPlaywright() {
  try {
    return createRequire(import.meta.url)('playwright');
  } catch {
    const global = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
    return createRequire(join(global, 'noop.js'))('playwright');
  }
}

function freePort() {
  return new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

async function waitFor(read, test, what, seconds = 60) {
  for (let i = 0; i < seconds * 4; i++) {
    const value = test(read());
    if (value) return value;
    await sleep(250);
  }
  throw new Error(`${what} did not start; see ${what === 'DSH' ? 'its log' : 'the server log'}`);
}

// A dot that follows the mouse and swells on a click, so a recorded flow shows where it went.
const CURSOR = `addEventListener('DOMContentLoaded', () => {
  const dot = document.createElement('div');
  dot.dataset.docsCursor = '';
  dot.style.cssText = 'position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(49,46,129,.55);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);pointer-events:none;transition:transform .12s;left:-40px;top:-40px';
  document.body.appendChild(dot);
  addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', () => { dot.style.transform = 'scale(1.8)'; }, true);
  addEventListener('mouseup', () => { dot.style.transform = 'scale(1)'; }, true);
});`;

/** A page that knows how old its recording is, and moves the mouse the way a person does. */
function track(page) {
  const born = Date.now();
  return Object.assign(page, {
    at: () => (Date.now() - born) / 1000,
    async glide(locator) {
      const box = await locator.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
      await page.waitForTimeout(250);
    },
    async press(locator) {
      await page.glide(locator);
      await locator.click();
      await page.waitForTimeout(600);
    },
  });
}

/** A still, without the recording's pointer, as a 1600-wide WebP. */
async function still(page, out, name, locator) {
  const png = join(tmpdir(), `docs-shot-${process.pid}-${name}.png`);
  await page.evaluate(() => document.querySelectorAll('[data-docs-cursor]').forEach((d) => (d.style.visibility = 'hidden')));
  // The stand-in provider's loopback address reads as the provider's own.
  await page.evaluate(() => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) if (/http:\/\/127\.0\.0\.1:\d+\/v1/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/http:\/\/127\.0\.0\.1:\d+\/v1/, 'https://api.deepseek.com');
  });
  await (locator ?? page).screenshot({ path: png });
  await page.evaluate(() => document.querySelectorAll('[data-docs-cursor]').forEach((d) => (d.style.visibility = '')));
  execFileSync('convert', [png, '-resize', '1600x>', '-quality', '85', join(out, `${name}.webp`)]);
  rmSync(png);
  console.log('  still', name);
}

/** A GIF from pieces of recorded pages: [video, from, to] in seconds, played in order. */
function gif(out, name, pieces) {
  const inputs = pieces.flatMap(([video, from, to]) => ['-ss', String(Math.max(0, from)), '-to', String(to), '-i', video]);
  const joined = pieces.map((_, i) => `[${i}:v]`).join('') + `concat=n=${pieces.length}:v=1:a=0[v]`;
  const filter = `${joined};[v]fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, join(out, `${name}.gif`)]);
  console.log('  gif', name);
}

async function signIn(context, base, person) {
  const me = new Api(base, person.handle);
  await me.post('/auth/password/sign-in', { email: person.email, password: person.password });
  await context.addCookies([...me.cookies].map(([name, value]) => ({ name, value, url: base })));
  return me;
}

/** Sign the DSH in and pair a browser with it, recording both, and capture what only a paired DSH shows. */
async function dshFlows({ out, state, c, L, dshUrl, work }) {
  const base = state.base;
  const video = join(work, 'video-dsh');
  const context = await chromium.launchPersistentContext(join(work, 'profile'), {
    viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: state.locale === 'en' ? 'en-US' : 'zh-CN',
    recordVideo: { dir: video, size: { width: W, height: H } },
  });
  await context.addInitScript(CURSOR);
  const me = await signIn(context, base, state.people.admin);

  const dsh = track(await context.newPage());
  await dsh.goto(dshUrl);
  await dsh.waitForTimeout(3000);
  // DSH's own first-run notices.
  for (let i = 0; i < 4 && (await dsh.locator('[role=presentation]').count()); i++) {
    const notice = dsh.getByRole('button', { name: L.continue });
    if (await notice.count()) await notice.click();
    else await dsh.keyboard.press('Escape');
    await dsh.waitForTimeout(1200);
  }
  await dsh.getByText('Teamwork', { exact: true }).first().click();
  await dsh.waitForTimeout(2000);
  await still(dsh, out, 'panel-sign-in');

  // Sign in: this server instead of the hosted one, then the browser's confirmation.
  await dsh.getByRole('button', { name: L.change }).click();
  await dsh.locator('input').last().fill(base);
  await dsh.keyboard.press('Enter');
  await dsh.waitForTimeout(1500);
  const signFrom = dsh.at();
  const opened = context.waitForEvent('page');
  await dsh.press(dsh.getByRole('button', { name: L.continueInBrowser }));
  const tab = track(await opened);
  const tabFrom = dsh.at() - signFrom;
  await tab.waitForLoadState('load');
  await tab.waitForTimeout(1000);
  const tabShown = tab.at();
  await tab.press(tab.getByRole('button', { name: L.authorize }));
  await tab.waitForTimeout(1200);
  const tabTo = tab.at();
  await tab.close();
  const backFrom = dsh.at();
  await dsh.waitForTimeout(5000);
  const backTo = dsh.at();
  console.log('  signed in');

  // Pair a console tab: the code on the computer, typed in the browser, the safety codes compared, accepted on the computer.
  const hosts = await me.call('GET', '/relay/hosts');
  const host = (hosts.hosts ?? hosts)[0];
  await me.call('PATCH', `/relay/hosts/${host.id}`, { name: c.computer });
  const pairFrom = dsh.at();
  await dsh.press(dsh.getByText(L.remoteAccess).first());
  await dsh.waitForTimeout(800);
  await dsh.press(dsh.getByRole('button', { name: L.pairDevice }));
  await dsh.waitForTimeout(2000);
  const code = /\n([A-Z0-9]{3} [A-Z0-9]{3})\n/.exec(await dsh.locator('[role=dialog]').last().innerText())[1];
  const pairTo = dsh.at();
  const web = track(await context.newPage());
  await web.goto(`${base}/teams/${state.teamId}/my-dsh/${host.id}`);
  await web.waitForTimeout(3000);
  const webFrom = web.at();
  await web.press(web.locator('main input').first());
  await web.keyboard.type(code.replace(' ', ''), { delay: 120 });
  await web.waitForTimeout(4000);
  await still(web, out, 'pair-safety-code');
  await web.press(web.getByRole('button', { name: L.theyMatch }));
  await web.waitForTimeout(1500);
  const webTo = web.at();
  await dsh.bringToFront();
  const acceptFrom = dsh.at();
  await dsh.waitForTimeout(800);
  await dsh.press(dsh.locator('[role=dialog]').last().getByRole('button', { name: L.pair, exact: true }).last());
  await dsh.waitForTimeout(2000);
  const acceptTo = dsh.at();
  await dsh.keyboard.press('Escape');
  console.log('  paired');

  // A new session on the computer, from the browser: the team assistant, a team model, a first message.
  await web.bringToFront();
  await web.reload();
  await web.waitForTimeout(5000);
  const step = async (label, fn) => {
    try {
      await fn();
    } catch (e) {
      console.log(`  ${label} failed: ${e.message.split('\n')[0]}`);
      await web.keyboard.press('Escape');
    }
  };
  await step('preset', async () => {
    await web.getByText(L.presetMenu).first().click();
    await web.waitForTimeout(800);
    await web.getByText(new RegExp(L.assistant)).last().click();
    await web.waitForTimeout(800);
  });
  await step('model', async () => {
    await web.getByText(L.defaultModel).first().click();
    await web.waitForTimeout(800);
    await web.getByText('deepseek-v4-pro', { exact: true }).last().click();
    await web.waitForTimeout(800);
  });
  await web.locator('main textarea, main [contenteditable=true]').first().click();
  await web.keyboard.type(L.sessionPrompt, { delay: 15 });
  await web.waitForTimeout(800);
  await still(web, out, 'my-dsh-new-session');

  await dsh.bringToFront();
  await dsh.getByText(L.presetsTab, { exact: true }).first().click();
  await dsh.waitForTimeout(2500);
  await still(dsh, out, 'panel-presets');

  const [dshVideo, tabVideo, webVideo] = [dsh, tab, web].map((p) => p.video());
  await context.close();
  const dv = await dshVideo.path();
  gif(out, 'plugin-sign-in', [
    [dv, signFrom - 0.5, signFrom + tabFrom + 0.3],
    [await tabVideo.path(), tabShown - 0.3, tabTo],
    [dv, backFrom, backTo],
  ]);
  gif(out, 'pair-device', [
    [dv, pairFrom - 0.3, pairTo],
    [await webVideo.path(), webFrom, webTo],
    [dv, acceptFrom, acceptTo],
  ]);
}

/** The console's own pages, each as one person sees it. */
async function consoleShots({ out, state, L }) {
  const T = `/teams/${state.teamId}`;
  const doc = state.docs[L.checklistDoc];
  const shots = [
    { name: 'home', path: `${T}/home` },
    { name: 'plugin-authorize', who: 'bo', size: [1200, 760], crop: 'main', path: `/plugin?challenge=${createHash('sha256').update('docs').digest('base64url')}&redirect_uri=${encodeURIComponent('http://127.0.0.1:43117/callback')}` },
    { name: 'knowledge-home', path: `${T}/knowledge/spaces/${state.spaces[0]}` },
    { name: 'knowledge-editor', path: `${T}/knowledge/${doc}` },
    { name: 'loop-detail', path: `${T}/loops/${state.loops.review}` },
    { name: 'artifact', path: `${T}/artifacts/${state.artifact}` },
    {
      name: 'models', path: `${T}/models`,
      act: async (page) => {
        await page.getByRole('button', { name: L.byok }).click();
        await page.waitForTimeout(1000);
      },
    },
    { name: 'budgets', path: `${T}/budgets` },
    { name: 'presets', path: `${T}/presets` },
    { name: 'join-requests', path: `${T}/members` },
  ];
  const browser = await chromium.launch();
  for (const shot of shots) {
    const [w, h] = shot.size ?? [W, H];
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: state.locale === 'en' ? 'en-US' : 'zh-CN', colorScheme: 'light' });
    await signIn(context, state.base, state.people[shot.who ?? 'admin']);
    const page = await context.newPage();
    await page.goto(state.base + shot.path, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    await shot.act?.(page);
    await still(page, out, shot.name, shot.crop && page.locator(shot.crop).first());
    await context.close();
  }

  // Recorded flows. Approving the applicant comes last among them: it changes the team.
  const flows = {
    'knowledge-insert-block': async (page) => {
      await page.goto(state.base + `${T}/knowledge/${doc}`);
      await page.waitForTimeout(2500);
      const from = page.at();
      await page.press(page.getByText(L.checklistLast));
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      await page.keyboard.type('/', { delay: 200 });
      await page.waitForTimeout(1200);
      await page.press(page.getByText(L.callout, { exact: true }).last());
      await page.keyboard.type(L.calloutText, { delay: 45 });
      await page.waitForTimeout(1800);
      return from;
    },
    'loop-new': async (page) => {
      await page.goto(state.base + `${T}/loops`);
      await page.waitForTimeout(2500);
      const from = page.at();
      await page.press(page.getByText(L.newLoop, { exact: true }).first());
      await page.press(page.locator('main textarea').first());
      await page.keyboard.type(L.loopRequest, { delay: 45 });
      await page.waitForTimeout(600);
      await page.press(page.getByText(L.loopWho).first());
      await page.press(page.getByText(L.loopRecipient).last());
      await page.press(page.getByRole('button', { name: L.loopDetails }));
      await page.waitForTimeout(1500);
      await page.press(page.getByRole('button', { name: L.loopPreview }));
      await page.waitForTimeout(3000);
      return from;
    },
    'join-approve': async (page) => {
      await page.goto(state.base + `${T}/members`);
      await page.waitForTimeout(2500);
      const from = page.at();
      await page.glide(page.getByText(state.people.applicant.name).first());
      await page.waitForTimeout(800);
      await page.press(page.getByRole('button', { name: L.approve }));
      await page.waitForTimeout(800);
      await page.press(page.getByRole('dialog').getByRole('button', { name: L.approve }));
      await page.waitForTimeout(2500);
      return from;
    },
  };
  for (const [name, flow] of Object.entries(flows)) {
    const dir = mkdtempSync(join(tmpdir(), 'docs-video-'));
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: state.locale === 'en' ? 'en-US' : 'zh-CN', colorScheme: 'light', recordVideo: { dir, size: { width: 1280, height: 800 } } });
    await signIn(context, state.base, state.people.admin);
    await context.addInitScript(CURSOR);
    const page = track(await context.newPage());
    const from = await flow(page);
    const to = page.at();
    const video = page.video();
    await context.close();
    gif(out, name, [[await video.path(), from - 0.3, to]]);
    rmSync(dir, { recursive: true, force: true });
  }
  await browser.close();
}

async function make(locale, upstream) {
  const c = JSON.parse(readFileSync(join(here, 'content', `${locale}.json`), 'utf8'));
  const L = c.labels;
  const out = join(media, locale);
  mkdirSync(out, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), `docs-shots-${locale}-`));
  const children = [];
  try {
    // The server, on a database of its own.
    const port = await freePort();
    const base = `http://localhost:${port}`;
    const serverLog = join(work, 'server.log');
    children.push(spawn(binary, ['--data', join(work, 'data')], {
      env: { ...process.env, PORT: String(port), APP_URL: base, ALLOW_PRIVATE_PROVIDERS: 'true', DATABASE_URL: '', SMTP_URL: '' },
      stdio: ['ignore', openSync(serverLog, 'w'), openSync(serverLog, 'a')],
    }));
    await waitFor(() => readFileSync(serverLog, 'utf8'), (s) => s.includes('serving'), 'server');
    const state = await seed(base, locale, c, upstream);
    console.log(`${locale}: seeded ${base}`);

    // DSH, in a home of its own, with the plugin checkout linked, started in a demonstration project.
    const home = join(work, 'dsh-home');
    const project = join(work, c.project);
    mkdirSync(home);
    mkdirSync(project);
    writeFileSync(join(project, 'README.md'), `# ${c.project}\n`);
    spawnSync('git', ['init', '-q'], { cwd: project });
    const env = { ...process.env, DSH_HOME: home, npm_config_ignore_workspace_root_check: 'true', LANG: locale === 'en' ? 'en_US.UTF-8' : 'zh_CN.UTF-8' };
    const dsh = (args, options) => (process.env.DSH_CLI ? spawn(process.execPath, [process.env.DSH_CLI, ...args], options) : spawn('dsh', args, options));
    const added = await new Promise((ok) => dsh(['plugin', '--profile', 'web', 'add', `link:${plugin}`], { cwd: home, env, stdio: 'inherit' }).on('exit', ok));
    if (added !== 0) throw new Error('dsh could not link the plugin');
    const dshLog = join(work, 'dsh.log');
    children.push(dsh(['web', '--no-open'], { cwd: project, env, stdio: ['ignore', openSync(dshLog, 'w'), openSync(dshLog, 'a')] }));
    const dshUrl = await waitFor(() => readFileSync(dshLog, 'utf8'), (s) => /http:\/\/127\.0\.0\.1:\d+\/\?token=\S+/.exec(s)?.[0], 'DSH', 120);
    console.log(`${locale}: DSH at ${dshUrl.replace(/token=\S+/, 'token=…')}`);

    await dshFlows({ out, state, c, L, dshUrl, work });
    await consoleShots({ out, state, L });
  } finally {
    for (const child of children) child.kill('SIGTERM');
    if (process.env.KEEP_WORK) console.log(`${locale}: kept ${work}`);
    else rmSync(work, { recursive: true, force: true });
  }
}

for (const tool of ['ffmpeg', 'convert']) {
  if (spawnSync(tool, ['-version']).error) throw new Error(`${tool} is not installed (ffmpeg, ImageMagick)`);
}
if (!existsSync(binary)) throw new Error(`${binary} is missing: run pnpm build first`);
if (!existsSync(join(plugin, 'lib', 'index.js'))) throw new Error(`no built plugin at ${plugin}: set DSH_TEAMWORK_PLUGIN, and run pnpm build there`);
const upstreamPort = await freePort();
const upstream = await startUpstream(upstreamPort);
try {
  const locales = process.argv.slice(2);
  for (const locale of locales.length ? locales : ['en', 'zh-CN']) await make(locale, `http://127.0.0.1:${upstreamPort}`);
} finally {
  upstream.close();
}
