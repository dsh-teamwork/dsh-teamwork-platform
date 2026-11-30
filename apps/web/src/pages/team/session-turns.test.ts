import { describe, expect, it } from 'vitest';

import type { ConversationItem } from '@dsh-teamwork/relay-client';
import { turnsOf } from './session-turns';

describe('conversation Turns', () => {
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
