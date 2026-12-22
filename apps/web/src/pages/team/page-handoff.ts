import { useLocation, useNavigate } from 'react-router';
import { useTranslations } from 'use-intl';
import type { Schemas } from '@/lib/api';
import { useTeam } from './layout';

export type ArtifactSubject = Schemas['LoopSubject'] & { type: 'artifact'; version: number };
export type DocumentSubject = Schemas['LoopSubject'] & { type: 'document'; version: number };
type PageSubject = ArtifactSubject | DocumentSubject;

// Only an explicit action may carry a private excerpt between composers. Never use the URL.
type Handoff = { teamId: string; me: string; spaceId?: string; subject?: PageSubject; body?: string; prompt?: string };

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

export function useAskPersonal(teamId: string) {
  const { team, me } = useTeam();
  const navigate = useNavigate();
  const t = useTranslations('team.loops');
  return (source: PageSubject | { type: 'space'; id: string }, body?: string) => {
    const subject = source.type === 'space' ? undefined : source;
    const context = subject ? artifactPrompt(t, teamId, subject) : t('spaceInstruction', { id: source.id });
    const prompt = [t('prompt.team', { name: team.name, id: teamId }), context, body ?? ''].join('\n\n');
    const spaceId = source.type === 'space' ? source.id : undefined;
    navigate(`/teams/${encodeURIComponent(teamId)}/my-dsh`, { state: { teamId, me, spaceId, subject, prompt } satisfies Handoff });
  };
}
