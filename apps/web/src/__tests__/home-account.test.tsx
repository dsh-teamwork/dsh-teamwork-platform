import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import { HomePage } from '@/public/home';

it('puts an accessible account avatar link after the signed-in console action', () => {
  const html = renderToStaticMarkup(<HomePage locale="zh-CN" signedIn legal={false} />);
  expect(html).toMatch(/href="\/account" data-account-avatar="" aria-label="账号设置"/);
  expect(html.indexOf('data-account-avatar')).toBeGreaterThan(html.indexOf('打开团队控制台'));
});

it('does not offer an account avatar on the signed-out home page', () => {
  const html = renderToStaticMarkup(<HomePage locale="en" signedIn={false} legal={false} />);
  expect(html).not.toContain('data-account-avatar');
});
