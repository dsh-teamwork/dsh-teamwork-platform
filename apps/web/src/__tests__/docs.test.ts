import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';
import { describe, expect, it, vi } from 'vitest';

import { DOC_PAGES, SLUGS, anchor, loadDoc, parseDoc } from '@/public/docs';

describe('the published documentation', () => {
  it('uses the localized collaboration name in Chinese help, screenshots and interface text', () => {
    const check = (value: unknown, path: string) => {
      if (typeof value === 'string') {
        expect(value, `${path}: use the Chinese name from the collaboration list`).not.toMatch(/\bLoops?\b/);
      } else if (value && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) check(child, `${path}.${key}`);
      }
    };
    for (const file of ['../messages/zh-CN.json', '../../scripts/docs-shots/content/zh-CN.json', '../../../../packages/knowledge-ui/messages/zh-CN.json']) {
      check(JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')), file);
    }
    for (const slug of SLUGS) check(loadDoc('zh-CN', slug).body.replace(/`[^`]*`/g, ''), slug);
  });

  it('has every page in every language, each with a title and a description', () => {
    for (const { locale, slug } of DOC_PAGES) {
      const doc = loadDoc(locale, slug);
      expect(doc.title, `${locale}/${slug}`).not.toBe('');
      expect(doc.description, `${locale}/${slug}`).not.toBe('');
      expect(doc.body.trim(), `${locale}/${slug}`).not.toBe('');
    }
  });

  it('links only to pages and headings that exist', () => {
    const paths = new Set(SLUGS.map((s) => (s === 'index' ? '/docs' : `/docs/${s}`)));
    for (const { locale, slug } of DOC_PAGES) {
      for (const [, href, hash] of loadDoc(locale, slug).body.matchAll(/\]\((\/docs(?:\/[^)#\s]*)?)(?:#([^)\s]+))?\)/g)) {
        expect(paths.has(href), `${locale}/${slug} links to ${href}`).toBe(true);
        if (!hash) continue;
        const target = loadDoc(locale, href === '/docs' ? 'index' : (href.slice('/docs/'.length) as (typeof SLUGS)[number]));
        const ids = [...target.body.matchAll(/^#{2,3} (.+)$/gm)].map((m) => anchor(m[1].replace(/[`*_]/g, '')));
        expect(ids, `${locale}/${slug} links to ${href}#${hash}`).toContain(hash);
      }
    }
  });

  // Each language shows its own screens: drawn by scripts/docs-shots/make.mjs into public/docs-media/{locale}/.
  it('shows only pictures that exist, in the page\'s own language', () => {
    for (const { locale, slug } of DOC_PAGES) {
      for (const [, alt, src] of loadDoc(locale, slug).body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)) {
        expect(alt, `${locale}/${slug}: ${src} has no description`).not.toBe('');
        expect(src.startsWith(`/docs-media/${locale}/`), `${locale}/${slug} shows ${src}`).toBe(true);
        expect(existsSync(fileURLToPath(new URL(`../../public${src}`, import.meta.url))), `${locale}/${slug} shows ${src}`).toBe(true);
      }
    }
  });

  it('reads front matter and keeps the body after it', () => {
    expect(parseDoc('---\ntitle: A: B\ndescription: C\n---\n\nBody')).toEqual({ title: 'A: B', description: 'C', body: '\nBody' });
  });

  it('anchors headings in any script', () => {
    expect(anchor('Sign in')).toBe('sign-in');
    expect(anchor('Café Größe')).toBe('café-größe');
  });

  // The Go server routes; Vite only renders the page it names (scripts/vite-pages.mjs).
  it('renders public pages by name in development, as the build writes them', async () => {
    const server = await createServer({
      configFile: fileURLToPath(new URL('../../vite.config.ts', import.meta.url)),
      logLevel: 'error',
      server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
    });
    try {
      await server.listen();
      const address = server.httpServer?.address();
      if (!address || typeof address === 'string') throw new Error('Vite did not expose a TCP address');
      const origin = `http://127.0.0.1:${address.port}`;
      const names = (await (await fetch(`${origin}/__pages`)).json()) as string[];
      expect(names).toEqual(expect.arrayContaining(['home.en.html', 'home.zh-CN.signed-in.html', 'docs.index.en.html', 'docs.install.zh-CN.html']));
      const home = await fetch(`${origin}/__pages/home.en.html`);
      expect(home.status).toBe(200);
      const html = await home.text();
      const header = html.match(/<header\b[^>]*>.*?<\/header>/s)?.[0];
      expect(header).toContain('https://apps.apple.com/app/id6836742245');
      expect(header).toContain('https://play.google.com/store/apps/details?id=com.dshteamwork.app');
      expect(html).not.toContain('href="/mobile"');
      const pricing = html.match(/<table[^>]*aria-labelledby="pricing-title".*?<\/table>/s)?.[0];
      for (const section of [header, pricing]) {
        expect(section, 'Link Cloud DSH to its cloud guide, not local computer pairing').toContain('href="/en/docs/cloud-dsh"');
        expect(section, 'Keep local DSH access separate from Cloud DSH').toContain('href="/en/docs/my-dsh"');
      }
      const guides = (markup = '') => [...markup.matchAll(/href="\/en\/docs\/([^"#]+)"/g)].map((match) => match[1]);
      expect(guides(pricing?.split('</tbody>')[0])).toEqual([...new Set(guides(header))]);
      expect(pricing?.match(/<th colSpan="3"/gi)).toHaveLength(3);
      expect(html).toContain('/src/public/client.ts');
      expect(html).toContain('%APP_URL%');
      expect(html).not.toContain('/src/main.tsx');
      expect((await fetch(`${origin}/__pages/pricing.en.html`)).status).toBe(404);
      // A browser refresh must render again even without a watcher event.
      let revision = 0;
      vi.spyOn(server, 'ssrLoadModule').mockResolvedValue({ renderPages: () => ({ 'home.en.html': `revision ${++revision}` }) });
      const refresh = async () => (await fetch(`${origin}/__pages/home.en.html`)).text();
      expect(await refresh()).toBe('revision 1');
      expect(await refresh()).toBe('revision 2');
    } finally {
      await server.close();
    }
  }, 20_000);
});
