// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { PreviewLink, ReferencePreview, useConversationKey } from './reference-preview';

vi.mock('./reference-reader', () => ({ default: () => <div>Reader</div> }));

function Chat() {
  const location = useLocation();
  const key = useConversationKey();
  return <>
    <input key={key} />
    <output>{location.pathname + location.search}</output>
    <PreviewLink to="/teams/t/knowledge/a?version=4#notes" state={{ passage: { quote: 'private' } }}>A</PreviewLink>
    <PreviewLink to="/teams/t/artifacts/b?version=2">B</PreviewLink>
  </>;
}

it('keeps the draft and session URL, replaces the preview and closes in one step', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const url = () => host.querySelector('output')!.textContent!;
  try {
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}>
      <MemoryRouter initialEntries={['/chat?model=x']}><ReferencePreview teamId="t"><Chat /></ReferencePreview></MemoryRouter>
    </IntlProvider>));
    const draft = host.querySelector('input')!;
    draft.value = 'unsent';
    await act(async () => host.querySelectorAll('a')[0]!.click());
    expect(url()).toMatch(/^\/chat\?model=x&preview=/);
    expect(url()).not.toContain('private');
    expect(host.querySelector('aside a')?.getAttribute('href')).toBe('/teams/t/knowledge/a?version=4#notes');
    await act(async () => host.querySelectorAll('a')[1]!.click());
    expect(host.querySelector('aside a')?.getAttribute('href')).toBe('/teams/t/artifacts/b?version=2');
    expect(host.querySelector('input')).toBe(draft);
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(url()).toBe('/chat?model=x');
    expect(host.querySelector('input')?.value).toBe('unsent');
    expect(host.querySelector('aside')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
