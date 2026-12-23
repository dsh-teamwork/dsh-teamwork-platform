import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import { HomePage } from '@/public/home';
import { HeaderAction } from '@/public/controls';
import en from '@/messages/en.json';
import zh from '@/messages/zh-CN.json';

it.each(['en', 'zh-CN'] as const)('puts the accessible avatar after the shared console action in %s', locale => {
  const messages = locale === 'en' ? en : zh;
  const html = renderToStaticMarkup(<HomePage locale={locale} signedIn legal={false} />);
  const action = renderToStaticMarkup(<HeaderAction href="/teams" label={messages.docs.console} className="hidden sm:inline-flex" />);
  expect(html).toContain(`${action}<a href="/account" data-account-avatar="" aria-label="${messages.account.title}"`);
  expect(html).not.toContain('hover:ring-ring');
});

it('does not offer an account avatar on the signed-out home page', () => {
  const html = renderToStaticMarkup(<HomePage locale="en" signedIn={false} legal={false} />);
  expect(html).not.toContain('data-account-avatar');
});
