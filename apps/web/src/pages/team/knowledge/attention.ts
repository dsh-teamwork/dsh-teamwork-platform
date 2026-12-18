/** A decision always wins over a new mention, even after opening its document. */
import { isNew } from '@dsh-teamwork/shared/attention';

interface Proposal { documentId: string; state: string; canDecide: boolean; author: { id: string } }
interface Mention { id: string; mentionedAt?: string }
export type DocumentDots = ReadonlyMap<string, 'action' | 'info'>;

export function documentDots(me: string, proposals: readonly Proposal[], mentions: readonly Mention[], seen: string | null | undefined, opened: ReadonlySet<string>): DocumentDots {
  const dots = new Map<string, 'action' | 'info'>();
  for (const m of mentions) if (!opened.has(m.id) && isNew(m.mentionedAt, seen)) dots.set(m.id, 'info');
  for (const p of proposals) if (p.state === 'pending' && p.canDecide && p.author.id !== me && p.documentId) dots.set(p.documentId, 'action');
  return dots;
}
