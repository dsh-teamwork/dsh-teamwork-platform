import type { SessionSummary } from '@dsh-teamwork/relay-client';

export function runningStates(sessions: readonly Pick<SessionSummary, 'id' | 'status'>[]): ReadonlyMap<string, boolean> {
  return new Map(sessions.map((session) => [session.id, session.status === 'running']));
}

/** DSH's local green completion reminder, reconciled from the statuses this browser has actually observed. */
export function reconcileCompletionUnread(
  unread: ReadonlySet<string>,
  previous: ReadonlyMap<string, boolean> | null,
  sessions: readonly Pick<SessionSummary, 'id' | 'status'>[],
  opened: string,
): ReadonlySet<string> {
  const present = new Set(sessions.map((session) => session.id));
  const next = new Set([...unread].filter((id) => present.has(id)));
  if (opened) next.delete(opened);
  if (!previous) return next;
  for (const session of sessions) {
    if (session.status === 'running' || session.id === opened) next.delete(session.id);
    else if (previous.get(session.id) === true) next.add(session.id);
  }
  return next;
}

export function acknowledgeCompletion(unread: ReadonlySet<string>, sessionId: string): ReadonlySet<string> {
  if (!unread.has(sessionId)) return unread;
  const next = new Set(unread);
  next.delete(sessionId);
  return next;
}
