import { describe, expect, it } from 'vitest';

import type { ConversationItem } from '@dsh-teamwork/relay-client';
import { adjacentPage, seekTurn, turnsOf, visibleAnchors } from './session-turns';

describe('conversation Turns', () => {
  it('narrows a forward read until a clipped page meets the previous window', async () => {
    const page = await adjacentPage({ before: 100, earlier: 50, items: [] }, 140, async before => ({
      earlier: before - 10, markers: [], items: [],
    }));
    expect(page).toMatchObject({ earlier: 100, before: 110 });
  });

  it('finds distant turns with bounded probes rather than replaying intervening history', async () => {
    const markers = Array.from({ length: 10000 }, (_, i) => ({ seq: i * 10 + 2, turn: i + 1, start: true }));
    for (const turn of [1, 92, 5012, 9999]) {
      let requests = 0;
      const items = await seekTurn(turn, 100000, async (before, size) => {
        requests++;
        const page = markers.filter(marker => marker.seq < before && marker.seq >= before - size);
        return { markers: page, earlier: before > size ? before - size : null,
          items: page.map(marker => ({ kind: 'turn-start', id: String(marker.seq), time: 1, turn: marker.turn })) };
      });
      expect(items?.items).toContainEqual(expect.objectContaining({ turn }));
      expect(requests).toBeLessThan(32);
    }
  });

  it('uses the visible work disclosure instead of an invisible start or folded steps', () => {
    const items: ConversationItem[] = [{ kind: 'turn-start', id: 'start', turn: 109, time: 1 }];
    expect(visibleAnchors(turnsOf(items), items, new Set(['work-109'])).get('work-109')).toBe(109);
  });

  it('keeps opening inputs, responses, anchors and completion in event order', () => {
    const items: ConversationItem[] = [
      { kind: 'user', id: 'u1', text: 'First task' },
      { kind: 'tool', id: 'call-1', name: 'read', summary: 'a.ts', status: 'done', turn: 1 },
      { kind: 'assistant', id: 'assistant-1-1', text: 'First answer', turn: 1 },
      { kind: 'turn-end', id: 'end-1', turn: 1, completed: true },
      { kind: 'user', id: 'u2', text: 'Second task' },
      { kind: 'assistant', id: 'assistant-2-1', text: 'Working', turn: 2, streaming: true },
    ];
    expect(turnsOf(items)).toEqual([
      { turn: 1, anchorId: 'u1', prompt: 'First task', response: 'First answer', ended: true, completed: true },
      { turn: 2, anchorId: 'u2', prompt: 'Second task', response: 'Working', ended: false, completed: false },
    ]);
  });

  it('anchors a window that begins inside a Turn and does not replace a prompt with steering', () => {
    const items: ConversationItem[] = [
      { kind: 'tool', id: 'call-2', name: 'bash', summary: 'pnpm test', status: 'running', turn: 4 },
      { kind: 'user', id: 'steering', text: 'Also check lint' },
      { kind: 'assistant', id: 'assistant-4-1', text: 'Checking both', turn: 4 },
    ];
    expect(turnsOf(items)).toEqual([
      { turn: 4, anchorId: 'steps-call-2', prompt: '', response: 'Checking both', ended: false, completed: false },
    ]);
  });
});
