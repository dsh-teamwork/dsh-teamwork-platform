// Renders the public pages to static HTML in dist/public/, after `vite build`
// and before the server embeds the result (server/scripts/embed.mjs): every
// page src/public/render.tsx returns (home in each locale and sign-in state,
// the documentation, privacy and terms when LEGAL_DIR is set), and the share
// cards. The Go server embeds them and picks one per request
// (server/internal/web).
//
// Run directly, it renders this app. An edition's web app that composes this
// one (premium/apps/web) calls `prerender` with its own directory, whose
// render.tsx adds or replaces pages, and the source directory `@` names.
//
// LEGAL_DIR names a directory holding privacy.md and terms.md, absolute or
// relative to the repository root. Who is the data controller differs per
// deployment, so no text ships in this app; with LEGAL_DIR unset there are no
// legal pages and nothing links to them. A named file that is missing fails
// the build.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import react from '@vitejs/plugin-react';
import satori from 'satori';
import sharp from 'sharp';
import { build } from 'vite';

import { legalSources } from './vite-pages.mjs';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Renders app's public pages into app/dist/public; src is what `@` names in its sources. */
export async function prerender({ app = web, src = join(web, 'src') } = {}) {
  const dist = join(app, 'dist');
  const out = join(dist, 'public');

  // What the console's build wrote: its stylesheet, and the public pages' script.
  const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));
  const cssOf = (key, seen = new Set()) => {
    if (seen.has(key)) return [];
    seen.add(key);
    const chunk = manifest[key];
    return [...(chunk.css ?? []), ...(chunk.imports ?? []).flatMap((k) => cssOf(k, seen))];
  };
  const assets = {
    css: [...new Set(cssOf('index.html'))].map((file) => `/${file}`),
    script: `/${manifest['src/public/client.ts'].file}`,
  };
  if (assets.css.length === 0) throw new Error('the console build wrote no stylesheet');
  // Nothing serves the manifest; it is the build's note to this script.
  rmSync(join(dist, '.vite'), { recursive: true, force: true });

  // The pages' renderer, built for Node into a scratch directory.
  const ssr = join(app, 'node_modules', '.prerender');
  await build({
    configFile: false,
    root: app,
    logLevel: 'warn',
    plugins: [react()],
    resolve: { alias: { '@': src } },
    build: { ssr: join(app, 'src', 'public', 'render.tsx'), outDir: ssr, emptyOutDir: true },
  });
  const { renderPages } = await import(pathToFileURL(join(ssr, 'render.js')).href);

  const legal = legalSources();

  mkdirSync(out, { recursive: true });
  for (const [name, html] of Object.entries(renderPages(assets, legal))) writeFileSync(join(out, name), html);
  rmSync(ssr, { recursive: true, force: true });

  await shareCards(out);

  const pages = readdirSync(out).filter((name) => name.endsWith('.html'));
  console.log(`public pages prerendered into ${out}${pages.some((name) => name === 'privacy.html') ? '' : ' (no legal pages)'}`);
}

// Both editions share the brand and the localized workspace screenshots. The
// Noto Sans SC 700 subset is Google Fonts' text=home.title export (OFL beside
// the font); refresh it when the Chinese headline gains characters.
async function shareCards(out) {
  const logo = `data:image/svg+xml;base64,${readFileSync(join(web, 'public', 'logo.svg')).toString('base64')}`;
  const font = (name, file) => ({ name, data: readFileSync(join(web, 'assets', 'fonts', file)), weight: 700 });
  const fonts = [font('Onest', 'onest-latin-700-normal.woff'), font('Noto Sans SC', 'noto-sans-sc-title-700.ttf')];
  const div = (style, ...children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children: children.length === 1 ? children[0] : children } });
  for (const locale of ['en', 'zh-CN']) {
    const chinese = locale === 'zh-CN';
    const { common, home } = JSON.parse(readFileSync(join(web, 'src', 'messages', `${locale}.json`), 'utf8'));
    const shot = await sharp(join(web, 'public', 'docs-media', locale, 'home.webp')).resize(1040, 366, { position: 'top' }).png().toBuffer();
    const card = div(
      { width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center', paddingTop: 54, fontWeight: 700,
        backgroundImage: 'linear-gradient(165deg, #ffffff 10%, #eef0fd 56%, #a9b0e1 100%)' },
      div({ alignItems: 'center', gap: 16, fontSize: 42, letterSpacing: -1, color: '#23265c' },
        { type: 'img', props: { src: logo, width: 62, height: 62 } }, common.appName),
      div({ marginTop: chinese ? 12 : 28, paddingLeft: chinese ? 44 : 0, fontSize: chinese ? 76 : 62, letterSpacing: chinese ? 0 : -2, color: '#101124' }, home.title),
      div({ position: 'absolute', top: 264, borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden', boxShadow: '0 14px 58px #242a6a35' },
        { type: 'img', props: { src: `data:image/png;base64,${shot.toString('base64')}`, width: 1040, height: 366 } }),
    );
    const svg = await satori(card, { width: 1200, height: 630, fonts });
    await sharp(Buffer.from(svg)).png().toFile(join(out, chinese ? 'opengraph-image.zh-CN.png' : 'opengraph-image.png'));
  }
}

if (import.meta.main) await prerender();
