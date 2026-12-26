import { useCallback, useEffect, useMemo, useState } from 'react';
import { RelayError, type ConversationItem, type RelayClient } from '@dsh-teamwork/relay-client';

/** One known Turn in the loaded conversation, used by Chat's navigation rail. */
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

/** A partial page can start with an invisible turn/start or an already folded process. */
export function visibleAnchors(turns: TurnEntry[], items: readonly ConversationItem[], visible: Set<string>) {
  const anchors = new Map<string, number>();
  const missing = new Set<number>();
  for (const { anchorId, turn } of turns) {
    if (visible.has(anchorId)) anchors.set(anchorId, turn);
    else missing.add(turn);
  }
  for (const item of items) {
    if (!('turn' in item) || item.turn === undefined || !missing.has(item.turn)) continue;
    const id = [`work-${item.turn}`, anchorOf(item), `steps-reasoning-${item.id}`].find(key => visible.has(key));
    if (id) {
      anchors.set(id, item.turn);
      missing.delete(item.turn);
    }
  }
  return anchors;
}

type IndexPage = Awaited<ReturnType<NonNullable<RelayClient['turnIndex']>>>;
type Summary = IndexPage['items'][number];
type Page = Awaited<ReturnType<NonNullable<RelayClient['historyPage']>>>;
export type HistoryWindow = Pick<Page, 'items' | 'earlier'> & { before: number; hasLater?: boolean; target?: { turn: number; id: string } };

/** Per-visit cache: hover and click share reads, and only a few directory pages survive. */
function directoryCache(client: Pick<RelayClient, 'turnIndex' | 'sessionWindow'>, computer: string, id: string) {
    const pending = new Map<number, Promise<IndexPage>>();
    const entries = new Map<number, Summary>();
    let unsupported = false;
    async function load(turn: number) {
      if (!client.turnIndex || !client.sessionWindow || !id || unsupported) return;
      if (turn && entries.has(turn)) return entries.get(turn);
      const start = turn ? Math.floor((turn - 1) / 50) * 50 + 1 : 0;
      let request = pending.get(start);
      if (!request) {
        request = client.turnIndex(computer, id, start).finally(() => pending.delete(start));
        pending.set(start, request);
      }
      try {
        const page = await request;
        for (const item of page.items) {
          entries.delete(item.turn);
          entries.set(item.turn, item);
        }
        while (entries.size > 200) entries.delete(entries.keys().next().value!);
        return turn ? entries.get(turn) : page.totalTurns;
      } catch (error) {
        if (error instanceof RelayError && error.code === 'configuration_unsupported') unsupported = true;
        else throw error;
      }
    }
    return { entries, load };
}

export function useTurnDirectory(client: Pick<RelayClient, 'turnIndex' | 'sessionWindow'>, computer: string, id: string, ready: boolean, latest?: number) {
  const cache = useMemo(() => directoryCache(client, computer, id), [client, computer, id]);
  const [snapshot, setSnapshot] = useState<{ cache: typeof cache; total: number; entries: Map<number, Summary> }>();
  useEffect(() => {
    if (!ready) return;
    let current = true;
    // Give initial rendering and history fill priority. Brief visits never start a scan.
    const timer = setTimeout(() => {
      void cache.load(0).then(total => {
        if (current && typeof total === 'number') setSnapshot({ cache, total, entries: new Map(cache.entries) });
      }, () => { /* Keep page navigation available if discovery fails. */ });
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [cache, ready, latest]);
  const resolve = useCallback(async (turn: number) => {
    const item = await cache.load(turn);
    if (!item || typeof item === 'number') return;
    setSnapshot(previous => previous?.cache === cache && previous.entries.get(turn) !== item
      ? { ...previous, entries: new Map(cache.entries) } : previous);
    return item;
  }, [cache]);
  const current = ready && snapshot?.cache === cache ? snapshot : undefined;
  return { total: current?.total, entries: current?.entries, resolve };
}

/** Old bridges may discard the first records of a large frame. Never step over that gap. */
export async function adjacentPage(current: HistoryWindow, before: number, read: (cursor: number, size: number) => Promise<Page>) {
  for (;;) {
    const page = await read(before, 50);
    if (before <= current.before || page.earlier === null || page.earlier <= current.before) return { ...page, before };
    if (before - current.before <= 1) return null;
    before = current.before + Math.floor((before - current.before) / 2);
  }
}

/** Search the ordered event sequence without prepending intervening pages to the live subscription. */
export async function seekTurn(turn: number, earlier: number, read: (before: number, size: number) => Promise<Page>) {
  let low = 0;
  let high = earlier + 1;
  while (low < high) {
    const before = high - low <= 32 ? high : Math.floor((low + high) / 2);
    let page = await read(before, before === high ? 50 : 6);
    if (!page.markers.length && before !== high) page = await read(before, 50);
    const opening = page.markers.find(marker => marker.turn === turn && marker.start);
    if (opening) {
      // Leave room on both sides of the prompt; a bridge may trim very large pages.
      const end = Math.min(earlier + 1, opening.seq + 16);
      const window = await read(end, 50);
      if (window.markers.some(marker => marker.start && marker.turn === turn)) return { ...window, before: end };
      return { ...await read(opening.seq + 1, 50), before: opening.seq + 1 };
    }
    const upper = page.markers.find(marker => marker.turn >= turn);
    if (upper) {
      if (upper.seq >= high) break;
      high = upper.seq;
    } else if (page.markers.length || page.earlier === null) low = before;
    else break;
  }
  return null;
}
