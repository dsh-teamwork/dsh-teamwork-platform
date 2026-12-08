// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, type Schemas } from '@/lib/api';
import messages from '@/messages/en.json';
import { TeamMyUsagePage } from './my-usage';

vi.mock('@/lib/api', () => ({ api: vi.fn() }));
vi.mock('./layout', () => ({ useTeam: () => ({ team: { id: 'team', members: [] }, me: 'me' }) }));
vi.mock('@/components/team/console-shell', () => ({ PageHeader: ({ title, action }: { title: string; action: React.ReactNode }) => <header><h1>{title}</h1>{action}</header> }));
vi.mock('@/components/team/use-mutation', () => ({ useTeamError: () => (error: unknown) => error instanceof Error ? error.message : 'Unavailable' }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const stats: Schemas['UsageStats'] = {
 since: '2026-11-06T00:00:00Z', until: '2026-12-06T00:00:00Z', timezone: 'UTC',
 totals: { calls: 33, points: '0', unpriced: 0, input: 100, cacheRead: 80, cacheWrite: 0, output: 20, reasoning: 5 },
 days: [{ day: '2026-12-05', calls: 33, points: '0' }],
 sources: [{ kind: 'model', key: 'm', name: 'Model A', labels: {}, calls: 33, points: '0', input: 100, output: 20 }], members: [],
 computers: [{ id: 'relay:one', name: 'My laptop', calls: 30, points: '0', input: 90, output: 18 }, { id: '', name: '', calls: 3, points: '0', input: 10, output: 2 }], keys: [],
};
beforeEach(() => {
 container = document.body.appendChild(document.createElement('div')); root = createRoot(container);
 vi.mocked(api).mockReset().mockImplementation(async path => {
  if (path.includes('/usage/stats?')) return stats as never;
  if (path.endsWith('/budgets')) return { policies: [], windows: [] } as never;
  throw Error(`Unexpected read: ${path}`);
 });
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.restoreAllMocks(); });
async function render() { await act(async () => { root.render(<IntlProvider locale="en" timeZone="UTC" messages={messages}><MemoryRouter><TeamMyUsagePage /></MemoryRouter></IntlProvider>); }); }
async function click(text: string) { const button = [...container.querySelectorAll('button')].find(b => b.textContent === text)!; expect(button).toBeTruthy(); await act(async () => { button.click(); }); }
it('shows only own quota, period usage and DSH/model breakdown, not call history or estimates', async () => {
 await render();
 expect(container.textContent).not.toContain('Current quota');
 expect(container.textContent).not.toContain('Period usage');
 expect(container.querySelector('section[aria-label="Period usage"] [role="group"]')?.parentElement?.querySelector('p')?.textContent).toContain('2026');
 expect(container.textContent).toContain('My laptop'); expect(container.textContent).toContain('DSH not recorded');
 expect(container.textContent).toContain('Model A'); expect(container.textContent).not.toContain('Recent calls'); expect(container.textContent).not.toContain('Export CSV');
 expect(container.textContent).not.toContain('No usage in this period');
 expect(container.querySelector('button[aria-label*="33"]')).not.toBeNull();
 expect(container.textContent!.indexOf('Daily usage')).toBeLessThan(container.textContent!.indexOf('By DSH'));
 for (const [path] of vi.mocked(api).mock.calls) if (path.includes('/usage/stats?')) expect(new URLSearchParams(path.split('?')[1]).get('userId')).toBe('me');
});
it('switches periods and refreshes all statistics without reading call details', async () => {
 const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-06T00:00:00Z'));
 await render(); await click('7 days');
 let paths = vi.mocked(api).mock.calls.map(([p]) => p).filter(p => p.includes('/usage/stats?'));
 let query = new URLSearchParams(paths.at(-1)!.split('?')[1]);
 expect(Date.parse(query.get('until')!) - Date.parse(query.get('since')!)).toBe(7 * 86400000);
 now.mockReturnValue(Date.parse('2026-12-06T01:00:00Z')); await click('Refresh');
 paths = vi.mocked(api).mock.calls.map(([p]) => p).filter(p => p.includes('/usage/stats?'));
 query = new URLSearchParams(paths.at(-1)!.split('?')[1]); expect(query.get('until')).toBe('2026-12-06T01:00:00.000Z');
 expect(vi.mocked(api).mock.calls.every(([p]) => !p.includes('/usage?'))).toBe(true);
});
it('keeps usage visible when current quota cannot be read and allows retry', async () => {
 vi.mocked(api).mockImplementation(async path => { if (path.endsWith('/budgets')) throw Error('Quota unavailable'); return stats as never; });
 await render(); expect(container.textContent).toContain('Quota unavailable'); expect(container.textContent).toContain('My laptop');
});
it('keeps the quota section when an applicable limit exists', async () => {
 vi.mocked(api).mockImplementation(async path => {
  if (path.includes('/usage/stats?')) return stats as never;
  if (path.endsWith('/budgets')) return {
   policies: [{ id: 'policy', scope: 'member', subjectId: 'me', period: 'month', timezone: 'UTC', activeTimezone: 'UTC', revision: 1, enabled: true, notify: 'none', points: '100', input: null, output: null, total: null, effectiveAt: null, inheritsDefault: false }],
   windows: [{ id: 'window', scope: 'member', subjectId: 'me', period: 'month', startsAt: '2026-12-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z', spent: '20', reserved: '0', pointLimit: '100', remaining: '80', inputSpent: 0, inputReserved: 0, outputSpent: 0, outputReserved: 0, unpriced: 0, unbounded: 0 }],
  } as never;
  throw Error(`Unexpected read: ${path}`);
 });
 await render();
 expect(container.textContent).toContain('Current quota');
 expect(container.querySelector('[role="meter"]')?.getAttribute('aria-valuenow')).toBe('20');
});
it('lets users view a zero-points chart without claiming no usage', async () => {
 await render(); const metric = container.querySelector('[role="group"][aria-label="Chart metric"]')!;
 await act(async () => { [...metric.querySelectorAll('button')].find(b => b.textContent === 'Points')!.click(); });
 expect(container.textContent).toContain('There was usage, with 0 points');
});
