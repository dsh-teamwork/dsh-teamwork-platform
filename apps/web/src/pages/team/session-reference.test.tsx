import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IntlProvider } from 'use-intl';
import messages from '@/messages/en.json';
import { SessionMarkdown } from './session-markdown';

const read = vi.hoisted(() => vi.fn((path: string | null) => ({ data: path?.includes('/documents/')
  ? { title: 'Daily report', icon: '📊', currentVersion: 6, versions: [
    { number: 6, author: { name: 'Latest' }, createdAt: '2026-12-30T02:30:00Z' },
    { number: 5, author: { name: 'Lin' }, createdAt: '2026-12-29T02:30:00Z' },
  ], text: '# AwesomeBuilders 收录数据看板' }
  : { title: 'Shared dashboard', currentVersion: 4, versions: [{ number: 3, author: { id: 'a', name: 'Kai' }, createdAt: '2026-12-28T02:30:00Z' }] } })));
vi.mock('@/lib/use-api', () => ({ useApi: read }));

function render(text: string) {
  vi.stubGlobal('location', { origin: 'https://team.example' });
  return renderToStaticMarkup(<IntlProvider locale="en" messages={messages} timeZone="UTC">
    <MemoryRouter><SessionMarkdown teamId="t" text={text} /></MemoryRouter>
  </IntlProvider>);
}

afterEach(() => { vi.unstubAllGlobals(); read.mockClear(); });

describe('session references', () => {
  it('uses the cited version for the card and the internal document route', () => {
    const html = render('- Report\n  knowledge:doc@5#awesomebuilders-收录数据看板');
    expect(read).toHaveBeenCalledWith('teams/t/knowledge/documents/doc?version=5');
    expect(html).toContain('session-reference');
    expect(html).toContain('Daily report');
    expect(html.indexOf('📊')).toBeGreaterThan(0);
    expect(html.indexOf('📊')).toBeLessThan(html.indexOf('>Daily report<'));
    expect(html).not.toContain('lucide-book-open');
    expect(html).toContain('rounded-full');
    expect(html).toContain('Lin');
    expect(html).not.toContain('Latest');
    expect(html).toContain('2026-12-29T02:30:00Z');
    expect(html).toContain('AwesomeBuilders 收录数据看板');
    expect(html).toContain('/teams/t/knowledge/doc?version=5#' + encodeURIComponent('awesomebuilders-收录数据看板'));
    expect(html).not.toContain('_blank');
  });
  it.each(['artifact:a@3', '`artifact:a@3`', 'https://team.example/teams/t/artifacts/a?v=3', '[wrong](/teams/t/artifacts/a?version=3)'])('opens %s internally', value => {
    const html = render(value);
    expect(html).toContain('Shared dashboard');
    expect(html).toContain('Kai');
    expect(html).toContain('href="/teams/t/artifacts/a?version=3"');
    expect(html).not.toContain('_blank');
  });
  it('keeps inline links, fences, unrelated servers and teams distinct', () => {
    const html = render('See [report](/teams/t/knowledge/doc) and artifact:a.\n\n~~~\nknowledge:d@4\n~~~\n\nhttps://team.example/teams/other/artifacts/a\n\nhttps://other.example/teams/t/knowledge/doc');
    expect(html).toContain('href="/teams/t/knowledge/doc"');
    expect(html).toContain('href="/teams/t/artifacts/a"');
    expect(html).toContain('<code>knowledge:d@4');
    expect(html.match(/target="_blank"/g)).toHaveLength(2);
    expect(html).not.toContain('session-reference');
  });
});
