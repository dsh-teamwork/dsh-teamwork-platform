// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Schemas, Team } from '@/lib/api';
import messages from '@/messages/en.json';
import type { KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { KnowledgeTreePanel } from './tree';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const team: Team = {
  id: 'team', name: 'Team', icon: null, role: 'admin', members: [], edition: 'community', access: 'write',
  capabilities: { knowledge: true, artifacts: true, loops: true, artifactState: false, assistant: false, webSearch: false, cloudDsh: false },
};
const tree = {
  canCreateSpace: false,
  spaces: [{ id: 'sp1', name: 'Handbook', reading: 'team', canEdit: true, canManage: true, description: '', templatesFolderId: '', ownerId: 'u2', edits: 'direct', folders: [], documents: [{ id: 'd1', folderId: '', title: 'Runbook', icon: '', currentVersion: 1, updatedAt: new Date().toISOString(), updatedBy: { id: 'u2', name: 'Lee', handle: 'lee', image: null } }] }],
} as KnowledgeTree;
const deleted = [{
  id: 'gone', title: 'Deleted runbook', spaceId: 'sp1', folderId: '',
  deletedBy: { id: 'u2', name: 'Lee', handle: 'lee', image: null }, deletedAt: new Date().toISOString(),
}] as Schemas['KnowledgeDeleted'][];

function Harness({ canManage = true }: { canManage?: boolean }) {
  const location = useLocation();
  const deletedView = location.pathname.endsWith('/deleted');
  const spaceId = deletedView ? '' : location.pathname.match(/\/spaces\/([^/]+)/)?.[1] ?? '';
  return (
    <>
      <KnowledgeTreePanel
        team={team}
        tree={{ ...tree, spaces: tree.spaces.map(space => ({ ...space, canManage })) }}
        reload={async () => {}}
        spaceId={spaceId}
        openId=""
        open={deletedView ? 'deleted' : ''}
        attention={new Map([['d1', 'action']])}
        deleted={deleted}
      />
      {deletedView && <div id="knowledge-deleted-gone">The deleted document's card</div>}
    </>
  );
}

describe('the knowledge tree view options', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.body.querySelectorAll('[data-radix-portal]').forEach((portal) => portal.remove());
    vi.restoreAllMocks();
  });

  async function click(element: Element) {
    await act(async () => {
      element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
      element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
  }
  async function input(element: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  const viewOptions = async () => click(document.querySelector('[aria-label="View options"]')!);
  const choices = () => [...document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
  const treeLabel = () => container.querySelector('span.mr-auto')?.textContent;

  it.each([false, true])('separates organizing documents from managing the space (manager: %s)', async canManage => {
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter initialEntries={['/teams/team/knowledge/spaces/sp1']}><Harness canManage={canManage} /></MemoryRouter>
      </IntlProvider>,
    ));
    expect(container.textContent).toContain(messages.team.knowledge.newDocument);
    expect(!!container.querySelector(`[aria-label="${messages.team.knowledge.spaceSettings}"]`)).toBe(canManage);
  });

  it('filters documents and deleted entries while retaining the current space and locating deleted cards', async () => {
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter initialEntries={['/teams/team/knowledge/spaces/sp1']}><Harness /></MemoryRouter>
      </IntlProvider>,
    ));
    expect(container.querySelector('a[aria-label="Archived"]')).toBeNull();
    expect(container.querySelector('a[aria-label="Proposals"]')).toBeNull();
    expect(container.querySelector('a[aria-label="Mentions"]')).toBeNull();
    expect(container.querySelector('[aria-label="Proposal to review"]')).not.toBeNull();
    expect(treeLabel()).toBe('Documents');
    expect(container.querySelector('[aria-label="View options"]')?.textContent).toBe('');

    await viewOptions();
    expect(choices().map((choice) => [choice.textContent, choice.getAttribute('aria-checked')])).toEqual([
      ['Documents', 'true'], ['Archived', 'false'],
    ]);
    await click(choices()[1]);
    expect(treeLabel()).toBe('Archived');
    expect(container.querySelector('[aria-label="View options"]')?.textContent).toBe('1');
    expect(container.querySelector('h1')?.textContent).toBe('Handbook');
    expect(container.querySelector('section[aria-label="Archived"]')?.textContent).toContain('Deleted runbook');

    await click(container.querySelector('[aria-label="Find a document by title"]')!);
    const find = container.querySelector<HTMLInputElement>('input[aria-label="Find a document by title"]')!;
    await input(find, 'no match');
    expect(container.querySelector('section[aria-label="Archived"]')?.textContent).not.toContain('Deleted runbook');
    await input(find, 'runbook');
    expect(container.querySelector('section[aria-label="Archived"]')?.textContent).toContain('Deleted runbook');
    await click([...container.querySelectorAll<HTMLButtonElement>('section[aria-label="Archived"] button')].find((button) => button.textContent === 'Deleted runbook')!);
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });

    await click(container.querySelector('[aria-label="Clear"]')!);
    await viewOptions();
    expect(choices()[1].getAttribute('aria-checked')).toBe('true');
    await click(choices()[0]);
    expect(treeLabel()).toBe('Documents');
    expect(container.querySelector('[aria-label="View options"]')?.textContent).toBe('');
    expect(container.querySelector('h1')?.textContent).toBe('Handbook');
  });
});
