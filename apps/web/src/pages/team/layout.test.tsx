// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { FreshSummary, TeamLayout } from './layout';

const state = vi.hoisted(() => ({
  api: vi.fn(async () => undefined),
  reload: vi.fn(async () => undefined),
  latest: '2026-12-17T11:00:00.000Z',
}));
vi.mock('@/lib/session', () => ({ useSession: () => ({ session: { user: { id: 'member' }, doors: {} } }) }));
vi.mock('@/components/team/console-shell', () => ({ ConsoleShell: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/team/use-mutation', () => ({ useTeamError: () => vi.fn() }));
vi.mock('@/components/page', () => ({ useTitle: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: state.api, ApiError: Error }));
vi.mock('@/lib/use-api', () => ({
  useResourceRefresh: vi.fn(),
  useApi: (path: string) => ({
    data: path === 'attention' ? { teams: [
      { teamId: 't', fresh: { artifactShares: { count: 54, through: state.latest, seen: null } } },
    ] } : { id: 't' },
    reload: state.reload,
  }),
}));

it('acknowledges a visible all-pages summary once, never a later poll or a background render', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  let intersect!: (entries: { isIntersecting: boolean }[]) => void;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof intersect) { intersect = callback; }
    observe() {}
    disconnect() {}
  });
  const node = document.createElement('div');
  const root = createRoot(node);
  const render = () => act(async () => root.render(
    <IntlProvider locale="en" messages={messages}>
      <MemoryRouter initialEntries={['/teams/t/shared']}>
        <Routes><Route path="/teams/:teamId" element={<TeamLayout />}>
          <Route path="shared" element={<FreshSummary area="artifactShares" />} />
        </Route></Routes>
      </MemoryRouter>
    </IntlProvider>,
  ));
  try {
    const through = state.latest;
    await render();
    expect(node.textContent).toContain('54 artifacts');
    intersect([{ isIntersecting: true }]);
    state.latest = '2026-12-17T11:02:00.000Z';
    await render();
    expect(state.api).not.toHaveBeenCalled();
    intersect([{ isIntersecting: false }]);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(state.api).not.toHaveBeenCalled();
    intersect([{ isIntersecting: true }]);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(state.api).toHaveBeenCalledExactlyOnceWith('teams/t/seen', { body: { area: 'artifactShares', through } });
  } finally {
    act(() => root.unmount());
    visibility.mockRestore();
    vi.unstubAllGlobals();
  }
});
