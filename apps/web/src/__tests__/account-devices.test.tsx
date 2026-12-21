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
vi.mock('@/lib/use-api', () => ({ useApi: () => ({ data: ['plugin', 'app', 'app', 'mcp'].map((client, id) => ({
  id: String(id), client, device: `device-${id}`, via: 'google', createdAt: '2026-12-01', usedAt: '2026-12-02', lapsesAt: '2027-01-01',
  access: client === 'mcp' ? 'read' : 'write', teams: client === 'mcp' ? [{ id: 't1', name: 'Docs' }] : null,
})) }) }));

it('filters grants without narrowing the account-wide sign-out confirmation', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<IntlProvider locale="en" messages={en} timeZone="UTC" now={new Date('2026-12-09')}><DevicesPage /></IntlProvider>));
    const tabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role=tab]'));
    expect(tabs.map((tab) => tab.textContent)).toEqual(['All4', 'DSH plugin1', 'Teamwork CLI0', 'MCP client1', 'Phone app2']);
    // An agent's sign-in says what its person let it reach (ADR 0108).
    expect(host.textContent).toContain('Read only · Docs');
    for (const [index, expected] of [[0, 4], [4, 2], [3, 1], [2, 0]] as const) {
      await act(async () => tabs[index].dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
      expect(host.querySelectorAll('[role=tabpanel] li')).toHaveLength(expected);
    }
    expect(host.textContent).toContain('No signed-in devices in this category: Teamwork CLI.');
    const signOut = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === en.account.revokeAll)!;
    await act(async () => signOut.click());
    expect(confirmAction).toHaveBeenCalledWith(expect.stringContaining('all 4 devices'), expect.objectContaining({ destructive: true }));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
