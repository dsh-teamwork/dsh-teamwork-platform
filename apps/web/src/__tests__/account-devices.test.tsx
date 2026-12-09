// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';

import { confirmAction } from '@/components/confirm';
import en from '@/messages/en.json';
import { DevicesPage } from '@/pages/account/devices';

vi.mock('@/components/confirm', () => ({ confirmAction: vi.fn(async () => false) }));
vi.mock('@/components/team/use-mutation', () => ({ useTeamError: () => String, useMutation: () => ({ pending: false }) }));
vi.mock('@/lib/use-api', () => ({ useApi: () => ({ data: ['plugin', 'app', 'app'].map((client, id) => ({
  id: String(id), client, device: `device-${id}`, via: 'google', createdAt: '2026-12-01', usedAt: '2026-12-02', lapsesAt: '2027-01-01',
})) }) }));

it('filters grants without narrowing the account-wide sign-out confirmation', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<IntlProvider locale="en" messages={en} timeZone="UTC" now={new Date('2026-12-09')}><DevicesPage /></IntlProvider>));
    const tabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role=tab]'));
    expect(tabs.map((tab) => tab.textContent)).toEqual(['All3', 'DSH plugin1', 'Teamwork CLI0', 'Phone app2']);
    for (const [index, expected] of [[0, 3], [3, 2], [2, 0]] as const) {
      await act(async () => tabs[index].dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
      expect(host.querySelectorAll('[role=tabpanel] li')).toHaveLength(expected);
    }
    expect(host.textContent).toContain('No signed-in devices in this category: Teamwork CLI.');
    const signOut = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === en.account.revokeAll)!;
    await act(async () => signOut.click());
    expect(confirmAction).toHaveBeenCalledWith(expect.stringContaining('all 3 devices'), expect.objectContaining({ destructive: true }));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
