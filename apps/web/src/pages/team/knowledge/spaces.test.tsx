import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';
import type { KnowledgeSpace } from '@dsh-teamwork/shared/knowledge-tree';
import type { Team } from '@/lib/api';
import messages from '@/messages/en.json';
import { MentionsView } from './mentions';
import { SpaceHome } from './spaces';

const through = '2026-12-17T10:00:00.000Z';
const team = { id: 't', members: [] } as unknown as Team;
const change = { spaceId: 's2', documentId: 'guide', number: 4, title: 'Guide', author: { name: 'Lee' }, createdAt: through };
const changes = [change, { ...change, number: 5, createdAt: '2026-12-17T10:00:01.000Z' }];
const documents = ['read', 'unread'].map(id => ({ id, title: id, version: 1, snippet: '', mentionedAt: through, updatedAt: through, mentionSeen: id === 'read' }));
vi.mock('../layout', () => ({
  useTeam: () => ({ team, attention: { actions: {}, fresh: { knowledgeMentions: { count: 1, through, seen: null }, knowledgeEdits: { count: 1, through, seen: null } } } }),
  FreshSummary: ({ area }: { area: string }) => area,
}));
vi.mock('@/lib/use-api', () => ({ useApi: (path: string | null) => path?.endsWith('changes?newEdits=true') ? { data: { changes } } : path?.endsWith('/mentions') ? { data: { documents } } : {} }));
vi.mock('@/components/team/use-mutation', () => ({ useTeamError: () => vi.fn() }));

function home(ownerId: string, edits: KnowledgeSpace['edits']) {
  const space = { id: 's', name: 'Plans', reading: 'team', ownerId, edits, documents: [], folders: [], canEdit: false, canManage: false, description: 'Planning', templatesFolderId: '' } as KnowledgeSpace;
  const tree = { canCreateSpace: false, spaces: [space, { ...space, id: 's2', name: 'Support' }] };
  return renderToStaticMarkup(<IntlProvider locale="en" timeZone="UTC" messages={messages}><MemoryRouter>
    <SpaceHome team={team} me="me" tree={tree} space={space} attention={new Map()} pending={[]} onChanged={vi.fn()} />
  </MemoryRouter></IntlProvider>);
}

it('only acknowledges from a direct-edit space the reader owns, with links to each version in the snapshot', () => {
  expect(home('other', 'direct')).not.toContain('knowledgeEdits');
  expect(home('me', 'review')).not.toContain('knowledgeEdits');
  const html = home('me', 'direct');
  expect(html).toContain('knowledgeEdits');
  expect(html).toContain('Support');
  expect(html).toContain('/teams/t/knowledge/guide?compare=4');
  expect(html).not.toContain('?compare=5');
});

it('keeps the mentions summary but does not label a previously read document as new', () => {
  const html = renderToStaticMarkup(<IntlProvider locale="en" timeZone="UTC" messages={messages}><MemoryRouter>
    <MentionsView team={team} tree={{ canCreateSpace: false, spaces: [] }} />
  </MemoryRouter></IntlProvider>);
  expect(html).toContain('knowledgeMentions');
  const rows = html.split('</tr>');
  const read = rows.find(row => row.includes('href="/teams/t/knowledge/read"'));
  const unread = rows.find(row => row.includes('href="/teams/t/knowledge/unread"'));
  expect(read).toBeDefined();
  expect(read).not.toContain('New mention');
  expect(unread).toContain('New mention');
});
