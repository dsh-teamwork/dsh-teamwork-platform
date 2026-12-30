// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { KnowledgeUIProvider } from '@dsh-teamwork/knowledge-ui';
import messages from '@/messages/en.json';
import { api, type Team } from '@/lib/api';
import { WorkNotes } from './work-notes';

vi.mock('@dsh-teamwork/knowledge-ui', async importOriginal => {
  const { forwardRef, useImperativeHandle, useState } = await import('react');
  return { ...await importOriginal<object>(), KnowledgeEditor: forwardRef(({ body, onChange, onAttach, onComment }: {
    body: string; onChange?: () => void; onAttach?: unknown; onComment?: unknown;
  }, ref) => {
    const [text, setText] = useState(body);
    useImperativeHandle(ref, () => ({ markdown: () => text, redraw: () => {} }));
    return <button data-testid="write" disabled={!onChange || !!onAttach || !!onComment}
      onClick={() => { setText('Changed'); onChange?.(); }}>Type</button>;
  }) };
});
vi.mock('../layout', () => ({ useDocumentMention: () => ({ current: null }) }));
vi.mock('../page-handoff', () => ({ usePageAsk: () => ({}), useStartArtifactLoop: () => vi.fn() }));
vi.mock('@/lib/api', async importOriginal => ({ ...await importOriginal<object>(), api: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
const team = { id: 'a', members: [] } as unknown as Team;
const base = 'teams/a/knowledge/my-notes';
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  vi.mocked(api).mockReset();
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  act(() => root.unmount());
  container.remove();
});
async function render(suffix = '') {
  const router = createMemoryRouter([{ path: '/' + base + '/:documentId?', element:
    <KnowledgeUIProvider locale="en"><WorkNotes team={team} me="owner" deleted={false} /></KnowledgeUIProvider> }],
    { initialEntries: ['/' + base + suffix] });
  await act(async () => root.render(<IntlProvider locale="en" messages={messages}><RouterProvider router={router} /></IntlProvider>));
}
it('allows creation and cloud consent before the first note without creating a space', async () => {
  let enabled = false;
  vi.mocked(api).mockImplementation(async (_, init) => {
    const body = init?.body as { action: string };
    if (body.action === 'tree') return { spaces: [] };
    if (body.action === 'cloud_set') enabled = true;
    return { enabled };
  });
  await render();
  expect(container.querySelector('aside')?.textContent).toContain(messages.team.knowledge.newDocument);
  expect(container.querySelector('input[type=checkbox]')).toBeNull();
  expect(container.textContent).toContain(messages.team.knowledge.notes.empty);
  expect(api).toHaveBeenCalledTimes(1);
  await act(async () => container.querySelector<HTMLAnchorElement>('a[href*="settings=1"]')!.click());
  const toggle = container.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  await act(async () => { toggle.click(); });
  expect(toggle.checked).toBe(true);
  expect(vi.mocked(api).mock.calls.every(([path, init]) => path === base && init?.method === 'POST')).toBe(true);
  expect(api).toHaveBeenCalledTimes(4);
});
it('renders the private tree beside the shared version diff and only reads private versions', async () => {
  const author = { id: 'owner', name: 'Sam', handle: 'sam', image: null };
  const doc = { id: 'd', spaceId: 's', title: 'Units', icon: '', folderId: '', currentVersion: 2, updatedAt: new Date().toISOString(),
    updatedBy: author, attachments: [], backlinks: [], versions: [1, 2].map(number => ({ number, author, createdAt: new Date().toISOString() })) };
  vi.mocked(api).mockImplementation(async (_, init) => {
    const { action, version } = init?.body as { action: string; version: number };
    if (action === 'tree') return { spaces: [{ id: 's', name: 'internal', folders: [], documents: [doc], canEdit: true, reading: 'members' }] };
    return { ...doc, canEdit: true, version: version || 2, text: version === 1 ? 'Before' : 'After' };
  });
  await render('/d?compare=2');
  expect(container.querySelector('aside a[aria-current="page"]')?.getAttribute('href')).toBe('/' + base + '/d');
  expect(container.querySelector('article')?.textContent).toContain('Before');
  expect(container.textContent).not.toContain('internal');
  for (const version of [1, 2]) expect(api).toHaveBeenCalledWith(base, { method: 'POST', body: { action: 'read', documentId: 'd', version } });
  expect(vi.mocked(api).mock.calls.every(([path]) => path === base)).toBe(true);
});

it('saves with the version displayed using the shared editor shortcut and no collaboration tools', async () => {
  const updatedBy = { id: 'owner', name: 'Sam', handle: 'sam', image: null };
  const doc = { id: 'd', spaceId: 's', title: 'Units', icon: '', folderId: '', currentVersion: 2, version: 2,
    updatedAt: new Date().toISOString(), updatedBy, attachments: [], backlinks: [], versions: [], canEdit: true, text: 'Original' };
  vi.mocked(api).mockImplementation(async (_, init) => {
    const { action } = init?.body as { action: string };
    if (action === 'tree') return { spaces: [{ id: 's', folders: [], documents: [doc], canEdit: true, reading: 'members' }] };
    return doc;
  });
  await render('/d');
  const write = container.querySelector<HTMLButtonElement>('[data-testid=write]')!;
  expect(write.disabled).toBe(false);
  await act(async () => write.click());
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true })); });
  expect(api).toHaveBeenCalledWith(base, { method: 'POST', body: expect.objectContaining({
    action: 'update', documentId: 'd', baseVersion: 2, text: 'Changed',
  }) });
  expect(vi.mocked(api).mock.calls.every(([path]) => path === base)).toBe(true);
});

it('labels agent changes on the private overview without reading notes or grant state', async () => {
  const author = { id: 'owner', name: 'Sam', handle: 'sam', image: null };
  const documents = [1, 2].map(n => ({ id: String(n), title: 'Note ' + n, icon: '', folderId: '', currentVersion: n,
    updatedActor: 'agent', updatedAt: new Date().toISOString(), updatedBy: author }));
  vi.mocked(api).mockResolvedValue({ spaces: [{ id: 's', name: 'internal', folders: [], documents, canEdit: true, reading: 'members' }] });
  await render();
  expect(container.textContent).toContain(messages.team.knowledge.notes.created);
  expect(container.textContent).toContain(messages.team.knowledge.notes.updated);
  expect(api).toHaveBeenCalledTimes(1);
  expect(api).toHaveBeenCalledWith(base, { method: 'POST', body: { action: 'tree' } });
});

it('describes private access in the creation dialog without fetching shared templates', async () => {
  vi.mocked(api).mockResolvedValue({ spaces: [] });
  await render();
  const button = [...container.querySelectorAll('aside button')].find(b => b.textContent?.trim() === messages.team.knowledge.newDocument);
  await act(async () => (button as HTMLButtonElement).click());
  expect(document.body.textContent).toContain(messages.team.knowledge.newPrivateNote);
  expect(document.body.textContent).not.toContain(messages.team.knowledge.newDocumentNote);
  expect(api).toHaveBeenCalledTimes(1);
});
