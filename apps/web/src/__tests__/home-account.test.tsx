import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import { HomePage } from '@/public/home';

it('puts an accessible account avatar link after the signed-in console action', () => {
  const html = renderToStaticMarkup(<HomePage locale="zh-CN" signedIn legal={false} />);
  expect(html).toMatch(/href="\/account" data-account-avatar="" aria-label="\u8d26\u53f7\u8bbe\u7f6e"/);
  expect(html).toContain('\u8fdb\u5165\u63a7\u5236\u53f0');
  expect(html.indexOf('data-account-avatar')).toBeGreaterThan(html.indexOf('\u8fdb\u5165\u63a7\u5236\u53f0'));
  expect(html).toMatch(/<a href="\/teams" class="[^"]*border border-input[^"]*">\u8fdb\u5165\u63a7\u5236\u53f0<\/a>/);
  expect(html).not.toContain('hover:ring-ring');
});

it('does not offer an account avatar on the signed-out home page', () => {
  const html = renderToStaticMarkup(<HomePage locale="en" signedIn={false} legal={false} />);
  expect(html).not.toContain('data-account-avatar');
});
