/** Space and document indicators use the same unread items, not the capped activity feed. */
import type { Schemas } from '@/lib/api';

interface Proposal { documentId: string; state: string; canDecide: boolean; author: { id: string } }
type Fresh = Pick<Schemas['TeamAttention']['fresh'], 'knowledgeMentions' | 'knowledgeEdits'>;
export type KnowledgeSignal = 'action' | 'newMention' | 'newEdit';
export type DocumentDots = ReadonlyMap<string, KnowledgeSignal>;

export function knowledgeUpdates(fresh: Fresh | undefined, by: 'spaceId' | 'documentId') {
  const dots = new Map<string, KnowledgeSignal>();
  for (const d of fresh?.knowledgeEdits.documents ?? []) dots.set(d[by], 'newEdit');
  for (const d of fresh?.knowledgeMentions.documents ?? []) dots.set(d[by], 'newMention');
  return dots;
}

export function documentDots(me: string, proposals: readonly Proposal[], fresh?: Fresh): DocumentDots {
  const dots = knowledgeUpdates(fresh, 'documentId');
  for (const p of proposals) if (p.state === 'pending' && p.canDecide && p.author.id !== me && p.documentId) dots.set(p.documentId, 'action');
  return dots;
}
