import type { SessionSummary } from '@dsh-teamwork/relay-client';
import { useTranslations } from 'use-intl';

export type SessionStatusState = 'warning' | 'ongoing' | 'done' | null;

/** Native DSH's row priority: pending, running, unread completion; archived and idle stay blank. */
export function sessionStatusState(
  session: Pick<SessionSummary, 'status' | 'pending'>,
  completed: boolean,
  archived: boolean,
): SessionStatusState {
  if (archived) return null;
  if (session.pending) return 'warning';
  if (session.status === 'running') return 'ongoing';
  return completed ? 'done' : null;
}

/** The geometry and motion of native DSH's StateDot (dsh-client-ui-primitives). */
export function SessionStateDot({ state, label }: { state: Exclude<SessionStatusState, null>; label: string }) {
  if (state !== 'ongoing') return <span className="session-state-dot" data-state={state} role="img" aria-label={label} />;
  return (
    <svg className="session-state-spinner" data-state="ongoing" width={14} height={14} viewBox="0 0 24 24" role="img" aria-label={label}>
      <g className="session-state-spinner-motion">
        <circle className="session-state-spinner-track" cx={12} cy={12} r={9.5} />
        <circle className="session-state-spinner-arc" cx={12} cy={12} r={9.5} />
      </g>
    </svg>
  );
}

/** One status source for both the ordinary Session list and its search results. */
export function SessionStatus({ session, completed, archived }: { session: SessionSummary; completed: boolean; archived: boolean }) {
  const t = useTranslations('team.dsh');
  const state = sessionStatusState(session, completed, archived);
  if (!state) return null;
  const label = state === 'warning'
    ? t(session.pending?.kind === 'approval' ? 'waitingApproval' : 'waitingAnswer')
    : t(state === 'ongoing' ? 'running' : 'completed');
  return <SessionStateDot state={state} label={label} />;
}
