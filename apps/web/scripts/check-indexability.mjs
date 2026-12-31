// Check public crawl signals, not engine index membership. Never submit URLs or send credentials.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const origin = new URL(process.argv[2]).origin;
async function read(path) {
  const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, `${path}: HTTP ${response.status}`);
  assert.doesNotMatch(response.headers.get('x-robots-tag') ?? '', /\b(noindex|none)\b/i, path);
  return response.text();
}

const sitemap = `${origin}/sitemap.xml`;
assert.ok((await read('/robots.txt')).split(/\r?\n/).includes(`Sitemap: ${sitemap}`), 'Missing sitemap declaration');
const xml = new JSDOM(await read('/sitemap.xml'), { contentType: 'application/xml' });
const urls = [...xml.window.document.querySelectorAll('urlset > url > loc')].map(el => el.textContent.trim());
const listed = new Set(urls);
assert.equal(listed.size, urls.length, 'Duplicate sitemap URL');
for (const path of ['/', '/en/', '/docs', '/en/docs']) assert.ok(listed.has(origin + path), `Missing ${path}`);

let failed = 0;
for (const url of urls) {
  try {
    const { pathname } = new URL(url);
    assert.equal(url, origin + pathname, 'Expected a local URL without query or fragment');
    const dom = new JSDOM(await read(pathname));
    const doc = dom.window.document;
    assert.ok(doc.title.trim(), 'Missing title');
    assert.deepEqual([...doc.querySelectorAll('link[rel="canonical"]')].map(el => el.href), [url], 'Wrong canonical');
    for (const meta of doc.querySelectorAll('meta[name]')) {
      if (/^(robots|googlebot|baiduspider)$/i.test(meta.name)) assert.doesNotMatch(meta.content, /\b(noindex|none)\b/i);
    }
    const en = pathname.startsWith('/en/');
    const base = en ? pathname.slice(3) : pathname;
    const alternates = [...doc.querySelectorAll('link[rel="alternate"][hreflang]')];
    if (en || base === '/' || base.startsWith('/docs') || listed.has(`${origin}/en${base}`)) {
      assert.equal(doc.documentElement.lang, en ? 'en' : 'zh-CN', 'Wrong page language');
      assert.equal(alternates.length, 3, 'Expected three language links');
      for (const lang of ['zh-CN', 'en', 'x-default']) {
        const target = origin + (lang === 'en' ? '/en' : '') + base;
        assert.ok(listed.has(target), `Missing ${target}`);
        assert.equal(alternates.find(el => el.hreflang === lang)?.href, target, `Wrong ${lang} alternate`);
      }
    } else assert.equal(alternates.length, 0, 'Unexpected language links');
    dom.window.close();
  } catch (error) {
    failed++;
    console.error(url, error.message);
  }
}
console.log(`${origin}: ${urls.length} sitemap URLs, ${failed} failed`);
if (failed) process.exitCode = 1;
