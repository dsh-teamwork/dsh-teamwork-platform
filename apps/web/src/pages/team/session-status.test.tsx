// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { SessionSummary } from '@dsh-teamwork/relay-client';
import { SessionStateDot, sessionStatusState } from './session-status';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('native Session row status', () => {
  const pending = {} as SessionSummary['pending'];

  it('prioritizes waiting, running and unread completion, leaving archived and idle rows blank', () => {
    expect(sessionStatusState({ status: 'running', pending }, true, false)).toBe('warning');
    expect(sessionStatusState({ status: 'running', pending: null }, true, false)).toBe('ongoing');
    expect(sessionStatusState({ status: 'idle', pending: null }, true, false)).toBe('done');
    expect(sessionStatusState({ status: 'idle', pending: null }, false, false)).toBeNull();
    expect(sessionStatusState({ status: 'running', pending }, true, true)).toBeNull();
  });
});

describe('native StateDot geometry', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('draws the 14px ongoing track and breathing arc', () => {
    act(() => root.render(<SessionStateDot state="ongoing" label="Running" />));
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-label')).toBe('Running');
    expect(svg.getAttribute('width')).toBe('14');
    expect(svg.getAttribute('height')).toBe('14');
    expect(svg.querySelector('g')?.classList.contains('session-state-spinner-motion')).toBe(true);
    const circles = svg.querySelectorAll('circle');
    expect(circles).toHaveLength(2);
    expect(circles[0].classList.contains('session-state-spinner-track')).toBe(true);
    expect(circles[1].classList.contains('session-state-spinner-arc')).toBe(true);
    expect([...circles].every((circle) => circle.getAttribute('r') === '9.5')).toBe(true);
  });

  it('uses the native 10px cells and state names for waiting and completion', () => {
    act(() => root.render(<SessionStateDot state="warning" label="Waiting for approval" />));
    expect(container.querySelector('[role="img"]')?.getAttribute('data-state')).toBe('warning');
    expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('Waiting for approval');
    act(() => root.render(<SessionStateDot state="done" label="Completed" />));
    expect(container.querySelector('[role="img"]')?.getAttribute('data-state')).toBe('done');
    expect(container.querySelector('[role="img"]')?.classList.contains('session-state-dot')).toBe(true);
  });
});
