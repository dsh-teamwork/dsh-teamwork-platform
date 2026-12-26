import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createOpeningFill } from '@dsh-teamwork/relay-client';

/** The session view is keyed per visit. A new conversation never stages its first sent message. */
export function useOpeningHistory(existing: boolean, ready: boolean, unavailable: boolean, earlier: number | null, read: (signal: AbortSignal) => Promise<void>) {
  const [returning] = useState(existing);
  const [opening, setOpening] = useState(existing);
  const content = useRef<HTMLElement>(null);
  const fill = useRef<ReturnType<typeof createOpeningFill> | null>(null);
  const stop = useCallback(() => fill.current?.stop(), []);
  useLayoutEffect(() => {
    if (!opening) return;
    const controller = createOpeningFill({ read, finish: () => setOpening(false) });
    fill.current = controller;
    return () => { controller.dispose(); fill.current = null; };
  }, [opening, read]);
  useLayoutEffect(() => {
    if (!opening) return;
    if (unavailable) return stop();
    const section = content.current;
    const viewport = section?.parentElement;
    if (!ready || !section || !viewport) return;
    // The real column, with its final wrapping and folded steps, but no min-height or cached rows.
    const measure = () => fill.current?.measure(section.offsetHeight, viewport.clientHeight, earlier);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [opening, ready, unavailable, earlier, stop, read]);
  return { content, staging: returning && !unavailable && (opening || !ready), stop };
}

const BOTTOM_ROOM = 32;
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function scrollTo(element: HTMLElement, top: number, smooth = false) {
  const behavior = smooth && !reducedMotion() ? 'smooth' : 'auto';
  if (typeof element.scrollTo === 'function') element.scrollTo({ top, behavior });
  else element.scrollTop = top;
}

/** Owns the conversation scrollport: tail following, Turn jumps and older-page anchoring. */
export function useConversationScroll(sessionKey: string) {
  const frame = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  const [activeTurn, setActiveTurn] = useState<number | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const follow = useRef(true);
  const prepend = useRef<{ cursor: number; height: number; anchor: Element | null; y: number } | null>(null);

  const tail = useCallback((smooth = false) => {
    const element = scroller.current;
    if (!element) return;
    follow.current = true;
    setFollowing(true);
    scrollTo(element, element.scrollHeight, smooth);
  }, []);

  useLayoutEffect(() => {
    prepend.current = null;
    setActiveTurn(null);
    tail();
  }, [sessionKey, tail]);

  const onScroll = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const atTail = element.scrollHeight - element.scrollTop - element.clientHeight <= BOTTOM_ROOM;
    follow.current = atTail;
    setFollowing(atTail);
    const anchors = [...element.querySelectorAll<HTMLElement>('[data-turn-anchor]')];
    const frameTop = element.getBoundingClientRect().top;
    const readingLine = frameTop + Math.min(element.clientHeight * 0.35, 240);
    let current: number | null = null;
    for (const anchor of anchors) {
      if (anchor.getBoundingClientRect().top > readingLine) break;
      current = Number(anchor.dataset.turnAnchor);
    }
    setActiveTurn(current);
  }, []);

  /** Reconciles growth or a completed older-page read before the browser paints it. */
  const refresh = useCallback((cursor: number | null) => {
    const element = scroller.current;
    if (!element) return;
    const earlier = prepend.current;
    if (earlier && earlier.cursor !== cursor) {
      element.scrollTop += earlier.anchor?.isConnected
        ? earlier.anchor.getBoundingClientRect().top + element.scrollTop - earlier.y
        : element.scrollHeight - earlier.height;
      prepend.current = null;
    } else if (follow.current) {
      scrollTo(element, element.scrollHeight);
    }
    if (earlier && earlier.cursor === cursor) earlier.height = element.scrollHeight;
    onScroll();
  }, [onScroll]);

  const scrollToTurn = useCallback((turn: number, smooth = true) => {
    const element = scroller.current;
    const anchor = element?.querySelector<HTMLElement>(`[data-turn-anchor="${turn}"]`);
    if (!element || !anchor) return false;
    follow.current = false;
    setFollowing(false);
    setActiveTurn(turn);
    const top = anchor.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop - 16;
    scrollTo(element, Math.max(0, top), smooth);
    return true;
  }, []);

  const older = useCallback(async (cursor: number | null, read: () => Promise<void>) => {
    const element = scroller.current;
    if (!element || loadingOlder || cursor === null) return;
    const anchor = element.querySelector('.session-chat-flow > *');
    prepend.current = { cursor, height: element.scrollHeight, anchor, y: (anchor?.getBoundingClientRect().top ?? 0) + element.scrollTop };
    setLoadingOlder(true);
    try {
      await read();
    } catch (error) {
      prepend.current = null;
      throw error;
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder]);

  return { frame, scroller, following, activeTurn, loadingOlder, tail, onScroll, refresh, scrollToTurn, older };
}
