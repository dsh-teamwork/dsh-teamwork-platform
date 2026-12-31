// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { publicPage, renderPages } from './render';
import { personalizeDownload } from './download';
import { SITE_ORIGIN } from './site';

it('ships localized previews and distinct search metadata in the initial HTML', () => {
  const pages = renderPages({ css: [], script: '/public.js' }, { privacy: 'Privacy', terms: 'Terms' });
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const [name, html] of Object.entries(pages)) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = (key: string) => doc.querySelector(`meta[name="${key}"],meta[property="${key}"]`)?.getAttribute('content');
    const image = name.includes('.zh-CN.') ? 'opengraph-image.zh-CN.png' : 'opengraph-image.png';
    expect(meta('og:image')).toBe(`${SITE_ORIGIN}/${image}`);
    const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
    expect(meta('og:url')).toBe(canonical);
    const alternates = [...doc.querySelectorAll('link[rel="alternate"]')];
    if (name === 'privacy.html' || name === 'terms.html') {
      expect(canonical).toBe(`${SITE_ORIGIN}/${name.split('.')[0]}`);
      expect(alternates).toHaveLength(0);
    } else {
      const slug = name.split('.')[1];
      const path = name.startsWith('home.') ? '/' : slug === 'index' ? '/docs' : `/docs/${slug}`;
      const english = name.includes('.en.');
      const prefix = english ? '/en' : '';
      expect(doc.documentElement.lang).toBe(english ? 'en' : 'zh-CN');
      expect(canonical).toBe(SITE_ORIGIN + prefix + path);
      expect(Object.fromEntries(alternates.map(a => [a.getAttribute('hreflang'), a.getAttribute('href')]))).toEqual({
        'zh-CN': SITE_ORIGIN + path, en: `${SITE_ORIGIN}/en${path}`, 'x-default': SITE_ORIGIN + path,
      });
      expect(doc.querySelector(`a[data-locale="en"][href="/en${path}"]`), name).toBeTruthy();
      expect(doc.querySelector(`a[data-locale="zh-CN"][href="${path}"]`), name).toBeTruthy();
      expect(doc.querySelector('a[href="/privacy"]'), name).toBeTruthy();
      expect(doc.querySelector(english ? 'a[href^="/docs"]:not([data-locale])' : 'a[href^="/en/"]:not([data-locale])'), name).toBeNull();
      if (name.startsWith('docs.my-dsh.')) expect(doc.title).toContain('DeepSeek Harness');
    }
    for (const key of ['title', 'description', 'image', 'image:alt']) {
      expect(meta(`og:${key}`)).toBeTruthy();
      expect(meta(`twitter:${key}`)).toBe(meta(`og:${key}`));
    }
    if (name.startsWith('home.')) {
      expect(doc.title).toContain('DeepSeek Harness');
      expect(meta('og:title')).toContain(doc.querySelector('h1')!.textContent);
      const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!);
      expect(data['@graph']).toContainEqual(expect.objectContaining({ '@type': 'SoftwareApplication', description: meta('description') }));
    } else {
      expect(meta('og:title')).toBe(doc.title);
      expect(meta('og:description')).toBe(meta('description'));
    }
    if (name.includes('.signed-in.')) continue;
    expect(titles.has(doc.title), name).toBe(false);
    expect(descriptions.has(meta('description')!), name).toBe(false);
    titles.add(doc.title);
    descriptions.add(meta('description')!);
  }
}, 15000);

it('localizes a bilingual edition page without prefixing its input path twice', () => {
  const html = publicPage({ locale: 'en', path: '/pricing', title: 'Pricing', description: 'Plans', assets: { css: [], script: '/public.js' }, children: null });
  const doc = new DOMParser().parseFromString(html, 'text/html');
  expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE_ORIGIN}/en/pricing`);
  expect(doc.querySelector('link[hreflang="zh-CN"]')?.getAttribute('href')).toBe(`${SITE_ORIGIN}/pricing`);
});

it('offers the matching store directly on mobile and keeps manual selection on desktop and unknown devices', () => {
  const pages = renderPages({ css: [], script: '/public.js' }, null);
  for (const [name, html] of Object.entries(pages)) {
    if (!name.startsWith('home.')) continue;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const menu = doc.querySelector('details[data-app-download]')!;
    const label = menu.querySelector('summary')!.textContent!.trim();
    for (const [userAgent, maxTouchPoints, host] of [
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, 'apps.apple.com'],
      ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 5, 'apps.apple.com'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 5, 'apps.apple.com'],
      ['Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5, 'play.google.com'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 0, null],
      ['Unknown', 5, null],
    ] as const) {
      const sample = document.implementation.createHTMLDocument();
      sample.body.append(menu.cloneNode(true));
      personalizeDownload(sample, { userAgent, maxTouchPoints });
      if (!host) {
        expect(sample.querySelectorAll('details a[data-store]')).toHaveLength(2);
        continue;
      }
      expect(sample.querySelector('details')).toBeNull();
      const link = sample.querySelector('a')!;
      expect(link.hostname).toBe(host);
      expect(link.textContent).toBe(label);
      expect(link.querySelector('svg')).toBeTruthy();
    }
  }
});
