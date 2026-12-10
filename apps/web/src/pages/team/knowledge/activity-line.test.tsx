// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Team } from '@/lib/api';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';
import { useActivityLine, type Activity } from './deleted';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const members: Team['members'] = [
  { userId: 'u-lin', name: 'Lin', handle: 'lin', image: null, email: null, role: 'admin' },
  { userId: 'u-zhou', name: 'Zhou', handle: 'zhou', image: null, email: null, role: 'member' },
];
const change = (action: Activity['action'], before: string, after: string): Activity => ({
  id: `${action}-${before}`, subject: 'space', subjectId: 's', spaceId: 's', title: 'Growth', action, before, after,
  by: { id: 'u-zhou', name: 'Zhou', handle: 'zhou', image: null }, actor: 'agent', client: 'plugin', computer: '', sessionId: '',
  createdAt: '2026-12-10T00:00:00Z',
});
const changes = [
  change('settings', 'owner: u-lin', 'owner: u-gone'),
  change('settings', 'edits: direct', 'edits: review'),
  change('settings', 'templates: ', 'templates: Templates'),
  change('access', 'members, 1 readers, 2 editors', 'team, 0 readers, 1 editors'),
];
function Lines() {
  const line = useActivityLine(members);
  return <ul>{changes.map((a) => <li key={a.id}>{line(a)}</li>)}</ul>;
}
beforeEach(() => { container = document.body.appendChild(document.createElement('div')); root = createRoot(container); });
afterEach(() => { act(() => root.unmount()); container.remove(); });
async function render(locale: string, messages: object) {
  await act(async () => { root.render(<IntlProvider locale={locale} timeZone="UTC" messages={messages}><Lines /></IntlProvider>); });
  return [...container.querySelectorAll('li')].map((li) => li.textContent);
}

it('words a space setting or access change rather than showing its stored values', async () => {
  expect(await render('en', en)).toEqual([
    'Settings changed: Owner: Lin → Owner: a former member',
    'Settings changed: Changes from agents: Saved directly → Changes from agents: Reviewed first',
    'Settings changed: Templates folder: No templates → Templates folder: Templates',
    'Access changed: Chosen members · 1 reader, 2 editors → Everyone in the team · 0 readers, 1 editor',
  ]);
  const zh = (await render('zh-CN', zhCN)).join('\n');
  expect(zh).not.toMatch(/owner:|edits:|templates:|readers|editors|u-lin|members,|team,/);
});
