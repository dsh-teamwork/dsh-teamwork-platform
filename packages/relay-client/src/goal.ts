import { z } from 'zod';

/** DSH's durable goal lifecycle; automatic-continuation activation is deliberately separate. */
export type GoalPhase = 'active' | 'paused' | 'blocked' | 'complete';
export type GoalActivation = 'armed' | 'disarmed';

export interface GoalRef {
  id: string;
  revision: number;
}

export interface GoalSnapshot extends GoalRef {
  objective: string;
  phase: GoalPhase;
  blockedReason?: { code: string; message: string };
  maxGoalRounds: number;
}

export interface GoalProjection {
  goal: GoalSnapshot;
  roundsStarted: number;
  createdAt: number;
  updatedAt: number;
}

export interface GoalView extends GoalSnapshot {
  roundsStarted: number;
  createdAt: number;
  updatedAt: number;
  activation: GoalActivation;
}

/** Process-local activation addressed to one exact durable goal revision. */
export interface GoalActivationSnapshot {
  id?: string;
  revision?: number;
  activation?: GoalActivation;
}

export const GoalRefSchema = z.object({ id: z.string().min(1), revision: z.number().int().positive() });
const GoalSnapshotSchema = GoalRefSchema.extend({
  objective: z.string().min(1),
  phase: z.enum(['active', 'paused', 'blocked', 'complete']),
  blockedReason: z.object({ code: z.string(), message: z.string() }).optional(),
  maxGoalRounds: z.number().int().positive(),
});
const GoalProjectionSchema = z.object({
  goal: GoalSnapshotSchema,
  roundsStarted: z.number().int().nonnegative(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
const GoalViewSchema = GoalSnapshotSchema.extend({
  roundsStarted: z.number().int().nonnegative(),
  createdAt: z.number(),
  updatedAt: z.number(),
  activation: z.enum(['armed', 'disarmed']),
});
const GoalChangeSchema = GoalProjectionSchema.extend({
  kind: z.literal('goal/change'),
  version: z.literal(1),
  operation: z.enum(['create', 'edit', 'pause', 'resume', 'complete', 'block']),
});
const GoalClearSchema = z.object({
  kind: z.literal('goal/change'), version: z.literal(1), operation: z.literal('clear'), cleared: GoalRefSchema,
});
const GoalActivationEventSchema = z.object({
  sessionId: z.string(),
  goal: z.object({
    id: z.string().min(1), revision: z.number().int().positive(), activation: z.enum(['armed', 'disarmed']),
  }).optional(),
});

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A native goal projection, null for no current goal, or undefined for an invalid wire value. */
export function goalProjectionOf(value: unknown): GoalProjection | null | undefined {
  if (value === null) return null;
  const parsed = GoalProjectionSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/** A live goals/get result, null for no goal, or undefined for an invalid wire value. */
export function goalViewOf(value: unknown): GoalView | null | undefined {
  if (value === undefined || value === null) return null;
  const parsed = GoalViewSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/** One durable session event's whole goal replacement, or undefined when it does not change the goal. */
export function goalEventOf(event: unknown, current: GoalProjection | null): GoalProjection | null | undefined {
  if (!isObject(event) || !isObject(event.data)) return undefined;
  if (event.type === 'goal/change') {
    if (event.data.operation === 'clear') return GoalClearSchema.safeParse(event.data).success ? null : undefined;
    const parsed = GoalChangeSchema.safeParse(event.data);
    return parsed.success ? goalProjectionOf(parsed.data) : undefined;
  }
  if (event.type !== 'user/message' || !isObject(event.data.source)) return undefined;
  const source = event.data.source;
  if (source.kind !== 'goal' || current === null || current.goal.phase !== 'active'
    || source.goalId !== current.goal.id || source.revision !== current.goal.revision
    || source.round !== current.roundsStarted + 1 || source.round > current.goal.maxGoalRounds) return undefined;
  return { ...current, roundsStarted: source.round };
}

/** Parse one forwarded goal/activation-changed payload. */
export function goalActivationEventOf(value: unknown): { sessionId: string; activation: GoalActivationSnapshot } | null {
  const parsed = GoalActivationEventSchema.safeParse(value);
  return parsed.success ? { sessionId: parsed.data.sessionId, activation: parsed.data.goal ?? {} } : null;
}

/** Activation is usable only beside the exact goal id and revision it came from. */
export function goalActivationFor(
  goal: GoalProjection | null,
  activation: GoalActivationSnapshot,
): 'armed' | 'disarmed' | undefined {
  return goal !== null && activation.id === goal.goal.id && activation.revision === goal.goal.revision
    ? activation.activation : undefined;
}

/** The native Dock's rightmost action; active goals pause until a disarmed edge asks for resume. */
export function goalActionKind(
  goal: GoalProjection | null,
  activation: GoalActivationSnapshot,
): 'pause' | 'resume' | null {
  if (goal === null || goal.goal.phase === 'complete') return null;
  return goal.goal.phase !== 'active' || goalActivationFor(goal, activation) === 'disarmed' ? 'resume' : 'pause';
}
