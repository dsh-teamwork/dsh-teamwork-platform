// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RelayError, type ConversationAttachment } from '@dsh-teamwork/relay-client';
import zh from '@/messages/zh-CN.json';
import messages from '@/messages/en.json';
import { SessionAttachments } from './session-attachments';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('message attachments', () => {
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

  for (const [locale, words] of [['en', messages], ['zh-CN', zh]] as const) {
    it.each([
      [new RelayError('not_allowed'), 'not_allowed'],
      [new RelayError('team_verification_pending', undefined, true), 'team_verification_pending'],
      [new RelayError('team_verification_pending', undefined, false), 'team_verification_pending'],
      [new RelayError('team_verification_pending'), 'team_verification_pending'],
      [new RelayError('request_cancelled'), 'request_cancelled'],
      [new RelayError('stale'), 'stale'],
    ] as const)(`shows the matching ${locale} refusal and recovers on retry: %s`, async (error, key) => {
      const readAttachment = vi.fn().mockRejectedValueOnce(error).mockResolvedValue(new TextEncoder().encode('ready now'));
      await act(async () => root.render(<IntlProvider locale={locale} messages={words} timeZone="UTC">
        <SessionAttachments client={{ readAttachment }} computerId="c" sessionId="s" files={[{ kind: 'file', attachmentId: 'id', name: 'test.txt', bytes: 4 }]} />
      </IntlProvider>));
      await act(async () => container.querySelector('button')!.click());
      const alert = document.querySelector('[role=alert]')!;
      expect(alert.textContent).toContain(words.relayErrors[key]);
      await act(async () => alert.querySelector('button')!.click());
      expect(document.body.textContent).toContain('ready now');
      expect(document.querySelector('[role=alert]')).toBeNull();
    });
  }

  it('draws an uploaded image and opens a text attachment from its bytes', async () => {
    const image: ConversationAttachment = {
      kind: 'image', attachmentId: 'sha256:image', name: 'pixel.png', bytes: 3, mediaType: 'image/png', width: 1, height: 1,
    };
    const file: ConversationAttachment = { kind: 'file', attachmentId: 'sha256:file', name: 'notes.txt', bytes: 17 };
    const readAttachment = vi.fn(async (_computer: string, _session: string, attachment: ConversationAttachment) =>
      attachment.kind === 'image' ? new Uint8Array([1, 2, 3]) : new TextEncoder().encode('hello attachment'));
    await act(async () => {
      root.render(<IntlProvider locale="en" messages={messages}>
        <SessionAttachments client={{ readAttachment }} computerId="c" sessionId="s" files={[image, file]} />
      </IntlProvider>);
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(container.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AQID');
    expect(readAttachment).toHaveBeenCalledTimes(1);

    const open = [...container.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === 'Open notes.txt')!;
    await act(async () => {
      open.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(readAttachment).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('hello attachment');
    const download = [...document.body.querySelectorAll('button')].find(button => button.textContent === 'Download');
    expect(download?.disabled).toBe(false);
  });
});
