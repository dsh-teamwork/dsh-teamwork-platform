// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { TodoItem } from '@dsh-teamwork/relay-client';
import messages from '@/messages/en.json';
import { TodoPanel } from './dsh-todos';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('the session todo dock', () => {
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

  function render(todos: TodoItem[] | null) {
    act(() => root.render(
      <IntlProvider locale="en" messages={messages}>
        <TodoPanel todos={todos} />
      </IntlProvider>,
    ));
  }
  function click(button: HTMLButtonElement) {
    act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  }
  const button = () => container.querySelector<HTMLButtonElement>('button')!;
  const items = () => [...container.querySelectorAll('li')];

  it('starts collapsed, shows the native summary, and keeps its disclosure through whole-list updates', () => {
    render([
      { content: 'Read the guide', status: 'completed' },
      { content: 'Build iOS', status: 'in_progress' },
      { content: 'Build Android', status: 'in_progress' },
      { content: 'Submit both', status: 'pending' },
    ]);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('[data-testid="todo-progress"]')?.textContent).toBe('1 completed\u2002·\u20022 in progress\u2002·\u20021 pending');
    expect(items()).toHaveLength(0);

    click(button());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(items().map((item) => item.getAttribute('data-status'))).toEqual(['completed', 'in_progress', 'in_progress', 'pending']);
    expect(items().map((item) => item.textContent)).toEqual(['Read the guide', 'Build iOS', 'Build Android', 'Submit both']);
    expect(container.querySelector('[role="img"][aria-label="In progress"]')).not.toBeNull();

    render([{ content: 'Verify the release', status: 'completed' }]);
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(items().map((item) => item.textContent)).toEqual(['Verify the release']);
    expect(container.querySelector('[data-testid="todo-progress"]')?.textContent).toBe('1 completed');
    click(button());
    expect(items()).toHaveLength(0);
  });

  it('renders nothing for an absent or empty list and keeps long lists inside the dock', () => {
    render(null);
    expect(container.querySelector('[data-testid="todo-panel"]')).toBeNull();
    render([]);
    expect(container.querySelector('[data-testid="todo-panel"]')).toBeNull();
    render(Array.from({ length: 20 }, (_, index) => ({ content: `Task ${index + 1}`, status: 'pending' })));
    click(button());
    expect(container.querySelector('ul')?.className).toContain('max-h-[180px]');
    expect(items()).toHaveLength(20);
    expect(items().some((item) => item.querySelector('button'))).toBe(false);
  });
});
