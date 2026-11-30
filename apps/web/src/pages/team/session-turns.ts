import type { ConversationItem } from '@dsh-teamwork/relay-client';

/** One known Turn in the loaded conversation, used by Chat's rail and Trajectory's ledger. */
export interface TurnEntry {
  turn: number;
  /** The Chat row that opens this Turn. */
  anchorId: string;
  prompt: string;
  response: string;
  ended: boolean;
  completed: boolean;
}

function anchorOf(item: ConversationItem): string {
  switch (item.kind) {
    case 'tool': return `steps-${item.id}`;
    case 'turn-end':
    case 'changes': return `work-${item.turn}`;
    default: return item.id;
  }
}

/**
 * Associates the user input before a numbered event with that Turn. Steering inputs do not replace the opening input;
 * a window that starts inside a Turn still gets a marker at its first visible process or reply row.
 */
export function turnsOf(items: readonly ConversationItem[]): TurnEntry[] {
  const turns: TurnEntry[] = [];
  const byNumber = new Map<number, TurnEntry>();
  let pendingUser: Extract<ConversationItem, { kind: 'user' }> | undefined;
  for (const item of items) {
    if (item.kind === 'user') {
      pendingUser = item;
      continue;
    }
    const number = 'turn' in item && typeof item.turn === 'number' ? item.turn : undefined;
    if (number === undefined) continue;
    let entry = byNumber.get(number);
    if (!entry) {
      entry = {
        turn: number,
        anchorId: pendingUser?.id ?? anchorOf(item),
        prompt: pendingUser?.text ?? '',
        response: '',
        ended: false,
        completed: false,
      };
      byNumber.set(number, entry);
      turns.push(entry);
    }
    if (item.kind === 'assistant' && item.text.trim()) entry.response = `${entry.response}${entry.response ? ' ' : ''}${item.text.trim()}`;
    if (item.kind === 'turn-end') {
      entry.ended = true;
      entry.completed = item.completed;
    }
    pendingUser = undefined;
  }
  return turns;
}
