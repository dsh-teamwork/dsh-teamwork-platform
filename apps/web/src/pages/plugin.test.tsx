// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '@/messages/en.json';

const APP = 'dshteamwork://sign-in';
const minted = vi.hoisted(() => ({ value: {} as unknown, teams: [] as unknown[] }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  api: vi.fn(async (path: string) => (path === 'teams' ? minted.teams : minted.value)),
}));
vi.mock('@/lib/session', () => ({ useSession: () => ({ session: { user: { id: 'self', email: 'me@example.test' }, appRedirect: APP }, signOut: async () => undefined }) }));

const { PluginPage } = await import('./plugin');
const { api } = await import('@/lib/api');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const challenge = 'a'.repeat(43);
const CODE = 'eyJ.the.code';

describe('the plugin page shows the code only where it is pasted', () => {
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

  async function authorize(query: string, returnTo?: { to: 'dsh' | 'app'; url: string }) {
    minted.value = { code: CODE, ...(returnTo ? { returnTo } : {}) };
    // A loopback or app return navigates away; jsdom only reports that it cannot.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await act(async () => root.render(
        <IntlProvider locale="en" messages={messages} timeZone="UTC">
          <MemoryRouter initialEntries={[`/plugin?challenge=${challenge}${query}`]}>
            <Routes><Route path="/plugin" element={<PluginPage />} /></Routes>
          </MemoryRouter>
        </IntlProvider>,
      ));
      const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Authorize')!;
      await act(async () => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    } finally {
      quiet.mockRestore();
    }
    return container.textContent ?? '';
  }

  it('shows it for a link with no return address', async () => {
    expect(await authorize('')).toContain(CODE);
  });

  it('shows none when it goes back to DSH or the CLI on loopback', async () => {
    const url = 'http://127.0.0.1:4555/callback';
    const text = await authorize(`&redirect_uri=${encodeURIComponent(url)}`, { to: 'dsh', url });
    expect(text).not.toContain(CODE);
    expect(text).toContain('You can close this page');
  });

  it('keeps it for the app, whose hand-off can fail and leave the page in place', async () => {
    expect(await authorize(`&redirect_uri=${encodeURIComponent(APP)}`, { to: 'app', url: APP })).toContain(CODE);
  });
});

describe("the CLI's sign-in, on the MCP consent card", () => {
  it('starts from read only and the listed teams, dropping a team the account is not in', async () => {
    minted.value = { code: CODE };
    minted.teams = [{ id: 't1', name: 'One' }, { id: 't2', name: 'Two' }];
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <MemoryRouter initialEntries={[`/plugin?challenge=${challenge}&client=cli&access=read&teams=t1,t9`]}>
          <Routes><Route path="/plugin" element={<PluginPage />} /></Routes>
        </MemoryRouter>
      </IntlProvider>,
    ));
    expect(container.querySelector('h1, h2')?.textContent).toBe('Connect Teamwork CLI');
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Authorize Teamwork CLI')!;
    await act(async () => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(api).toHaveBeenLastCalledWith('auth/plugin/code', { body: { challenge, client: 'cli', access: 'read', teams: ['t1'] } });
    act(() => root.unmount());
    container.remove();
    minted.teams = [];
  });
});
