// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import messages from '@/messages/en.json';

import { confirmAction, ConfirmHost } from './confirm';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name)!;

describe('the console confirmation', () => {
  let root: Root;
  beforeEach(async () => {
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><ConfirmHost /></IntlProvider>));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = '';
  });

  it('answers yes only on its action, and asks a second question after the first', async () => {
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    await act(async () => {
      first = confirmAction('Delete the report?', { destructive: true });
      second = confirmAction('Leave the team?');
    });
    expect(document.body.textContent).toContain('Delete the report?');
    expect(document.body.textContent).not.toContain('Leave the team?');

    await act(async () => button('Confirm').click());
    await expect(first).resolves.toBe(true);
    expect(document.body.textContent).toContain('Leave the team?');

    await act(async () => button('Cancel').click());
    await expect(second).resolves.toBe(false);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('answers no when dismissed with Escape', async () => {
    let asked!: Promise<boolean>;
    await act(async () => {
      asked = confirmAction('Remove the model?', { destructive: true });
    });
    await act(async () => {
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await expect(asked).resolves.toBe(false);
  });
});
