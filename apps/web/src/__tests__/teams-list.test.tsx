import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';

import { TeamsPage } from '@/pages/teams';
import en from '@/messages/en.json';

vi.mock('@/components/site-frame', () => ({ SiteFrame: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock('@/components/page', () => ({ useTitle: vi.fn(), Failure: () => <p>Error</p> }));
vi.mock('@/lib/session', () => ({ useSession: () => ({ session: { doors: { password: true } } }) }));
vi.mock('@/lib/edition', () => ({ editionTeamsFilter: () => undefined, editionTeamsNotice: () => undefined }));
vi.mock('@/lib/use-api', () => ({ useApi: (path: string) => ({ reload: vi.fn(), data: path === 'teams' ? [
  { id: 'admin-team', name: 'Admin team', role: 'admin', memberCount: 1 },
  { id: 'member-team', name: 'Member team', role: 'member', memberCount: 2 },
] : [
  { id: 'pending', teamName: 'Pending team', status: 'pending' },
  { id: 'rejected', teamName: 'Rejected team', status: 'rejected' },
] }) }));

it('combines teams without role sections and puts applications below them', () => {
  const html = renderToStaticMarkup(<MemoryRouter><IntlProvider locale="en" timeZone="UTC" messages={en}><TeamsPage /></IntlProvider></MemoryRouter>);
  expect(html).toContain('Admin team');
  expect(html).toContain('Member team');
  expect(html).not.toContain('Teams you manage');
  expect(html).not.toContain('Teams you joined');
  expect(html.indexOf('Your team applications')).toBeGreaterThan(html.indexOf('Member team'));
  expect(html.match(/>Cancel application<\/button>/g)).toHaveLength(1);
});
