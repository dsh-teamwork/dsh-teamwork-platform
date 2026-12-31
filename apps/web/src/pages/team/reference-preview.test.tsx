// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { PreviewLink, ReferencePreview, useConversationKey } from './reference-preview';

import { SessionSidebar, SidebarSlotContext, useSidebarState } from './session-sidebar';

vi.mock('./reference-reader', () => ({ default: () => <div>Reader</div> }));

function Chat() {
  const [state, change] = useSidebarState(null);
  const location = useLocation();
  const key = useConversationKey();
  return <SidebarSlotContext.Provider value={{ slot: document.body, room: 1200 }}>
    <input key={key} />
    <output>{location.pathname + location.search}</output>
    <PreviewLink to="/teams/t/knowledge/a?version=4#notes" state={{ passage: { quote: 'private' } }}>A</PreviewLink>
    <PreviewLink to="/teams/t/artifacts/b?version=2">B</PreviewLink>
    <SessionSidebar state={state} change={change} canBrowse body={() => null} />
  </SidebarSlotContext.Provider>;
}

it('opens both references in one sidebar and keeps the draft when closing a tab', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const scroll = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = vi.fn();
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
    expect(document.querySelector('aside [aria-hidden=false] a')?.getAttribute('href')).toBe('/teams/t/knowledge/a?version=4#notes');
    await act(async () => host.querySelectorAll('a')[1]!.click());
    expect(document.querySelector('aside [aria-hidden=false] a')?.getAttribute('href')).toBe('/teams/t/artifacts/b?version=2');
    expect(host.querySelector('input')).toBe(draft);
    expect(document.querySelectorAll('[data-session-sidebar]')).toHaveLength(1);
    expect(document.querySelectorAll('[role=tab]')).toHaveLength(2);
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(url()).toBe('/chat?model=x');
    expect(host.querySelector('input')?.value).toBe('unsent');
    expect(document.querySelectorAll('[role=tab]')).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
    HTMLElement.prototype.scrollIntoView = scroll;
    vi.unstubAllGlobals();
  }
});
