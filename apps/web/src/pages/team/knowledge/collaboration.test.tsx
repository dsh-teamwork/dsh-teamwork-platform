import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { DocumentBody, RelatedLoops, usePageLoops } from './collaboration';

vi.mock('../layout', () => ({ useTeam: () => ({ me: 'me' }) }));
vi.mock('@/lib/use-api', () => ({
  useResourceRefresh: vi.fn(),
  useApi: () => ({ data: { loops: ['document', 'artifact'].map(type => ({
    id: type, title: `${type} request`, owner: { id: 'me', name: 'Lee' }, state: 'pending', updatedAt: '2026-12-10T00:00:00Z',
    subject: { type, id: 'same-id', version: 2, quote: 'review this' },
  })) } }),
}));

function Rail({ type }: { type: 'document' | 'artifact' }) {
  const list = usePageLoops('team', 'same-id', type, true, type);
  return <RelatedLoops list={list} source={{ type, id: 'same-id', version: 2 }}
    placed={type === 'document' ? false : undefined} archived={type === 'artifact'} />;
}

it('keeps related requests and version links scoped to the page type and only reports a checked, missing quote', () => {
  const render = (type: 'document' | 'artifact') => renderToStaticMarkup(
    <IntlProvider locale="en" timeZone="UTC" messages={messages}><MemoryRouter><Rail type={type} /></MemoryRouter></IntlProvider>,
  );
  const document = render('document');
  const artifact = render('artifact');
  expect(document).toContain('/knowledge/same-id?version=2&amp;loop=document');
  expect(document).not.toContain('artifact request');
  expect(document).toContain('role="alert"');
  expect(document).toContain('<button');
  expect(artifact).toContain('/artifacts/same-id?version=2&amp;loop=artifact');
  expect(artifact).not.toContain('document request');
  expect(artifact).not.toContain('role="alert"');
  expect(artifact).not.toContain('<button');
});

vi.mock('@dsh-teamwork/knowledge-ui', () => ({ Outline: ({ className }: { className: string }) => <nav className={className} /> }));

it('keeps the sticky outline in the document body only while the sidebar is closed', () => {
  const headings = ['First', 'Second'].map(text => ({ text, level: 2, id: text }));
  const render = (rail: 'details' | 'related' | null) => renderToStaticMarkup(
    <DocumentBody headings={headings} version={1} rail={rail}><main /></DocumentBody>,
  );
  expect(render(null)).toMatch(/<main.*<nav class="sticky /);
  for (const tab of ['details', 'related'] as const) expect(render(tab)).not.toContain('<nav');
});
