import { describe, expect, it } from 'vitest';

import { applyChange, eventsOf, snapshotOf } from '../dsh';
import {
  goalActionKind, goalActivationEventOf, goalActivationFor, goalEventOf, goalViewOf,
  type GoalProjection, type GoalSnapshot,
} from '../goal';
import { EMPTY_SESSION } from '../session';

const snapshot: GoalSnapshot = {
  id: 'goal-1', revision: 1, objective: 'Ship the release', phase: 'active', maxGoalRounds: 8,
};
const projected: GoalProjection = { goal: snapshot, roundsStarted: 0, createdAt: 100, updatedAt: 100 };
const change = (value: GoalProjection, operation: string) => ({
  type: 'goal/change', seq: 10,
  data: { kind: 'goal/change', version: 1, operation, ...value },
});

describe('the native goal projection', () => {
  it('reads the opening baseline and folds mutations, admitted rounds and clear tombstones', () => {
    let state = snapshotOf({ records: [], projections: { values: { goal: projected } } });
    expect(state.goal).toEqual(projected);
    expect(state.goalActivation).toEqual({});
    state = applyChange(state, { type: 'goal-activation', activation: { id: 'goal-1', revision: 1, activation: 'armed' } });

    const edited: GoalProjection = {
      ...projected, goal: { ...snapshot, revision: 2, objective: 'Ship and verify the release' }, updatedAt: 110,
    };
    for (const next of eventsOf(change(edited, 'edit'), state)) state = applyChange(state, next);
    expect(state.goal).toEqual(edited);
    // A new revision invalidates the old process-local activation until its edge or read arrives.
    expect(state.goalActivation).toEqual({});
    state = applyChange(state, { type: 'goal-activation', activation: { id: 'goal-1', revision: 2, activation: 'armed' } });

    const round = {
      type: 'user/message', seq: 11,
      data: { source: { kind: 'goal', goalId: 'goal-1', revision: 2, round: 1 }, content: [] },
    };
    for (const next of eventsOf(round, state)) state = applyChange(state, next);
    expect(state.goal?.roundsStarted).toBe(1);
    expect(state.goalActivation.activation).toBe('armed');
    expect(eventsOf(round, state)).toEqual([]);

    const blocked: GoalProjection = {
      ...state.goal!, goal: { ...state.goal!.goal, revision: 3, phase: 'blocked', blockedReason: { code: 'needs-input', message: 'Choose a store' } }, updatedAt: 120,
    };
    for (const next of eventsOf(change(blocked, 'block'), state)) state = applyChange(state, next);
    expect(goalActionKind(state.goal, state.goalActivation)).toBe('resume');
    for (const next of eventsOf({
      type: 'goal/change', seq: 12,
      data: { kind: 'goal/change', version: 1, operation: 'clear', cleared: { id: 'goal-1', revision: 4 }, clearedAt: 130 },
    }, state)) state = applyChange(state, next);
    expect(state.goal).toBeNull();
    expect(state.goalActivation).toEqual({});
  });

  it('uses activation only beside its exact goal id and revision', () => {
    expect(goalActivationFor(projected, { id: 'goal-1', revision: 1, activation: 'disarmed' })).toBe('disarmed');
    expect(goalActivationFor(projected, { id: 'goal-1', revision: 2, activation: 'armed' })).toBeUndefined();
    expect(goalActionKind(projected, {})).toBe('pause');
    expect(goalActionKind(projected, { id: 'goal-1', revision: 1, activation: 'disarmed' })).toBe('resume');
    expect(goalActionKind({ ...projected, goal: { ...snapshot, phase: 'paused' } }, {})).toBe('resume');
    expect(goalActionKind({ ...projected, goal: { ...snapshot, phase: 'complete' } }, {})).toBeNull();
  });

  it('reads live goal views and forwarded activation events without accepting malformed values', () => {
    expect(goalViewOf(undefined)).toBeNull();
    expect(goalViewOf({ ...snapshot, roundsStarted: 2, createdAt: 100, updatedAt: 120, activation: 'armed' })).toMatchObject({ id: 'goal-1', activation: 'armed' });
    expect(goalViewOf({ id: 'goal-1' })).toBeUndefined();
    expect(goalActivationEventOf({ sessionId: 's1', goal: { id: 'goal-1', revision: 1, activation: 'disarmed' } })).toEqual({
      sessionId: 's1', activation: { id: 'goal-1', revision: 1, activation: 'disarmed' },
    });
    expect(goalActivationEventOf({ sessionId: 's1' })).toEqual({ sessionId: 's1', activation: {} });
    expect(goalActivationEventOf({ sessionId: 1 })).toBeNull();
    expect(goalEventOf({ type: 'goal/change', data: { operation: 'clear' } }, projected)).toBeUndefined();
    expect(EMPTY_SESSION.goal).toBeNull();
  });
});
