import { describe, expect, it } from 'vitest';

import { PAGE_COVERS, PAGE_ICONS } from '@dsh-teamwork/shared/page-art';

import en from '../messages/en.json';
import zh from '../messages/zh-CN.json';
import { headingsOf } from './outline';
import { ownerName } from './properties';
import { queryRows, readRows, type TableQuery } from './table';

it('names every Teamwork icon and cover in each language', () => {
  for (const messages of [en, zh]) {
    for (const { id } of PAGE_ICONS) expect(messages.top.icon[id as keyof typeof messages.top.icon], id).toBeTruthy();
    for (const { id } of PAGE_COVERS) expect(messages.top.cover[id as keyof typeof messages.top.cover], id).toBeTruthy();
  }
});

const members = [{ userId: 'u1', name: 'Ada', handle: 'ada' }, { userId: 'u2', name: null, handle: 'bo' }];

describe('ownerName', () => {
  it('names a member as the team does, anyone else as written', () => {
    expect(ownerName(members, '@[Old name](u1)')).toBe('Ada');
    expect(ownerName(members, '@[x](u2)')).toBe('@bo');
    expect(ownerName(members, 'Someone')).toBe('Someone');
  });
});

describe('the table', () => {
  const row = (id: string, title: string, front: string, updatedAt = '2026-12-01T00:00:00Z') => ({ id, title, frontMatter: front ? `---\n${front}\n---\n` : '', updatedAt });
  const rows = readRows([
    row('a', 'Beta', 'status: draft\ntags: [ops, web]'),
    row('b', 'Alpha', 'status: current\ntags: [web]', '2026-12-03T00:00:00Z'),
    row('c', 'Gamma', ''),
  ], members);
  const query = (q: Partial<TableQuery>) => queryRows(rows, { words: '', status: '', tag: '', sort: { by: 'title', down: false }, ...q }).map((r) => r.row.id);

  it('sorts by a column, with the empty last either way', () => {
    expect(query({})).toEqual(['b', 'a', 'c']);
    expect(query({ sort: { by: 'status', down: false } })).toEqual(['b', 'a', 'c']);
    expect(query({ sort: { by: 'status', down: true } })).toEqual(['a', 'b', 'c']);
    expect(query({ sort: { by: 'updated', down: true } })).toEqual(['b', 'a', 'c']);
  });

  it('filters by status, tag and words', () => {
    expect(query({ status: 'draft' })).toEqual(['a']);
    expect(query({ tag: 'web' })).toEqual(['b', 'a']);
    expect(query({ words: 'OPS' })).toEqual(['a']);
  });
});

describe('headingsOf', () => {
  it('lists headings to the third level outside code, by the words they read', () => {
    expect(headingsOf('# One\n```\n# not\n```\n## Two [[a|Link]]\n#### Four\n### *Three*')).toEqual([
      { level: 1, text: 'One', id: 'one' },
      { level: 2, text: 'Two Link', id: 'two-link' },
      { level: 3, text: 'Three', id: 'three' },
    ]);
  });
});
