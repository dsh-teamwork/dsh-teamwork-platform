import { Check, Goal, Pause, Pencil, Play, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRelayError } from '../../lib/relay-error';
import { useTranslations } from 'use-intl';

import {
  goalActionKind, goalActivationFor, RelayError,
  type GoalActivationSnapshot, type GoalProjection, type GoalRef, type RelayClient,
} from '@dsh-teamwork/relay-client';

export type GoalClient = Pick<RelayClient, 'editGoal' | 'pauseGoal' | 'resumeGoal' | 'clearGoal'>;

interface GoalDockProps {
  computerId: string;
  sessionId: string;
  goal: GoalProjection | null;
  activation: GoalActivationSnapshot;
  client: GoalClient;
}

function ActionButton({ label, onPress, disabled, children }: { label: string; onPress: () => void; disabled: boolean; children: ReactNode }) {
  return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onPress} className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40">{children}</button>;
}

/** DSH's native goal strip: durable phase plus exact-revision activation and CAS lifecycle actions. */
export function GoalDock({ computerId, sessionId, goal, activation, client }: GoalDockProps) {
  const t = useTranslations('team.dsh.goal');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [clearedGoalId, setClearedGoalId] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const goalId = goal?.goal.id;
  useEffect(() => {
    setEditing(false);
    setActionError(null);
    setClearedGoalId(null);
  }, [goalId]);

  const word = useRelayError();
  const wording = (error: unknown) => {
    if (error instanceof RelayError) {
      if (error.code === 'request_cancelled' || error.code === 'not_allowed' || error.code === 'team_verification_pending') return word(error, 'write');
      if (error.code === 'stale') return t('errors.stale');
      if (error.code === 'not_found') return t('errors.missing');
      if (error.code === 'invalid_request') return t('errors.invalid');
      if (error.code === 'configuration_unsupported') return t('errors.unsupported');
    }
    return t('errors.unavailable');
  };
  async function run(action: () => Promise<void>) {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    setActionError(null);
    try {
      await action();
      return true;
    } catch (error) {
      setActionError(wording(error));
      return false;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }
  function ref(): GoalRef {
    const current = goal!.goal;
    return { id: current.id, revision: current.revision };
  }
  async function save() {
    const objective = draft.trim();
    if (!objective) return;
    if (await run(() => client.editGoal(computerId, sessionId, ref(), objective))) setEditing(false);
  }

  if (goal === null || goal.goal.phase === 'complete' || goal.goal.id === clearedGoalId) return null;
  const current = goal.goal;
  const live = goalActivationFor(goal, activation);
  const label = current.phase === 'active'
    ? t(live === 'disarmed' ? 'phase.inactive' : 'phase.active')
    : t(`phase.${current.phase}`);
  const resume = goalActionKind(goal, activation) === 'resume';

  if (editing) {
    return (
      <section data-testid="goal-dock" aria-label={label} className="rounded-md border bg-card px-[5px] py-1 pl-3 text-card-foreground shadow-sm">
        <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="flex min-h-9 items-end gap-2">
          <textarea
            autoFocus aria-label={t('objective')} value={draft} disabled={pending} rows={2}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setEditing(false);
              if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void save(); }
            }}
            className="max-h-32 min-h-7 min-w-0 flex-1 resize-y rounded-md border bg-background px-2 py-1 text-[13px] leading-5"
          />
          {actionError && <span role="alert" className="min-w-0 flex-1 truncate text-xs text-destructive">{actionError}</span>}
          <div className="flex shrink-0 items-center gap-2">
            <ActionButton label={t('actions.save')} onPress={() => void save()} disabled={pending || !draft.trim()}><Check className="size-3.5" /></ActionButton>
            <ActionButton label={t('actions.cancel')} onPress={() => setEditing(false)} disabled={pending}><X className="size-3.5" /></ActionButton>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section data-testid="goal-dock" aria-label={label} title={current.phase === 'blocked' ? current.blockedReason?.message : undefined}
      className="flex min-h-9 items-center gap-2.5 rounded-md border bg-card py-1 pl-3 pr-[5px] text-card-foreground shadow-sm">
      <Goal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="shrink-0 text-[13px] leading-6 font-medium">{label}</span>
      <span className="min-w-0 flex-1 truncate text-[13px] leading-5 text-muted-foreground">{current.objective}</span>
      {actionError && <span role="alert" className="min-w-0 flex-1 truncate text-xs text-destructive">{actionError}</span>}
      <div className="flex shrink-0 items-center gap-2">
        <ActionButton label={t('actions.edit')} onPress={() => { setDraft(current.objective); setEditing(true); }} disabled={pending}><Pencil className="size-3.5" /></ActionButton>
        <button aria-label={t('actions.clear')} type="button" className="h-7 rounded-md px-1.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-40" onClick={() => void run(async () => {
          const id = current.id;
          await client.clearGoal(computerId, sessionId, ref());
          setClearedGoalId(id);
        })} disabled={pending}>{t('actions.clear')}</button>
        <ActionButton label={t(resume ? 'actions.resume' : 'actions.pause')} onPress={() => void run(() => resume
          ? client.resumeGoal(computerId, sessionId, ref()) : client.pauseGoal(computerId, sessionId, ref()))}
          disabled={pending || (!resume && live === undefined)}>
          {resume ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
        </ActionButton>
      </div>
    </section>
  );
}
