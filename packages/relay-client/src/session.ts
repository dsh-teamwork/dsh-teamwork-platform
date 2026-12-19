import { applyChange, settleTool, toolArtifact } from './dsh';
import type { ConversationItem, SessionEvent, SessionState } from './types';

export const EMPTY_SESSION: SessionState = { status: 'idle', items: [], pending: null, todos: null, goal: null, goalActivation: {}, closed: null, earlier: null };

export const OPENING_WINDOW = { minMessages: 20, minTurns: 2 } as const;

/** Measure the staged timeline after each render. A new cursor, not RPC completion, means a page landed. */
export function createOpeningFill({ read, finish }: {
  read(signal: AbortSignal): Promise<void>;
  finish(): void;
}) {
  const controller = new AbortController();
  const { signal } = controller;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cursor: number | undefined;
  let pages = 0;

  function dispose() {
    clearTimeout(timer);
    controller.abort();
  }
  function stop() {
    if (signal.aborted) return;
    dispose();
    finish();
  }
  async function load() {
    try { await read(signal); }
    catch { stop(); } // The snapshot remains readable; manual history still reports errors.
  }
  function measure(contentHeight: number, viewportHeight: number, earlier: number | null) {
    if (signal.aborted) return;
    if (earlier === null || (viewportHeight > 0 && contentHeight >= viewportHeight)) return stop();
    if (viewportHeight <= 0 || earlier === cursor) return;
    if (pages === 2 || (cursor !== undefined && earlier > cursor)) return stop();
    if (!pages) timer = setTimeout(stop, 800);
    pages++;
    cursor = earlier;
    void load();
  }
  return { measure, stop, dispose };
}

/** Folds one `follow` event into the state a session screen draws. Pure, so a reducer can use it. */
export function applySessionEvent(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case 'snapshot':
      return event.state;
    case 'pending':
      return { ...state, pending: event.pending };
    case 'closed':
      return { ...state, closed: event.reason, closedRetryable: event.retryable };
    case 'older': {
      const shown = new Set(state.items.map((item) => item.id));
      const earlier = event.items.filter((item) => !shown.has(item.id));
      const calls = new Map(earlier.flatMap((item, index) => item.kind === 'tool' ? [[item.id, index] as const] : []));
      const current = state.items.flatMap<ConversationItem>((item) => {
        if (item.kind !== 'tool-result') return [item];
        const index = calls.get(item.callId);
        const call = index === undefined ? undefined : earlier[index];
        if (index === undefined || call?.kind !== 'tool') return [item];
        const settled = settleTool(call, item.result);
        earlier[index] = settled;
        const artifact = toolArtifact(settled, item.result);
        return artifact ? [artifact] : [];
      });
      return { ...state, items: [...earlier, ...current], earlier: event.earlier };
    }
    default:
      return applyChange(state, event);
  }
}
