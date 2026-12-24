import { useLocation, useNavigate } from 'react-router';
import { useTranslations } from 'use-intl';
import type { Schemas } from '@/lib/api';
import { useAssistantRetry, useHomeAssistant } from '@/components/team/console-shell';
import { navPath } from '@/lib/edition';
import { useTeam } from './layout';

export type ArtifactSubject = Schemas['LoopSubject'] & { type: 'artifact'; version: number };
export type DocumentSubject = Schemas['LoopSubject'] & { type: 'document'; version: number };
type PageSubject = ArtifactSubject | DocumentSubject;

// Only an explicit action may carry a private excerpt between composers. Never use the URL.
type Handoff = { teamId: string; me: string; spaceId?: string; subject?: PageSubject; body?: string; question?: Question };

export function useHandoff() {
  const { team, me } = useTeam();
  const state = useLocation().state as Handoff | null;
  return state?.teamId === team.id && state.me === me ? state : null;
}

export function useStartArtifactLoop(teamId: string) {
  const navigate = useNavigate();
  const { me } = useTeam();
  return (subject?: PageSubject, body?: string) => {
    navigate(`/teams/${encodeURIComponent(teamId)}/loops/new`, { state: { teamId, me, subject, body } satisfies Handoff });
  };
}

export function subjectPath(teamId: string, subject: Schemas['LoopSubject'], loop?: string) {
  const path = `/teams/${encodeURIComponent(teamId)}/${subject.type === 'document' ? 'knowledge' : 'artifacts'}/${encodeURIComponent(subject.id)}`;
  const params = new URLSearchParams();
  if (subject.version) params.set('version', String(subject.version));
  if (loop) params.set('loop', loop);
  return path + (params.size ? `?${params}` : '');
}

export function artifactPrompt(t: ReturnType<typeof useTranslations<'team.loops'>>, teamId: string, subject: Schemas['LoopSubject']) {
  const url = new URL(subjectPath(teamId, subject), window.location.origin);
  return [subject.version && t(subject.type === 'document' ? 'documentInstruction' : 'pageInstruction', { id: subject.id, version: subject.version }), url.href,
    // A quoted mention is text, not permission to attach another resource to the draft.
    subject.quote && t('quoted', { quote: JSON.stringify(subject.quote).replaceAll('@', '\\u0040') })].filter(Boolean).join('\n');
}

export type Question = {
  source?: PageSubject | { type: 'space'; id: string };
  title: string; context: string; initial?: string; quote?: string;
  kind: 'space' | 'document' | 'artifact' | 'passage' | 'selection' | 'loop' | 'general';
  refs?: { kind: 'loop' | 'knowledge' | 'artifact'; id: string; title: string; version?: number }[];
};

export const suggestions = {
  space: ['find'], document: ['summary', 'steps'], passage: ['explain', 'example'],
  artifact: ['overview', 'changes'], selection: ['analyze'], loop: ['status'], general: [],
} as const;

export function useQuestion() {
  const { team, me } = useTeam();
  const navigate = useNavigate();
  const assistant = useHomeAssistant();
  const retry = useAssistantRetry();
  const retryLabel = useTranslations('team.overview.start')('retry');
  const t = useTranslations('team.loops');
  const open = (question: Question, source?: { subject?: PageSubject; spaceId?: string }) => {
    if (retry) return retry();
    const state: Handoff = { teamId: team.id, me, ...source, question: assistant ? { ...question, context: '' } : question };
    navigate(`/teams/${encodeURIComponent(team.id)}/${assistant ? navPath(assistant) : 'my-dsh'}`, { state });
  };
  return { open, retry, label: retry ? retryLabel : t(assistant ? 'askAssistant' : 'askPersonal'), cloud: !!assistant };
}

export function usePageAsk(teamId: string, title = '') {
  const { team } = useTeam();
  const { open, label, cloud } = useQuestion();
  const t = useTranslations('team.loops');
  const ask = (source: PageSubject | { type: 'space'; id: string }, body?: string) => {
    if (teamId !== team.id) return;
    const subject = source.type === 'space' ? undefined : source;
    const spaceId = source.type === 'space' ? source.id : undefined;
    const context = [subject ? artifactPrompt(t, teamId, subject) : [t('spaceInstruction', { id: source.id }),
      new URL(`/teams/${encodeURIComponent(teamId)}/knowledge/spaces/${encodeURIComponent(source.id)}`, window.location.origin).href].join('\n'),
      subject?.quote && subject.anchor && t('selectionLocation', { anchor: subject.anchor })].filter(Boolean).join('\n');
    open({
      title: subject ? `${title} · ${t('pageVersion', { n: subject.version })}` : title,
      source, context, initial: body, quote: subject?.quote,
      kind: subject?.quote ? subject.type === 'document' ? 'passage' : 'selection' : source.type,
      refs: subject ? [{ kind: subject.type === 'document' ? 'knowledge' : 'artifact', id: subject.id, title, version: subject.version }] : [],
    }, { spaceId, subject });
  };
  return { ask, label, cloud };
}
