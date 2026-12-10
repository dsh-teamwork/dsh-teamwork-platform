import { describe, expect, it } from 'vitest';

import { PAGE_COVERS, PAGE_ICONS } from '@dsh-teamwork/shared/page-art';

import en from '../messages/en.json';
import zh from '../messages/zh-CN.json';
import { headingsOf } from './outline';
import { ownerName } from './properties';
import { queryRows, readRows, tableColumns, type TableQuery } from './table';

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

  describe('with custom properties', () => {
    const custom = readRows([
      row('a', 'Shanghai', 'price: 9\nopened: 2026-03-01\nphoto: "[[a.png]]"\nlead: "@[Ada](u1)"\nregions: [east]'),
      row('b', 'Beijing', 'price: 10\nopened: 2025-11-20\nphoto: [[b.jpg]]\nnote: see [[Pricing]]'),
      row('c', 'Xian', 'price: 100'),
    ], members);
    const by = (key: string, down = false) => queryRows(custom, { words: '', status: '', tag: '', sort: { by: { custom: key }, down } }).map((r) => r.row.id);

    it('makes a column of every key, in the order they first appear, as what its values are', () => {
      expect(tableColumns(custom)).toEqual([
        { key: 'price', kind: 'number' },
        { key: 'opened', kind: 'date' },
        { key: 'photo', kind: 'image' },
        { key: 'lead', kind: 'member' },
        { key: 'regions', kind: 'list' },
        { key: 'note', kind: 'text' },
      ]);
    });

    it('sorts a number column by value and a date by when, the empty last', () => {
      expect(by('price')).toEqual(['a', 'b', 'c']);
      expect(by('price', true)).toEqual(['c', 'b', 'a']);
      expect(by('opened')).toEqual(['b', 'a', 'c']);
    });

    it('finds the words of custom values, a member by name and a link by its words', () => {
      const find = (words: string) => queryRows(custom, { words, status: '', tag: '', sort: { by: 'title', down: false } }).map((r) => r.row.id);
      expect(find('east')).toEqual(['a']);
      expect(find('ada')).toEqual(['a']);
      expect(find('pricing')).toEqual(['b']);
    });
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
