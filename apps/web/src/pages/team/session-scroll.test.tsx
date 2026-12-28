// @vitest-environment jsdom
import { act, createRef, useImperativeHandle } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import { captureReading, restoreReading, useConversationScroll } from './session-scroll';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function viewport(element = document.createElement('div')) {
  Object.defineProperties(element, { clientHeight: { value: 300 }, scrollHeight: { value: 1200 } });
  element.getBoundingClientRect = () => new DOMRect(0, 60, 500, 300);
  element.scrollTop = 240;
  return element;
}

function row(element: HTMLElement, id: string, y: number, height: number) {
  const item = element.appendChild(document.createElement('div'));
  item.dataset.readingId = id;
  item.getBoundingClientRect = () => new DOMRect(0, 60 + y - element.scrollTop, 500, height);
  return item;
}

describe('conversation reading position', () => {
  it('keeps a partially visible reply fixed across prepends and duplicate staged rows', () => {
    const el = viewport();
    const id = 'reply/["]';
    row(el, id, 210, 110).setAttribute('inert', '');
    row(el, 'above', 0, 240);
    const reply = row(el, id, 170, 240);
    row(el, 'next', 420, 170);
    const saved = captureReading(el);
    expect(saved).toEqual({ anchor: id, offset: -70 });
    reply.remove();
    expect(restoreReading(el, saved)).toBe(false);
    expect(el.scrollTop).toBe(240);
    row(el, id, 660, 240);
    expect(restoreReading(el, saved)).toBe(true);
    expect(el.scrollTop).toBe(730);
    expect(captureReading(el)).toEqual(saved);
  });

  it('preserves a gap, falls back to a shorter row’s start, and respects the tail threshold', () => {
    const el = viewport();
    row(el, 'one', 260, 30);
    row(el, 'two', 850, 300);
    expect(captureReading(el)).toEqual({ anchor: 'one', offset: 20 });
    expect(restoreReading(el, { anchor: 'one', offset: -100 })).toBe(true);
    expect(el.scrollTop).toBe(260);
    el.scrollTop = 867;
    expect(captureReading(el)).toEqual({ anchor: 'two', offset: -17 });
    el.scrollTop++;
    expect(captureReading(el)).toBeNull();
  });

  it('does not jump on mount and keeps refresh from following while reading history', () => {
    const api = createRef<ReturnType<typeof useConversationScroll>>();
    function Probe() {
      const { scroller, ...rest } = useConversationScroll('session');
      useImperativeHandle(api, () => ({ scroller, ...rest }));
      return <div ref={scroller} />;
    }
    const root = createRoot(document.createElement('div'));
    act(() => root.render(<Probe />));
    const scroll = api.current!;
    const el = viewport(scroll.scroller.current!);
    row(el, 'one', 450, 150);
    act(() => { scroll.restore({ anchor: 'one', offset: -10 }); });
    expect(api.current?.following).toBe(false);
    act(() => scroll.refresh(null));
    expect(el.scrollTop).toBe(460);
    act(() => { scroll.restore(null); });
    expect(api.current?.following).toBe(true);
    act(() => root.unmount());
  });
});
