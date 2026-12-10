// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, type Schemas } from '@/lib/api';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';
import { ArtifactActivity } from './artifacts-deleted';

vi.mock('@/lib/api', () => ({ api: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const entry = (before: string, after: string): Schemas['ArtifactActivity'] => ({
  id: `${before}-${after}`, subject: 'artifact', subjectId: 'a', spaceId: '', title: 'Report', action: 'sharing', before, after,
  by: { id: 'u', name: 'Zhou', handle: 'zhou', image: null }, actor: 'agent', client: 'plugin', computer: 'laptop', sessionId: 's',
  createdAt: '2026-12-10T00:00:00Z',
});
beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  vi.mocked(api).mockReset().mockResolvedValue({ entries: [entry('private', 'members: 1'), entry('members: 2', 'team')] } as never);
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.restoreAllMocks(); });
async function render(locale: string, messages: object) {
  await act(async () => { root.render(<IntlProvider locale={locale} timeZone="UTC" messages={messages}><ArtifactActivity base="teams/t/artifacts/a" /></IntlProvider>); });
}

it('words a sharing change in the reader language rather than as its stored values', async () => {
  await render('en', en);
  const items = [...container.querySelectorAll('li > span:first-child')].map((s) => s.textContent);
  expect(items).toEqual(['Sharing changed: Private → 1 member', 'Sharing changed: 2 members → Team']);
  await render('zh-CN', zhCN);
  expect(container.textContent).not.toMatch(/private|members:|team/);
});
