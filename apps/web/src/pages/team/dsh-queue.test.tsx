// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QueuedPrompt } from '@dsh-teamwork/relay-client';
import messages from '@/messages/en.json';
import { QueuedMessages } from './dsh-session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const update = vi.fn(async () => true);
const item: QueuedPrompt = { id: 'queued-1', target: 'next-turn', text: 'Follow up', editable: true };
beforeEach(() => { container = document.body.appendChild(document.createElement('div')); root = createRoot(container); update.mockReset().mockResolvedValue(true); });
afterEach(() => { act(() => root.unmount()); container.remove(); });
function render(queue = [item], running = true) { act(() => root.render(<IntlProvider locale="en" messages={messages}><QueuedMessages queue={queue} running={running} disabled={false} update={update} /></IntlProvider>)); }
function button(label: string) { return [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.getAttribute('aria-label') === label)!; }
async function click(label: string) { await act(async () => { button(label).click(); }); }
async function type(value: string) {
  const area = container.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, value);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it('shows a single compact row without a header or repeated pending label', async () => {
  render();
  expect(container.querySelector('[aria-controls]')).toBeNull();
  expect(container.querySelector('ul')?.hidden).toBe(false);
  expect(container.querySelector('[data-queue-dock]')?.className).not.toMatch(/-mb-|border-b-0/);
  expect(container.textContent).toBe('Follow upDelete message');
  expect(container.querySelector('[aria-label="Delete message"]')?.classList.contains('text-destructive')).toBe(true);
  expect([...container.querySelectorAll('button')].map(button => button.getAttribute('aria-label'))).toEqual(['Edit message', 'Delete message', 'Steer now']);
  await click('Delete message');
  expect(update).toHaveBeenCalledWith('queued-1', { kind: 'remove' });
  expect(container.textContent).toBe('Follow upDelete message');
});
it('defaults multiple rows to a collapsed counted header and expands them on demand', async () => {
  render([item, { ...item, id: 'queued-2', text: 'Second' }]);
  const header = container.querySelector<HTMLButtonElement>('[aria-controls]')!;
  expect(header.textContent).toBe('2 queued messages');
  expect(header.getAttribute('aria-expanded')).toBe('false');
  expect(container.querySelector('ul')?.hidden).toBe(true);
  await act(async () => { header.click(); });
  expect(header.getAttribute('aria-expanded')).toBe('true');
  expect(container.querySelector('ul')?.hidden).toBe(false);
  await click('Edit message');
  expect(header.disabled).toBe(true);
  expect(container.querySelector('[role="dialog"]')).toBeNull();
});
it('edits inline, saves with Enter, and retains failed or consumed-message drafts', async () => {
  update.mockResolvedValueOnce(false);
  render(); await click('Edit message'); await type('Changed');
  const area = container.querySelector('textarea')!;
  await act(async () => { area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  expect(update).toHaveBeenCalledWith('queued-1', { kind: 'edit', content: [{ type: 'text', text: 'Changed' }] });
  expect(container.querySelector('textarea')?.value).toBe('Changed');
  expect(container.querySelector('[role="alert"]')).not.toBeNull();
  render([]);
  expect(container.querySelector('textarea')?.value).toBe('Changed');
  expect(button('Save edit').disabled).toBe(true);
  await act(async () => { container.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(container.querySelector('[data-queue-dock]')).toBeNull();
});
it('disables unsupported edits and idle steering, and moves a queued occurrence without sending another prompt', async () => {
  render([{ ...item, editable: false }], false);
  expect(button('Edit message').disabled).toBe(true);
  expect(button('Steer now').disabled).toBe(true);
  expect(button('Delete message').disabled).toBe(false);
  render(); await click('Steer now');
  expect(update).toHaveBeenCalledWith('queued-1', { kind: 'steer' });
});
it('excludes next-step input, which native DSH no longer presents as a queued next turn', () => {
  render([{ ...item, target: 'next-step' }]);
  expect(container.querySelector('[data-queue-dock]')).toBeNull();
});
