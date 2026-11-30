import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const BOTTOM_ROOM = 32;
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function scrollTo(element: HTMLElement, top: number, smooth = false) {
  const behavior = smooth && !reducedMotion() ? 'smooth' : 'auto';
  if (typeof element.scrollTo === 'function') element.scrollTo({ top, behavior });
  else element.scrollTop = top;
}

/** Owns the conversation scrollport: tail following, Turn jumps, prepend anchoring and the composer clearance. */
export function useConversationScroll(sessionKey: string) {
  const frame = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  const [activeTurn, setActiveTurn] = useState<number | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const follow = useRef(true);
  const prepend = useRef<{ height: number; top: number } | null>(null);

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

  useEffect(() => {
    const seat = composer.current;
    const band = frame.current;
    if (!seat || !band || typeof ResizeObserver === 'undefined') return;
    const measure = () => band.style.setProperty('--session-composer-height', `${seat.offsetHeight}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(seat);
    measure();
    return () => observer.disconnect();
  }, []);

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
  const refresh = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const earlier = prepend.current;
    if (earlier) {
      element.scrollTop = earlier.top + element.scrollHeight - earlier.height;
      prepend.current = null;
    } else if (follow.current) {
      scrollTo(element, element.scrollHeight);
    }
    onScroll();
  }, [onScroll]);

  const scrollToTurn = useCallback((turn: number) => {
    const element = scroller.current;
    const anchor = element?.querySelector<HTMLElement>(`[data-turn-anchor="${turn}"]`);
    if (!element || !anchor) return;
    follow.current = false;
    setFollowing(false);
    setActiveTurn(turn);
    const top = anchor.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop - 16;
    scrollTo(element, Math.max(0, top), true);
  }, []);

  const older = useCallback(async (read: () => Promise<void>) => {
    const element = scroller.current;
    if (!element || loadingOlder) return;
    prepend.current = { height: element.scrollHeight, top: element.scrollTop };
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

  return { frame, scroller, composer, following, activeTurn, loadingOlder, tail, onScroll, refresh, scrollToTurn, older };
}
