// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setEditionSecurity } from '@/lib/edition';
import messages from '@/messages/en.json';
import { ProfilePage } from './profile';

vi.mock('@/lib/session', () => ({
  useSession: () => ({ session: { user: { id: 'u', email: 'ann@x.io', name: 'Ann', handle: 'ann', image: null } }, refresh: vi.fn() }),
}));
vi.mock('./layout', () => ({ AccountHeading: ({ title }: { title: string }) => <h1>{title}</h1> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Where() {
  const { pathname, hash } = useLocation();
  return <p data-testid="where">{pathname + hash}</p>;
}

describe('the profile page', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    setEditionSecurity(undefined);
  });

  function open(path: string) {
    act(() =>
      root.render(
        <IntlProvider locale="en" messages={messages}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/account" element={<ProfilePage />} />
              <Route path="/account/security" element={<Where />} />
            </Routes>
          </MemoryRouter>
        </IntlProvider>,
      ),
    );
  }

  it("sends an installed app's link to an edition's security section on to the security page", () => {
    setEditionSecurity({ account: () => null, authorizeApp: async () => {} });
    open('/account#passkeys');
    expect(host.querySelector('[data-testid="where"]')?.textContent).toBe('/account/security#passkeys');
  });

  it('stays on the profile without an anchor, or with no edition security', () => {
    setEditionSecurity({ account: () => null, authorizeApp: async () => {} });
    open('/account');
    expect(host.querySelector('h1')?.textContent).toBe('Profile');
    act(() => root.unmount());
    root = createRoot(host);
    setEditionSecurity(undefined);
    open('/account#passkeys');
    expect(host.querySelector('h1')?.textContent).toBe('Profile');
  });
});
