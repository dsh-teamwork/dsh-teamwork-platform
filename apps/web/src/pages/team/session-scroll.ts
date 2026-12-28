import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createOpeningFill } from '@dsh-teamwork/relay-client';

/** The session view is keyed per visit. A new conversation never stages its first sent message. */
export function useOpeningHistory(existing: boolean, ready: boolean, unavailable: boolean, earlier: number | null, read: (signal: AbortSignal) => Promise<void>, resume: { current: ReadingPosition | undefined }) {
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
    const measure = () => {
      // The same two-page/time budget applies when the reading anchor predates the snapshot.
      const target = resume.current?.anchor;
      const missing = target && !Array.from(section.querySelectorAll<HTMLElement>('[data-reading-id]')).some(row => row.dataset.readingId === target);
      fill.current?.measure(missing ? 0 : section.offsetHeight, viewport.clientHeight, earlier);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [opening, ready, unavailable, earlier, stop, read, resume]);
  return { content, staging: returning && !unavailable && (opening || !ready), stop };
}

const BOTTOM_ROOM = 32;
const atBottom = (element: HTMLElement) => element.scrollHeight - element.scrollTop - element.clientHeight <= BOTTOM_ROOM;
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function scrollTo(element: HTMLElement, top: number, smooth = false) {
  const behavior = smooth && !reducedMotion() ? 'smooth' : 'auto';
  if (typeof element.scrollTo === 'function') element.scrollTo({ top, behavior });
  else element.scrollTop = top;
}

/** Signed distance from the viewport top to the first visible message. Null follows new replies. */
export type ReadingPosition = { anchor: string; offset: number } | null;

export function captureReading(element: HTMLElement): ReadingPosition {
  if (atBottom(element)) return null;
  const top = element.getBoundingClientRect().top;
  for (const row of element.querySelectorAll<HTMLElement>('[data-reading-id]')) {
    const anchor = row.dataset.readingId;
    if (!anchor || row.closest('[inert], [hidden]')) continue;
    const rect = row.getBoundingClientRect();
    if (rect.height && rect.bottom > top && rect.top < top + element.clientHeight) return { anchor, offset: rect.top - top };
  }
  return null;
}

/** A missing row can arrive with the next page. Leave the viewport untouched until then. */
export function restoreReading(element: HTMLElement, position: ReadingPosition): boolean {
  if (!position) {
    scrollTo(element, element.scrollHeight);
    return true;
  }
  if (!Number.isFinite(position.offset)) return false;
  for (const row of element.querySelectorAll<HTMLElement>('[data-reading-id]')) {
    if (row.dataset.readingId !== position.anchor || row.closest('[inert], [hidden]')) continue;
    const rect = row.getBoundingClientRect();
    if (!rect.height) continue;
    // A long reply may have shrunk after a reflow or a disclosure closing.
    const offset = position.offset <= -rect.height || position.offset >= element.clientHeight ? 0 : position.offset;
    scrollTo(element, Math.max(0, element.scrollTop + rect.top - element.getBoundingClientRect().top - offset));
    return true;
  }
  return false;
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
    // The first layout's restore or refresh owns the scroll, not both.
    follow.current = true;
    setFollowing(true);
  }, [sessionKey]);

  const onScroll = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const atTail = atBottom(element);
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

  const restore = useCallback((position: ReadingPosition) => {
    const element = scroller.current;
    if (!element || !restoreReading(element, position)) return false;
    prepend.current = null;
    onScroll();
    return true;
  }, [onScroll]);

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

  return { frame, scroller, following, activeTurn, loadingOlder, tail, restore, onScroll, refresh, scrollToTurn, older };
}
