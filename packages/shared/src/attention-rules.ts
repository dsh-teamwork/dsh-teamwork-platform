/** Only an action with a destination on this client may leave its module. */
export interface Fresh {
  count: number;
  through: string | null;
  seen: string | null;
  documents?: { spaceId: string; documentId: string; through: string }[];
}

export type SeenArea = 'artifactShares' | 'knowledgeMentions' | 'knowledgeEdits';

export interface TeamAttention {
  teamId: string;
  actions: { loops: number; proposals: number; joinRequests: number };
  fresh: Record<SeenArea, Fresh>;
  extensions: Record<string, number>;
}

export interface AttentionSummary {
  actions: number;
  info: number;
}

export type AttentionLevel = 'none' | 'info' | 'action';

export function attentionLevel({ actions, info }: AttentionSummary): AttentionLevel {
  return actions > 0 ? 'action' : info > 0 ? 'info' : 'none';
}

export function sectionAttention(team: TeamAttention | undefined, key: string): AttentionSummary {
  if (!team) return { actions: 0, info: 0 };
  const { actions, fresh, extensions } = team;
  switch (key) {
    case 'loops': return { actions: actions.loops, info: 0 };
    case 'members': return { actions: actions.joinRequests, info: 0 };
    case 'knowledge': return { actions: actions.proposals, info: fresh.knowledgeMentions.count + fresh.knowledgeEdits.count };
    // An edition's own count under `artifacts` (a thread waiting on the member) is an action on the open section.
    case 'artifacts': return { actions: typeof extensions.artifacts === 'number' ? extensions.artifacts : 0, info: fresh.artifactShares.count };
    default: return { actions: typeof extensions[key] === 'number' ? extensions[key] : 0, info: 0 };
  }
}

export function actionCount(team: TeamAttention | undefined, keys: readonly string[]): number {
  let count = 0;
  for (const key of new Set(keys)) count += sectionAttention(team, key).actions;
  return count;
}

/** An event without a timestamp (e.g. a team-wide share) or a mark not yet loaded is never new. */
export function isNew(at: string | undefined, seen: string | null | undefined): boolean {
  return !!at && seen !== undefined && Date.parse(at) > (seen === null ? -Infinity : Date.parse(seen));
}
