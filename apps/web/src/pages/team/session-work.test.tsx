import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';

import { rowsOf, snapshotOf, STEP_NAMES, stepLabel } from '@dsh-teamwork/relay-client';
import fixture from '../../../../../packages/relay-client/src/__tests__/fixtures/execution-records.json';
import messages from '@/messages/en.json';
import chinese from '@/messages/zh-CN.json';
import thinkingFixture from '../../../../../packages/relay-client/src/__tests__/fixtures/thinking-deliverables.json';
import { changesByTurn, SessionSteps, TurnFiles, turnTails, WorkToggle } from './session-work';

describe('session execution records', () => {
  it('names every known action in both languages without changing provider labels', () => {
    for (const words of [messages, chinese]) {
      const translate = (key: keyof typeof words.team.dsh.step) => words.team.dsh.step[key];
      for (const name of Object.keys(STEP_NAMES)) expect(stepLabel(name, translate), name).toBeTruthy();
      expect(stepLabel('create_goal', translate)).toBe(words.team.dsh.step.createGoal);
      expect(stepLabel('subagent', translate)).toBe(words.team.dsh.step.subagent);
      expect(stepLabel('Team notes', translate)).toBe('Team notes');
      expect(stepLabel('mcp__calendar__list_events', translate)).toBe('calendar · list events');
    }
  });

  it.each([
    [500, 'Completed in 1s'],
    [62999, 'Completed in 1m 2s'],
    [3600000, 'Completed in 1h 0m 0s'],
  ] as const)('uses recorded turn boundaries for %i ms', (elapsed, en) => {
    const records = fixture.records.map(({ event }) => ({ event: { ...event, time: event.type === 'turn/start' ? 1000 : 1000 + elapsed } }));
    const work = rowsOf(snapshotOf({ records }).items).find((row) => row.kind === 'work')!;
    for (const [locale, words] of [['en', messages], ['zh-CN', chinese]] as const) {
      const html = renderToStaticMarkup(
        <IntlProvider locale={locale} timeZone="UTC" messages={words}>
          <WorkToggle seconds={work.durationSeconds} open={false} onToggle={vi.fn()} />
        </IntlProvider>,
      );
      const label = html.replace(/<[^>]+>/g, '');
      if (locale === 'en') expect(label).toBe(en);
      else {
        expect(label).toContain(chinese.team.dsh.workCompleted);
        expect(label.match(/\d+/g)).toEqual(en.match(/\d+/g));
      }
    }
  });

  it('keeps a failed command in the details, not the live activity title', () => {
    const group = rowsOf(snapshotOf(fixture).items).find(row => row.kind === 'steps' && row.entries.some(entry => entry.status === 'failed'));
    if (group?.kind !== 'steps') throw new Error('Expected a failed command');
    const html = renderToStaticMarkup(
      <IntlProvider locale="en" timeZone="UTC" messages={messages}>
        <SessionSteps row={{ ...group, workId: undefined }} active />
      </IntlProvider>,
    );
    expect(html.split('</button>')[0]).not.toContain(messages.team.dsh.failed);
    expect(html).toContain('Exit code 2');
  });

  it('shows actions directly under the turn with individual details collapsed', () => {
    const rows = rowsOf(snapshotOf(fixture).items);
    const work = rows.find((row) => row.kind === 'work')!;
    const groups = rows.filter((row) => row.kind === 'steps');
    const html = renderToStaticMarkup(
      <IntlProvider locale="en" timeZone="UTC" messages={messages}>
        <WorkToggle seconds={work.durationSeconds} open onToggle={vi.fn()} />
        {groups.map((row) => <SessionSteps key={row.id} row={row} openFile={vi.fn()} />)}
      </IntlProvider>,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('Completed');
    expect(html).toContain('</button><ul');
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toContain('src/check notes.ts:120</button>');
    expect(html).toContain('report.md</button>');
    expect(html).toContain('Exit code 2');
    expect(html).toContain('Output truncated');
    expect(html).toContain('>denied<');
    // A command says what it was for in its row, and keeps the command itself folded under it.
    expect(html).toContain('Ran a command</span><span aria-hidden="true">·</span><span class="min-w-0 truncate">Run tests</span>');
    expect(html).toMatch(/<pre[^>]*>pnpm test<\/pre>/);
    // One the agent did not describe shows its command on the row instead.
    expect(html).toContain('<span class="min-w-0 truncate">pnpm lint</span>');
    // A step that went well says nothing more.
    expect(html).not.toContain('Done');
  });

  it('renders the same thinking and file sample with reasoning in a disclosure and deliverables actionable', () => {
    const rows = rowsOf(snapshotOf(thinkingFixture).items);
    const group = rows.find((row) => row.kind === 'steps')!;
    const artifact = rows.find((row) => row.kind === 'deliverable')!;
    const html = renderToStaticMarkup(
      <IntlProvider locale="en" timeZone="UTC" messages={messages}>
        <SessionSteps row={group} />
        <TurnFiles turn={1} delivered={[artifact]} openFile={vi.fn()} />
      </IntlProvider>,
    );
    expect(html).toContain('Thinking</span>');
    expect(html).toContain('<strong>test results</strong>');
    expect(html).not.toContain('Opaque provider signature');
    expect(html).toContain('Workspace check report');
    expect(html).not.toMatch(/<button[^>]* disabled=""/);
  });
});

describe('turn tails', () => {
  it("keeps each turn's latest summary of its changes", () => {
    expect(changesByTurn([
      { kind: 'changes', id: 'seq-5', turn: 1, seq: 5 },
      { kind: 'changes', id: 'seq-9', turn: 1, seq: 9 },
      { kind: 'changes', id: 'seq-7', turn: 2, seq: 7 },
    ])).toEqual(new Map([[1, 9], [2, 7]]));
  });

  const steps = (id: string, turn: number) => ({ kind: 'steps' as const, id, entries: [{ kind: 'tool' as const, id, name: 'write', summary: 'a.ts', status: 'done' as const, turn }], count: 1, status: 'done' as const });
  const delivered = (id: string, turn: number) => ({ kind: 'deliverable' as const, id, turn, file: { path: `${id}.pdf` } });

  it("puts a turn's changed and delivered files after its last row, before the next message", () => {
    const entries = turnTails([
      { kind: 'user', id: 'u1', text: 'go' },
      steps('s1', 1),
      { kind: 'assistant', id: 'a1', text: 'done' },
      delivered('d1', 1),
      delivered('d2', 1),
      { kind: 'user', id: 'u2', text: 'again' },
      steps('s2', 2),
    ], new Set([1]), new Map([[1, 40], [2, 41]]));
    expect(entries.map((e) => (e.kind === 'row' ? e.row.id : `tail${e.turn}:${e.delivered.map((d) => d.id).join(',')}:${e.changes}`)))
      .toEqual(['u1', 's1', 'a1', 'tail1:d1,d2:40', 'u2', 's2']);
  });

  it('shows what a turn changed only once it has ended', () => {
    const entries = turnTails([steps('s1', 1)], new Set(), new Map([[1, 40]]));
    expect(entries.every((e) => e.kind === 'row')).toBe(true);
  });
});
