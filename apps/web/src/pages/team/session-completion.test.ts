import { expect, it } from 'vitest';
import { acknowledgeCompletion, reconcileCompletionUnread, runningStates } from './session-completion';

const running = { id: 'one', status: 'running' as const };
const idle = { ...running, status: 'idle' as const };

it('marks only an observed background completion, then acknowledges it when opened', () => {
  expect([...reconcileCompletionUnread(new Set(), null, [idle], '')]).toEqual([]);
  const baseline = runningStates([running]);
  expect([...reconcileCompletionUnread(new Set(), baseline, [idle], '')]).toEqual(['one']);
  expect([...reconcileCompletionUnread(new Set(), baseline, [idle], 'one')]).toEqual([]);
  expect([...acknowledgeCompletion(new Set(['one']), 'one')]).toEqual([]);
});

it('clears a reminder on a new run or when its session disappears', () => {
  expect([...reconcileCompletionUnread(new Set(['one']), runningStates([idle]), [running], '')]).toEqual([]);
  expect([...reconcileCompletionUnread(new Set(['one']), runningStates([idle]), [], '')]).toEqual([]);
});
