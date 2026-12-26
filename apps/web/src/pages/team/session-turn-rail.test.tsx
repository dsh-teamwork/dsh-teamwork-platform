// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import messages from '@/messages/en.json';
import { TurnRail } from './session-turn-rail';

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it('offers unloaded numbered turns without mounting the entire history', async () => {
  const navigate = vi.fn();
  await act(async () => root.render(<IntlProvider locale="en" messages={messages}>
    <TurnRail turns={[]} total={10000} activeTurn={10000} onNavigate={navigate} />
  </IntlProvider>));
  expect(container.querySelectorAll('button').length).toBeLessThan(100);
  const nav = container.querySelector('nav')!;
  await act(async () => { nav.scrollTop = 0; nav.dispatchEvent(new Event('scroll')); });
  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Go to turn 1"]')!.click());
  expect(navigate).toHaveBeenCalledWith(1);
  expect(container.querySelector('form, button:not(.session-turn-mark)')).toBeNull();
  await act(async () => { nav.scrollTop = 73200; nav.dispatchEvent(new Event('scroll')); });
  const distant = container.querySelector<HTMLButtonElement>('button[aria-label="Go to turn 7321"]')!;
  await act(async () => distant.focus());
  expect(container.querySelector('[role="tooltip"]')?.textContent).toBe('Turn 7321');
  await act(async () => distant.click());
  expect(navigate).toHaveBeenLastCalledWith(7321);
});

it('fades only edges with more marks beyond them', async () => {
  await act(async () => root.render(<IntlProvider locale="en" messages={messages}>
    <TurnRail turns={[]} total={100} activeTurn={1} onNavigate={vi.fn()} />
  </IntlProvider>));
  const nav = container.querySelector('nav')!;
  Object.defineProperty(nav, 'clientHeight', { value: 200 });
  for (const [height, top, upper, lower] of [[1000, 0, 0, 24], [1000, 400, 24, 24], [1000, 800, 24, 0], [200, 0, 0, 0]]) {
    Object.defineProperty(nav, 'scrollHeight', { configurable: true, value: height });
    await act(async () => { nav.scrollTop = top; nav.dispatchEvent(new Event('scroll')); });
    expect(nav.style.getPropertyValue('--fade-top')).toBe(`${upper}px`);
    expect(nav.style.getPropertyValue('--fade-bottom')).toBe(`${lower}px`);
  }
});

it('navigates a known Turn and previews its opening exchange on hover', async () => {
  const navigate = vi.fn();
  await act(async () => root.render(
    <IntlProvider locale="en" messages={messages}>
      <TurnRail
        turns={[
          { turn: 1, anchorId: 'u1', prompt: 'First task', response: 'First answer', ended: true, completed: true },
          { turn: 2, anchorId: 'u2', prompt: 'Second task', response: 'Second answer', ended: false, completed: false },
        ]}
        activeTurn={2}
        onNavigate={navigate}
      />
    </IntlProvider>,
  ));
  const first = container.querySelector<HTMLButtonElement>('button[aria-label="Go to turn 1"]')!;
  await act(async () => { first.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
  expect(Array.from(container.querySelectorAll('[role="tooltip"] p'), p => p.textContent)).toEqual(['Turn 1', 'First task', 'First answer']);
  const second = container.querySelector<HTMLButtonElement>('button[aria-label="Go to turn 2"]')!;
  await act(async () => { second.click(); });
  expect(navigate).toHaveBeenCalledWith(2);
  expect(second.getAttribute('aria-current')).toBe('true');
});
