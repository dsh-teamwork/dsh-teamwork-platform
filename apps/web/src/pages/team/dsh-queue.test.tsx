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
beforeEach(() => { container = document.body.appendChild(document.createElement('div')); root = createRoot(container); update.mockClear(); });
afterEach(() => { act(() => root.unmount()); container.remove(); });
function render(queue = [item]) { act(() => root.render(<IntlProvider locale="en" messages={messages}><QueuedMessages queue={queue} disabled={false} update={update} /></IntlProvider>)); }
async function click(label: string) {
  const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === label)!;
  await act(async () => { button.click(); });
}
it('withdraws by native occurrence identity without removing it optimistically', async () => {
  render(); await click('Withdraw');
  expect(update).toHaveBeenCalledWith('queued-1', { kind: 'remove' });
  expect(container.textContent).toContain('Follow up');
});
it('edits separately from the composer and keeps the draft if native acceptance fails', async () => {
  update.mockResolvedValueOnce(false);
  render(); await click('Edit');
  const area = document.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, 'Changed');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click('Save');
  expect(update).toHaveBeenCalledWith('queued-1', { kind: 'edit', content: [{ type: 'text', text: 'Changed' }] });
  expect(document.querySelector('textarea')?.value).toBe('Changed');
  render([]);
  expect(document.querySelector('textarea')?.value).toBe('Changed');
  expect([...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Save')?.disabled).toBe(true);
});
it('does not offer a text edit for input containing attachments', () => {
  render([{ ...item, editable: false }]);
  expect(container.textContent).not.toContain('Edit');
  expect(container.textContent).toContain('Withdraw');
});
