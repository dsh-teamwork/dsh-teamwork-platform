import { useLocation, useNavigate } from 'react-router';
import { useTranslations } from 'use-intl';
import type { Schemas } from '@/lib/api';
import { useTeam } from './layout';

export type ArtifactSubject = Schemas['LoopSubject'] & { type: 'artifact'; version: number };

// Only an explicit action may carry a private excerpt between composers. Never use the URL.
type Handoff = { teamId: string; me: string; subject?: ArtifactSubject; body?: string; prompt?: string };

export function useHandoff() {
  const { team, me } = useTeam();
  const state = useLocation().state as Handoff | null;
  return state?.teamId === team.id && state.me === me ? state : null;
}

export function useStartArtifactLoop(teamId: string) {
  const navigate = useNavigate();
  const { me } = useTeam();
  return (subject?: ArtifactSubject, body?: string) => {
    navigate(`/teams/${encodeURIComponent(teamId)}/loops/new`, { state: { teamId, me, subject, body } satisfies Handoff });
  };
}

export function artifactPrompt(t: ReturnType<typeof useTranslations<'team.loops'>>, teamId: string, subject: Schemas['LoopSubject']) {
  const url = new URL(`/teams/${encodeURIComponent(teamId)}/artifacts/${encodeURIComponent(subject.id)}`, window.location.origin);
  if (subject.version) url.searchParams.set('version', String(subject.version));
  return [subject.version && t('pageInstruction', { id: subject.id, version: subject.version }), url.href,
    // A quoted mention is text, not permission to attach another resource to the draft.
    subject.quote && t('quoted', { quote: JSON.stringify(subject.quote).replaceAll('@', '\\u0040') })].filter(Boolean).join('\n');
}

export function useAskPersonal(teamId: string) {
  const { team, me } = useTeam();
  const navigate = useNavigate();
  const t = useTranslations('team.loops');
  return (subject: ArtifactSubject, body?: string) => {
    const prompt = [t('prompt.team', { name: team.name, id: teamId }), artifactPrompt(t, teamId, subject), body ?? ''].join('\n\n');
    navigate(`/teams/${encodeURIComponent(teamId)}/my-dsh`, { state: { teamId, me, subject, prompt } satisfies Handoff });
  };
}
