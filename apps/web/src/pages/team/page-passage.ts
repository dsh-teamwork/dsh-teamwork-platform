import type { Schemas } from '@/lib/api';

type Target = { teamId: string; me: string; type: 'artifact' | 'document'; id: string; version: number };

// Keep private text out of shareable URLs. History can survive an account change.
export function passageState(teamId: string, me: string, subject: Schemas['LoopSubject']) {
  const { type, id, version, anchor, quote } = subject;
  return anchor && quote ? { passage: { teamId, me, type, id, version, anchor, quote } } : null;
}

export function readPassage(state: unknown, target: Target) {
  const p = (state as { passage?: Partial<Target> & { quote?: unknown; anchor?: unknown } } | null)?.passage;
  if (!p || !target.me || !target.version || p.teamId !== target.teamId || p.me !== target.me ||
      p.type !== target.type || p.id !== target.id || p.version !== target.version ||
      typeof p.quote !== 'string' || !p.quote || typeof p.anchor !== 'string' || !p.anchor) return;
  return { type: target.type, id: target.id, version: target.version, anchor: p.anchor, quote: p.quote };
}
