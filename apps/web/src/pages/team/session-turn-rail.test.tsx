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
  const toggle = container.querySelector<HTMLButtonElement>('.session-turn-toggle')!;
  await act(async () => toggle.click());
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  container.querySelector('input')!.value = '7321';
  await act(async () => container.querySelector('form')!.requestSubmit());
  expect(navigate).toHaveBeenLastCalledWith(7321);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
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
  expect(container.querySelector('[role="tooltip"]')?.textContent).toContain('First answer');
  const second = container.querySelector<HTMLButtonElement>('button[aria-label="Go to turn 2"]')!;
  await act(async () => { second.click(); });
  expect(navigate).toHaveBeenCalledWith(2);
  expect(second.getAttribute('aria-current')).toBe('true');
});
