// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, download, type Schemas } from '@/lib/api';
import messages from '@/messages/en.json';
import { TeamUsagePage } from './usage';

vi.mock('@/lib/api', () => ({ api: vi.fn(), download: vi.fn() }));
vi.mock('./layout', () => ({
  useTeam: () => ({ team: { id: 'team', members: [{ userId: 'member', handle: 'member', email: 'member@example.com' }] } }),
}));
vi.mock('@/components/team/console-shell', () => ({
  PageHeader: ({ title, action }: { title: string; action?: ReactNode }) => <header><h1>{title}</h1>{action}</header>,
}));
vi.mock('@/components/team/use-mutation', () => ({
  useTeamError: () => (error: unknown) => error instanceof Error ? error.message : 'Unknown error',
}));
vi.mock('./my-usage', () => ({
  Totals: ({ stats }: { stats: Schemas['UsageStats'] }) => <div data-testid="totals">{stats.totals.points}</div>,
  Daily: () => <div data-testid="daily" />,
  Computers: () => <div data-testid="computers" />,
}));
vi.mock('./gateway-keys', () => ({ GatewayKeyList: () => <div data-testid="gateway-keys" /> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const emptyPage = { entries: [], total: 0, page: 1, size: 50 };

function stats(): Schemas['UsageStats'] {
  return {
    since: '2026-11-01T00:00:00Z', until: '2026-11-30T00:00:00Z', timezone: 'UTC',
    totals: { calls: 0, points: '0', unpriced: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0, reasoning: 0 },
    days: [], sources: [], members: [], computers: [],
  };
}

function budgetWindow(period: 'day' | 'month', spent: string, reserved: string, limit: string): Schemas['BudgetWindow'] {
  return {
    id: period, scope: 'member', subjectId: 'member', period,
    startsAt: '2026-11-01T00:00:00Z', endsAt: '2026-12-01T00:00:00Z',
    spent, reserved, pointLimit: limit, remaining: String(Number(limit) - Number(spent) - Number(reserved)),
    inputSpent: 0, inputReserved: 0, outputSpent: 0, outputReserved: 0, unpriced: 0, unbounded: 0,
  };
}

function answer(path: string, windows: Schemas['BudgetWindow'][] = [], value = stats()): unknown {
  if (path.includes('/usage/stats?')) return value;
  if (path.includes('/usage?')) return emptyPage;
  if (path.endsWith('/budgets')) return { policies: [], windows };
  if (path.includes('/gateway-keys?all=1')) return [];
  throw new Error(`Unexpected request: ${path}`);
}

describe('the admin usage dashboard', () => {
  let container: HTMLDivElement;
  let root: Root;
  const request = vi.mocked(api);

  beforeEach(() => {
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    request.mockReset();
    vi.mocked(download).mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  async function render() {
    await act(async () => {
      root.render(<IntlProvider locale="en" messages={messages}>
        <MemoryRouter><TeamUsagePage /></MemoryRouter>
      </IntlProvider>);
      await new Promise(resolve => setTimeout(resolve, 0));
    });
  }

  async function click(label: string) {
    const button = [...container.querySelectorAll('button')].find(item => item.textContent === label)!;
    await act(async () => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 0));
    });
  }

  it('refreshes the list and stats at one new instant and exports that same period', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    request.mockImplementation(async path => answer(path) as never);
    await render();

    const initial = request.mock.calls.map(([path]) => path);
    const initialUsage = initial.find(path => path.includes('/usage?'))!;
    const initialStats = initial.find(path => path.includes('/usage/stats?'))!;
    expect(new URLSearchParams(initialUsage.split('?')[1]).get('until')).toBe(new Date(1_000_000).toISOString());
    expect(new URLSearchParams(initialUsage.split('?')[1]).get('since')).toBe(new URLSearchParams(initialStats.split('?')[1]).get('since'));
    expect(new URLSearchParams(initialStats.split('?')[1]).get('until')).toBe(new Date(1_000_000).toISOString());

    now.mockReturnValue(2_000_000);
    await click('Refresh');
    // Usage, stats, budgets and every gateway key, then the first three again.
    expect(request).toHaveBeenCalledTimes(7);
    const refreshed = request.mock.calls.map(([path]) => path).slice(4);
    const nextUsage = refreshed.find(path => path.includes('/usage?'))!;
    const nextStats = refreshed.find(path => path.includes('/usage/stats?'))!;
    expect(new URLSearchParams(nextUsage.split('?')[1]).get('until')).toBe(new Date(2_000_000).toISOString());
    expect(new URLSearchParams(nextUsage.split('?')[1]).get('since')).toBe(new URLSearchParams(nextStats.split('?')[1]).get('since'));
    expect(new URLSearchParams(nextStats.split('?')[1]).get('until')).toBe(new Date(2_000_000).toISOString());

    await click('Export CSV');
    const exported = vi.mocked(download).mock.calls[0][0];
    expect(new URLSearchParams(exported.split('?')[1]).get('until')).toBe(new Date(2_000_000).toISOString());
    expect(new URLSearchParams(exported.split('?')[1]).get('since')).toBe(new URLSearchParams(nextStats.split('?')[1]).get('since'));
  });

  it('reports a budgets failure without hiding the usage statistics', async () => {
    const value = stats();
    value.totals.points = '12';
    request.mockImplementation(async path => {
      if (path.endsWith('/budgets')) throw new Error('Budgets unavailable');
      return answer(path, [], value) as never;
    });
    await render();

    expect([...container.querySelectorAll('[role="alert"]')].some(item => item.textContent === 'Budgets unavailable')).toBe(true);
    expect(container.querySelector('[data-testid="totals"]')?.textContent).toBe('12');
  });

  it('shows every open member points window and its held points', async () => {
    const value = stats();
    value.totals = { ...value.totals, calls: 3, points: '7', input: 100, output: 50 };
    value.members = [{ userId: 'member', calls: 3, points: '7', input: 100, output: 50 }];
    request.mockImplementation(async path => answer(path, [
      budgetWindow('month', '5', '0', '20'),
      budgetWindow('day', '2', '1', '10'),
    ], value) as never);
    await render();

    const meters = [...container.querySelectorAll('[role="meter"]')];
    expect(meters.map(item => item.getAttribute('aria-label'))).toEqual([
      '@member · Own limit · Calendar day',
      '@member · Own limit · Calendar month',
    ]);
    expect(meters.map(item => item.getAttribute('aria-valuenow'))).toEqual(['30', '25']);
    expect(container.textContent).toContain('2 of 10 limit used');
    expect(container.textContent).toContain('5 of 20 limit used');
    expect(container.textContent).toContain('1 held by calls in progress');
  });
});
