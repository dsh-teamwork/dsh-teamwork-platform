// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';

import { api, type Schemas, type Team } from '@/lib/api';
import type { paths } from '@/lib/api.gen';
import { embeddableArtifacts, searchKnowledge } from '@/lib/knowledge-search';
import messages from '@/messages/en.json';
import { ArtifactsPage } from '@/pages/team/artifacts';
import { SpacesOverview } from '@/pages/team/knowledge/spaces';
import { LoopsPage } from '@/pages/team/loops';

// Only the console shell and browser's same-origin cookie handling are stand-ins.
let team: Team;
vi.mock('@/pages/team/layout', () => ({ useTeam: () => ({ team, me: team.members.find(m => m.role === 'admin')?.userId }), FreshSummary: () => null }));

const fixture = process.env.TEAMWORK_PARITY_FILE;
it.runIf(fixture)('renders the same team, documents, pages and unsent drafts as the agent clients', async () => {
  const f = JSON.parse(readFileSync(fixture!, 'utf8'));
  expect(f.base).toMatch(/^http:\/\/localhost:\d+$/);
  const realFetch = fetch;
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    if (!path.startsWith('/api/') || init.method !== 'GET') throw Error(`Unexpected console request: ${init.method} ${path}`);
    return realFetch(f.base + path, { ...init, redirect: 'error', headers: { Cookie: f.cookie } });
  });
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  const base = `teams/${f.teamId}`;
  function show(page: string, view: ReactNode) {
    root.render(<IntlProvider locale="en" messages={messages} timeZone="UTC">
      <MemoryRouter key={page} initialEntries={[`/${base}/${page}`]}>{view}</MemoryRouter>
    </IntlProvider>);
  }
  const link = (path: string) => container.querySelector(`a[href="/${base}/${path}"]`)?.textContent;
  try {
    team = await api<Team>(base);
    expect(team).toMatchObject({ id: f.teamId, role: f.access });
    const tree = await api<Schemas['KnowledgeTree']>(`${base}/knowledge`);
    const docs = new Map<string, string>(f.docs);
    expect(new Map(tree.spaces.find(s => s.id === f.spaceId)?.documents.map(d => [d.id, d.title]))).toEqual(docs);
    const path = `${base}/knowledge/documents/${f.documentId}`;
    expect(await api<Schemas['KnowledgeDocument']>(path)).toMatchObject({ version: f.version, text: '# Replacement\n' });
    expect(await api<Schemas['KnowledgeDocument']>(`${path}?version=1`)).toMatchObject({ version: 1, title: docs.get(f.documentId) });
    show(`knowledge?q=${encodeURIComponent(f.query)}`, <SpacesOverview team={team} tree={tree} me="" pending={[]} attention={new Map()} onNewSpace={() => {}} />);
    await expect.poll(() => [...docs].filter(([id, title]) => link(`knowledge/${id}`)?.includes(title)).length).toBe(docs.size);
    show('artifacts', <ArtifactsPage />);
    await expect.poll(() => link(`artifacts/${f.artifactId}`)).toContain(f.artifactTitle);
    expect(await api<Schemas['ArtifactDetail']>(`${base}/artifacts/${f.artifactId}`)).toMatchObject({ currentVersion: f.artifactVersion, title: f.artifactTitle });
    type Drafts = paths['/teams/{teamId}/loop-drafts']['get']['responses'][200]['content']['application/json'];
    const { drafts } = await api<Drafts>(`${base}/loop-drafts`);
    expect(drafts).toHaveLength(4);
    show('loops', <LoopsPage />);
    for (const draft of drafts) await expect.poll(() => link(`loops/drafts/${draft.id}`)).toContain(draft.title);
    type Loops = paths['/teams/{teamId}/loops']['get']['responses'][200]['content']['application/json'];
    expect((await api<Loops>(`${base}/loops?box=mine`)).loops).toEqual([]);
  } finally {
    root.unmount();
    container.remove();
    vi.unstubAllGlobals();
  }
}, 15_000);

it('keeps the next page reachable while filtering and includes later pages from both embed lists', async () => {
  team = { id: 'test', members: [] } as unknown as Team;
  const person = { id: 'a', name: 'Alice', handle: 'alice', image: null };
  vi.stubGlobal('fetch', async (path: string) => {
    const params = new URL(path, location.origin).searchParams;
    const list = params.get('list');
    const last = params.get('before') === `${list}+2`;
    return Response.json({ next: last ? null : `${list}+2`, counts: { mine: 2, shared: 2 }, artifacts: [{
      title: last ? 'Target' : 'First', id: `${list}-${last ? 2 : 1}`, owner: person, updatedBy: person,
      sharing: 'private', updatedAt: '2026-12-01T00:00:00Z', currentVersion: 1,
    }] });
  });
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  try {
    const rows = await embeddableArtifacts(team.id, new AbortController().signal);
    expect(rows.map(row => row.id)).toEqual(['mine-1', 'mine-2', 'shared-1', 'shared-2']);
    root.render(<IntlProvider locale="en" messages={messages} timeZone="UTC"><MemoryRouter><ArtifactsPage /></MemoryRouter></IntlProvider>);
    const input = await vi.waitFor(() => {
      const field = container.querySelector<HTMLInputElement>('input[type=search]');
      expect(field).not.toBeNull();
      return field!;
    });
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Target');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await expect.poll(() => container.textContent).not.toContain('First');
    expect(container.textContent).not.toContain(messages.team.artifacts.noMatch);
    const more = [...container.querySelectorAll('button')].find(button => button.textContent === messages.team.artifacts.more);
    expect(more).toBeDefined();
    more!.click();
    await expect.poll(() => container.textContent).toContain('Target');
  } finally {
    root.unmount();
    container.remove();
    vi.unstubAllGlobals();
  }
});

it('stops on repeated cursors and never requests a stale search page after cancellation', async () => {
  const controller = new AbortController();
  const read = vi.fn(async () => Response.json({ results: [{ id: 'a' }], next: 'same', total: 100 }));
  vi.stubGlobal('fetch', read);
  try {
    await expect(searchKnowledge('test', 'term', controller.signal)).rejects.toThrow('Invalid search pagination');
    expect(read).toHaveBeenCalledTimes(2);
    read.mockImplementationOnce(async () => { controller.abort(); return Response.json({ results: [{ id: 'b' }], next: 'more', total: 2 }); });
    await expect(searchKnowledge('test', 'term', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(read).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
