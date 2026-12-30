import { describe, expect, it } from 'vitest';
import {
  defaultSessionView, mergedSessionSearch, orderedSessionGroups, readSessionView, requiredSessionWatermark,
  SESSION_VIEW_REVISION, sessionTimeBucket, visibleSessionGroups, workspaceRows, type SessionView,
} from '../session-view';
import type { SessionSummary, WorkspaceProjection } from '../types';

const session = (id: string, day: number, position: number, { archived = false, pinned = false, workspace = 'w' } = {}): SessionSummary => ({
  id, title: id, updatedAt: new Date(day * 86400000).toISOString(), directory: '', status: 'idle', step: null, pending: null,
  marks: { archived, pinned, workspace: workspace ? { id: workspace, title: workspace, index: workspace === 'w' ? 0 : 1, position } : null },
});
// DSH lists w as old, archive, recent, pin; v as late.
const list = [session('recent', 4, 2), session('old', 1, 0), session('archive', 3, 1, { archived: true }), session('pin', 1, 3, { pinned: true }), session('late', 9, 0, { workspace: 'v' })];
const ids = (view: Partial<SessionView>, open?: string) =>
  visibleSessionGroups(orderedSessionGroups(list, { ...defaultSessionView, ...view }), view.filter ?? 'hide', open).map((g) => g.sessions.map((s) => s.id));

describe('session view options', () => {
  it('uses native recency by default, with pinned sessions first', () => {
    expect(ids({})).toEqual([['pin', 'recent', 'old'], ['late']]);
  });
  it('keeps the computer order only when explicitly requested', () => {
    expect(ids({ sort: 'desktop' })).toEqual([['pin', 'old', 'recent'], ['late']]);
    expect(ids({ sort: 'desktop', grouping: 'flat' })).toEqual([['pin', 'old', 'recent', 'late']]);
  });
  it('filters archived sessions but keeps the open one listed', () => {
    expect(ids({ filter: 'all' })).toEqual([['pin', 'recent', 'archive', 'old'], ['late']]);
    expect(ids({ filter: 'only' })).toEqual([['archive']]);
    expect(ids({}, 'archive')).toEqual([['pin', 'recent', 'archive', 'old'], ['late']]);
  });
  it('migrates only revision 1 implicit desktop ordering and preserves every other saved option', () => {
    expect(readSessionView(JSON.stringify({ grouping: 'flat', filter: 'only', sort: 'desktop' }))).toEqual({
      revision: SESSION_VIEW_REVISION, grouping: 'flat', filter: 'only', sort: 'updated',
    });
    expect(readSessionView(JSON.stringify({ revision: SESSION_VIEW_REVISION, grouping: 'flat', sort: 'desktop' }))).toMatchObject({ grouping: 'flat', sort: 'desktop' });
    expect(readSessionView(JSON.stringify({ grouping: 'flat', sort: 'manual' }))).toEqual({ ...defaultSessionView, grouping: 'flat' });
    expect(readSessionView('invalid')).toEqual(defaultSessionView);
    expect(readSessionView(null)).toEqual(defaultSessionView);
  });
  it('nests a workspace beneath its registered parents and folds the branch', () => {
    const child = session('child', 5, 0);
    child.marks!.workspace!.ancestors = [{ id: 'parent', title: 'Parent', index: 1 }];
    const groups = orderedSessionGroups([child], defaultSessionView);
    expect(workspaceRows(groups, 'workspaceTree', new Set()).map((g) => [g.workspace?.id, g.depth])).toEqual([['parent', 0], ['w', 1]]);
    expect(workspaceRows(groups, 'workspaceTree', new Set(['parent']))).toHaveLength(1);
    expect(workspaceRows(groups, 'workspace', new Set()).map((g) => [g.workspace?.id, g.depth])).toEqual([['w', 0]]);
  });
});

describe('the native Workspace registry projection', () => {
  const projection = (archived: string[] = []): WorkspaceProjection => ({
    items: [
      { id: 'parent', title: 'Parent', path: '/work', sessionIds: [], createdAt: '', updatedAt: '' },
      { id: 'w', title: 'Workspace', path: '/work/child', sessionIds: ['child'], createdAt: '', updatedAt: '' },
    ],
    pinned: [], archived,
  });

  it('includes empty Workspaces and derives ancestors from registered paths', () => {
    const groups = visibleSessionGroups(orderedSessionGroups([session('child', 5, 0)], defaultSessionView, projection()), 'hide');
    expect(groups.map((group) => group.workspace?.id)).toEqual(['parent', 'w']);
    expect(workspaceRows(groups, 'workspaceTree', new Set()).map((group) => [group.workspace?.id, group.depth])).toEqual([['parent', 0], ['w', 1]]);
  });

  it('reattaches an archived child to the nearest shown ancestor without an empty synthetic parent', () => {
    const view = { ...defaultSessionView, grouping: 'workspaceTree' as const, filter: 'only' as const };
    const groups = visibleSessionGroups(orderedSessionGroups([session('child', 5, 0)], view, projection(['child'])), 'only');
    expect(groups.map((group) => group.workspace?.id)).toEqual(['w']);
    expect(workspaceRows(groups, 'workspaceTree', new Set(), false).map((group) => [group.workspace?.id, group.depth])).toEqual([['w', 0]]);
  });

  it('uses registry membership and pin/archive sets rather than stale list marks', () => {
    const pinned = projection();
    pinned.pinned = ['child'];
    const groups = orderedSessionGroups([session('child', 5, 0)], defaultSessionView, pinned);
    expect(groups[1]?.sessions[0]?.marks).toMatchObject({ pinned: true, archived: false, workspace: { id: 'w', position: 0 } });
  });
});

describe('session list attention and search', () => {
  it('raises a watermark for current, running, pending and completed rows', () => {
    const sessions = Array.from({ length: 7 }, (_, index) => session(`s${index}`, index + 1, index));
    expect(requiredSessionWatermark(sessions, '', new Set())).toBe(0);
    expect(requiredSessionWatermark(sessions, 's4', new Set())).toBe(5);
    expect(requiredSessionWatermark(sessions, '', new Set(['s6']))).toBe(7);
    expect(requiredSessionWatermark([{ ...sessions[5]!, status: 'running' }], '', new Set())).toBe(1);
  });

  it('merges immediate title and id matches with ranked content hits and snippets', () => {
    const alpha = { ...session('alpha', 2, 0), title: 'Alpha' };
    const beta = { ...session('id-beta', 3, 1), title: 'Beta' };
    const content = { items: [{ sessionId: 'id-beta', snippet: 'Beta content' }, { sessionId: 'alpha', snippet: 'Alpha content' }], hasMore: false };
    expect(mergedSessionSearch([alpha, beta], 'Beta', content).items).toEqual([
      { session: beta, snippet: 'Beta content' }, { session: alpha, snippet: 'Alpha content' },
    ]);
    const marked = { snippet: '✨ Beta', field: 'prompt', highlights: [{ start: 2, end: 6 }] };
    expect(mergedSessionSearch([alpha], 'Beta', { items: [{ sessionId: 'alpha', ...marked }], hasMore: false }).items)
      .toEqual([{ session: alpha, ...marked }]);
    expect(mergedSessionSearch([alpha, beta], 'id-beta').items.map((row) => row.session.id)).toEqual(['id-beta']);
    expect(mergedSessionSearch([alpha, beta], 'a', { items: [], hasMore: true }, 1)).toMatchObject({ hasMore: true });
    expect(mergedSessionSearch([alpha, beta], 'a', { items: [], hasMore: false }, 1).items).toHaveLength(1);
  });

  it('formats compact native relative-time buckets', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(sessionTimeBucket('2026-11-29T11:59:59Z', now)).toEqual({ unit: 'now', n: 0 });
    expect(sessionTimeBucket('2026-11-29T11:55:00Z', now)).toEqual({ unit: 'minutes', n: 5 });
    expect(sessionTimeBucket('2026-11-29T09:00:00Z', now)).toEqual({ unit: 'hours', n: 3 });
    expect(sessionTimeBucket('2026-11-27T12:00:00Z', now)).toEqual({ unit: 'days', n: 2 });
  });
});
