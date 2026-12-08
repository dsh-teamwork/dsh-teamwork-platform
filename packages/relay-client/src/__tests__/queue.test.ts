import { expect, it } from 'vitest';
import { applyChange, eventsOf, snapshotOf } from '../dsh';
import { bridgeValue } from '../dsh-sessions';
import { queueDockState } from '../conversation';
import type { QueuedPrompt } from '../types';

const message = (id: string, text: string) => ({ id, role: 'user', source: { kind: 'user', rpcId: id }, content: [{ type: 'text', text }] });
const splice = (target: string, start: number, inserted: unknown[], removedCount?: number) => ({ type: 'agent/inbox/spliced', data: { target, start, inserted, ...(removedCount === undefined ? {} : { removedCount }) } });

it('shares native single-row, collapsed-count and active-edit visibility rules across web and phone', () => {
  const a: QueuedPrompt = { id: 'a', target: 'next-turn', text: 'First', editable: true };
  const b = { ...a, id: 'b' };
  expect(queueDockState([a], true, false)).toMatchObject({ count: 1, showHeader: false, visible: true });
  expect(queueDockState([a, b], true, false)).toMatchObject({ count: 2, showHeader: true, expanded: false, visible: false });
  expect(queueDockState([a, b], false, false)).toMatchObject({ expanded: true, visible: true });
  expect(queueDockState([a, b], true, true)).toMatchObject({ expanded: true, visible: true });
  expect(queueDockState([{ ...a, target: 'next-step' }], true, false)).toMatchObject({ count: 0, visible: false });
});

it('restores native pending input on reconnect independently of the loaded history window', () => {
  const state = snapshotOf({ records: [], projections: { values: { inbox: { 'next-turn': [message('a', 'Next task')], 'next-step': [message('b', 'Steering')] } } } });
  expect(state.items).toEqual([]);
  expect(state.queue).toEqual([
    { id: 'a', target: 'next-turn', text: 'Next task', editable: true },
    { id: 'b', target: 'next-step', text: 'Steering', editable: true },
  ]);
});

it('applies insertion, editing, withdrawal and consumption without losing the other inbox lane', () => {
  let state = snapshotOf({ records: [], projections: { values: { inbox: { 'next-turn': [], 'next-step': [] } } } });
  const fold = (event: unknown) => { for (const change of eventsOf(event, state)) state = applyChange(state, change); };
  fold(splice('next-turn', 0, [message('a', 'First'), message('b', 'Second')], 0));
  fold(splice('next-step', 0, [message('c', 'Steer')], 0));
  fold(splice('next-turn', 0, [message('a', 'Edited')], 1));
  expect(state.queue?.map(item => item.text)).toEqual(['Edited', 'Second', 'Steer']);
  fold(splice('next-turn', 1, [], 1));
  expect(state.queue?.map(item => item.id)).toEqual(['a', 'c']);
  fold(splice('next-turn', 0, [], 1));
  expect(state.queue?.map(item => item.id)).toEqual(['c']);
  expect(state.items).toEqual([]);
});

it('does not offer a plain-text edit that would discard attachments', () => {
  const state = snapshotOf({ records: [], projections: { values: { inbox: { 'next-turn': [{ ...message('a', 'Look'), content: [{ type: 'text', text: 'Look' }, { type: 'file', name: 'report.pdf' }] }], 'next-step': [] } } } });
  expect(state.queue).toEqual([{ id: 'a', target: 'next-turn', text: 'Look\nreport.pdf', editable: false }]);
});

it('maps a consumed queue occurrence to stale instead of retrying it as a new prompt', () => {
  expect(() => bridgeValue(200, { result: { ok: false, error: { code: 'session/queue-item-not-found' } } })).toThrow(expect.objectContaining({ code: 'stale' }));
});
