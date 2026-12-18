// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RelayError, type GoalProjection } from '@dsh-teamwork/relay-client';
import messages from '@/messages/en.json';
import { GoalDock, type GoalClient } from './dsh-goal';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const projection = (phase: GoalProjection['goal']['phase'] = 'active'): GoalProjection => ({
  goal: {
    id: 'goal-1', revision: 3, objective: 'Ship the release', phase, maxGoalRounds: 8,
    ...(phase === 'blocked' ? { blockedReason: { code: 'needs-input', message: 'Choose a store' } } : {}),
  },
  roundsStarted: 2, createdAt: 100, updatedAt: 120,
});

describe('the web goal dock', () => {
  let container: HTMLDivElement;
  let root: Root;
  let client: GoalClient;
  beforeEach(() => {
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    client = { editGoal: vi.fn(async () => {}), pauseGoal: vi.fn(async () => {}), resumeGoal: vi.fn(async () => {}), clearGoal: vi.fn(async () => {}) };
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });
  function render(goal: GoalProjection | null, activation: Parameters<typeof GoalDock>[0]['activation'] = {}) {
    act(() => root.render(<IntlProvider locale="en" messages={messages}>
      <GoalDock computerId="c1" sessionId="s1" goal={goal} activation={activation} client={client} />
    </IntlProvider>));
  }
  async function click(label: string) {
    const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find((item) => item.getAttribute('aria-label') === label)!;
    await act(async () => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  }

  it('shows native phase labels and edit, clear, then pause or resume in order', () => {
    render(projection('blocked'));
    expect(container.querySelector('[data-testid="goal-dock"]')?.getAttribute('title')).toBe('Choose a store');
    expect(container.textContent).toContain('Blocked Goal');
    expect([...container.querySelectorAll('button')].map((button) => button.getAttribute('aria-label'))).toEqual(['Edit goal', 'Clear goal', 'Resume goal']);
    render(projection('active'));
    const pause = [...container.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === 'Pause goal')!;
    expect(pause.disabled).toBe(true);
    render(projection('active'), { id: 'goal-1', revision: 3, activation: 'armed' });
    expect([...container.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === 'Pause goal')?.disabled).toBe(false);
    render(projection('active'), { id: 'goal-1', revision: 3, activation: 'disarmed' });
    expect(container.textContent).toContain('Inactive Goal');
    expect([...container.querySelectorAll('button')].at(-1)?.getAttribute('aria-label')).toBe('Resume goal');
    render({ ...projection('complete') });
    expect(container.querySelector('[data-testid="goal-dock"]')).toBeNull();
  });

  it.each([
    [true, 'team_verification_pending'],
    [false, 'verification_check_session'],
    [undefined, 'verification_check_session'],
  ] as const)('explains a pending write according to its acknowledgement: %s', async (retryable, key) => {
    vi.mocked(client.resumeGoal).mockRejectedValueOnce(new RelayError('team_verification_pending', undefined, retryable));
    render(projection('blocked'));
    await click('Resume goal');
    expect(container.querySelector('[role=alert]')?.textContent).toBe(messages.relayErrors[key]);
    expect(client.resumeGoal).toHaveBeenCalledTimes(1);
  });

  it('edits the objective inline and sends every mutation with the current CAS ref', async () => {
    render(projection('blocked'));
    await click('Edit goal');
    const textarea = container.querySelector('textarea')!;
    expect(textarea.value).toBe('Ship the release');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(textarea, 'Ship and verify the release');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click('Save goal');
    expect(client.editGoal).toHaveBeenCalledWith('c1', 's1', { id: 'goal-1', revision: 3 }, 'Ship and verify the release');
    await click('Resume goal');
    expect(client.resumeGoal).toHaveBeenCalledWith('c1', 's1', { id: 'goal-1', revision: 3 });
    await click('Clear goal');
    expect(client.clearGoal).toHaveBeenCalledWith('c1', 's1', { id: 'goal-1', revision: 3 });
    expect(container.querySelector('[data-testid="goal-dock"]')).toBeNull();
  });
});
