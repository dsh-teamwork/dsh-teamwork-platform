// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { renderPages } from './render';
import { SITE_ORIGIN } from './site';

it('ships localized previews and distinct search metadata in the initial HTML', () => {
  const pages = renderPages({ css: [], script: '/public.js' }, null);
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const [name, html] of Object.entries(pages)) {
    const markup = name.startsWith('home.') ? html : html.split('<body', 1)[0]!;
    const doc = new DOMParser().parseFromString(markup, 'text/html');
    const meta = (key: string) => doc.querySelector(`meta[name="${key}"],meta[property="${key}"]`)?.getAttribute('content');
    const image = name.includes('.zh-CN.') ? 'opengraph-image.zh-CN.png' : 'opengraph-image.png';
    expect(meta('og:image')).toBe(`${SITE_ORIGIN}/${image}`);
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
});
