import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';

import { AccountLayout } from '@/pages/account/layout';
import { SecurityPage } from '@/pages/account/security';
import en from '@/messages/en.json';

vi.mock('@/components/site-frame', () => ({ SiteFrame: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/page', () => ({ useTitle: vi.fn(), Failure: () => null }));
vi.mock('@/lib/session', () => ({ useSession: () => ({ signOut: vi.fn(), session: { user: { id: 'user', email: 'user@example.com' }, doors: { password: false } } }) }));
vi.mock('@/lib/edition', () => ({ editionSecurity: () => undefined }));

const render = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter><IntlProvider locale="en" timeZone="UTC" messages={en}>{node}</IntlProvider></MemoryRouter>);

it('puts sign-out at the foot of account navigation instead of deletion', () => {
  const html = render(<AccountLayout />);
  expect(html).toContain(en.common.signOut);
  expect(html.indexOf(en.common.signOut)).toBeGreaterThan(html.indexOf('href="/account/teams"'));
  expect(html).not.toContain('href="/account/delete"');
});

it('offers account deletion after security sections without a second sign-out action', () => {
  const html = render(<SecurityPage />);
  expect(html).toContain('href="/account/delete"');
  expect(html).not.toMatch(/<button[^>]*>[^<]*Sign out/);
  expect(html).not.toContain('lucide-log-out');
  expect(html.indexOf('href="/account/delete"')).toBeGreaterThan(html.indexOf('href="/account/devices"'));
});
