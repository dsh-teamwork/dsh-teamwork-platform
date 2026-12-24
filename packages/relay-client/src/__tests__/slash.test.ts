import { describe, expect, it, vi } from 'vitest';
import { createDshSessions, type DshLink } from '../dsh-sessions';
import { configurationOf } from '../session-config';
import { bindSessionTeam, parseSlashInput, slashCandidates } from '../slash';

describe('slash drafts', () => {
  it.each(['', ' /teamwork find', 'explain /teamwork', '> /teamwork', '```\n/teamwork do it\n```',
    '/home/user/file', '/teamwork/path', '//server/share', '/teamwork\\file', 'message\n/teamwork'])('keeps %j literal', text => {
    expect(parseSlashInput(text)).toEqual({ kind: 'message', text });
  });

  it('distinguishes the picker, an empty skill and a task with a multiline body', () => {
    expect(parseSlashInput('/')).toEqual({ kind: 'menu' });
    expect(parseSlashInput('/teamwork  ')).toEqual({ kind: 'skill', name: 'teamwork', prompt: '' });
    expect(parseSlashInput('/teamwork\tfind it\nthen draft')).toEqual({ kind: 'skill', name: 'teamwork', prompt: 'find it\nthen draft' });
  });

  it.each(['members', 'install foo confirm', 'knowledge search words', 'session retry', 'loop\nlist',
    'continue private instructions', 'cancel', 'retry', 'retry confirm'])('offers editing %j without running it', body => {
    expect(parseSlashInput(`/teamwork  ${body}`)).toEqual({ kind: 'legacy', draft: `/teamwork ${body}` });
    expect(parseSlashInput(body, { selectedSkill: 'teamwork' })).toEqual({ kind: 'skill', name: 'teamwork', prompt: body });
  });

  it.each(['status', 'login', 'authorize secret', 'sync', 'logout', 'PIN 1234'])('keeps retired %j out of model input and migration text', body => {
    expect(parseSlashInput(`/teamwork ${body}`)).toEqual({ kind: 'legacy', draft: '/teamwork ' });
    expect(parseSlashInput(body, { selectedSkill: 'teamwork' })).toEqual({ kind: 'legacy', draft: '/teamwork ' });
  });

  it.each(['/teamwork-cli', ' /teamwork-cli login', '/teamwork-cli\ninstall foo confirm'])('blocks %j even in the skill picker', text => {
    expect(parseSlashInput(text)).toEqual({ kind: 'legacy', draft: '/teamwork ' });
    expect(parseSlashInput(text, { selectedSkill: 'teamwork' })).toEqual({ kind: 'legacy', draft: '/teamwork ' });
  });

  it('never interprets a selected skill body as another command', () => {
    expect(parseSlashInput('/stop', { selectedSkill: 'teamwork' })).toEqual({ kind: 'skill', name: 'teamwork', prompt: '/stop' });
    expect(parseSlashInput('/teamwork membership')).toMatchObject({ kind: 'skill', prompt: 'membership' });
  });

  it('matches exact names before aliases and preserves all command input whitespace', () => {
    const aliases = { compact: ['resumir', 'goal', 'model', 'teamwork'] };
    expect(parseSlashInput('/resumir\t a\nb  ', { aliases })).toEqual({ kind: 'native', name: 'compact', rawInput: '\t a\nb  ' });
    expect(parseSlashInput('/goal', { aliases })).toEqual({ kind: 'native', name: 'goal', rawInput: '' });
    expect(parseSlashInput('/model x', { aliases })).toEqual({ kind: 'action', name: 'model', rawInput: ' x' });
    expect(parseSlashInput('/teamwork', { aliases }).kind).toBe('skill');
  });

  it.each(['/teamwork+', '/teamwork-cli2', '/team', '/Goal', '/plugin', '/constructor'])('does not execute or forward %j', text => {
    expect(parseSlashInput(text)).toEqual({ kind: 'unknown', token: text.slice(1) });
  });
});

describe('slash suggestions', () => {
  const items = [{ name: 'goal', group: 'native', aliases: ['objetivo'] }, { name: 'teamwork', group: 'skill', description: 'Shared workspace' }];
  it('filters the available catalog without changing its order or metadata', () => {
    expect(slashCandidates('/', items)).toEqual(items);
    expect(slashCandidates('/TEA', items)).toEqual([items[1]]);
    expect(slashCandidates('/obj', items)).toEqual([items[0]]);
    expect(slashCandidates('/workspace', items)).toEqual([items[1]]);
    expect(slashCandidates('/compact', items)).toEqual([]);
  });
  it.each(['', ' /', '/teamwork ', '/teamwork\n', '/goal set', '/usr/bin', '//goal'])('does not offer suggestions for %j', text => {
    expect(slashCandidates(text, items)).toEqual([]);
  });
});

function sessions(call: DshLink['call']) {
  return createDshSessions({ call, open: vi.fn(), close: vi.fn() }, { locale: () => 'en', nextId: () => 'unused' });
}

describe('explicit skill and command calls', () => {
  const context = { revision: 'r', teams: [{ id: 't', name: 'Team' }], fixed: false, modelLabel: 'model', requiresDisclosure: true };
  const prompt = { teamId: 't', requestId: 'id', bindingRevision: 'r2', prompt: 'Find the plan' };
  const command = { ticket: 'one', name: 'plan', rawInput: '\t  off ' } as const;

  it('requires explicit version flags, independently of the model catalog', () => {
    const config = (flags: object) => configurationOf({ items: [] }, { default: null, groups: [] }, { presets: [], current: null, ...flags });
    expect(config({}).teamworkSkillV1).toBeUndefined();
    expect(config({ nativeCommandsV1: 'true' }).nativeCommandsV1).toBeUndefined();
    expect(config({ teamworkSkillV1: true, nativeCommandsV1: true })).toMatchObject({ teamworkSkillV1: true, nativeCommandsV1: true });
  });

  it('uses the selected revision, a single explicit invocation and no ordinary message', async () => {
    const call = vi.fn().mockResolvedValueOnce(context).mockResolvedValueOnce({ ...context, teamId: 't', revision: 'r2' })
      .mockResolvedValueOnce({ invocationId: 'i', state: 'accepted' });
    const client = sessions(call);
    expect(await client.skillContext('c', 's')).toEqual(context);
    expect(await client.selectSkillTeam('c', 's', 't', 'r')).toMatchObject({ teamId: 't', revision: 'r2' });
    expect(await client.invokeSkill('c', 's', prompt)).toEqual({ invocationId: 'i', state: 'accepted' });
    expect(call.mock.calls).toEqual([
      ['c', 'teamwork/skillContext', { request: { sessionId: 's' } }],
      ['c', 'teamwork/selectSkillTeam', { request: { sessionId: 's', teamId: 't', expectedRevision: 'r' } }],
      ['c', 'teamwork/invokeSkill', { request: { sessionId: 's', ...prompt, attachments: [] } }],
    ]);
  });

  it('keeps cross-team destinations apart from the fixed binding and supports hosts without them', async () => {
    const fixed = { ...context, fixed: true, teamId: 't' };
    const crossTeams = [{ id: 'other', name: 'Other', icon: 'tw:blue' }, { id: 'unbranded', name: 'Another', icon: null }];
    const call = vi.fn().mockResolvedValueOnce(fixed).mockResolvedValueOnce({ ...fixed, crossTeams });
    const client = sessions(call);
    expect(await client.skillContext('c', 's')).toEqual(fixed);
    expect(await client.skillContext('c', 's')).toEqual({ ...fixed, crossTeams });
  });

  it('binds a new session to its team once, and leaves one its folder already bound', async () => {
    const open = { revision: 'r', teams: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], fixed: false, modelLabel: 'p/m', requiresDisclosure: true };
    const relay = { skillContext: vi.fn(async () => open), selectSkillTeam: vi.fn(async () => ({ ...open, teamId: 'a', fixed: true })) };
    await bindSessionTeam(relay, 'c', 's', 'a');
    expect(relay.selectSkillTeam.mock.calls).toEqual([['c', 's', 'a', 'r']]);

    relay.selectSkillTeam.mockClear();
    relay.skillContext.mockResolvedValueOnce({ ...open, teams: [{ id: 'b', name: 'B' }], fixed: true });
    await bindSessionTeam(relay, 'c', 's', 'a');
    relay.skillContext.mockResolvedValueOnce({ ...open, teams: [{ id: 'b', name: 'B' }] });
    await bindSessionTeam(relay, 'c', 's', 'a');
    expect(relay.selectSkillTeam).not.toHaveBeenCalled();
  });

  it.each(['knowledge_search', 'knowledge_read', 'knowledge_tree', 'team_members', 'knowledge_create', 'artifact_create'] as const)(
    'forwards %s only to the dedicated cross-team endpoint, preserving the supplied content', async operation => {
      const input = { ...prompt, operation, prompt: operation === 'team_members' || operation === 'knowledge_tree' ? '' : '  first\nsecond  ' };
      const call = vi.fn().mockResolvedValue({ text: 'Result', privateMeta: 'not for clients' });
      expect(await sessions(call).crossTeamTask('c', 's', input)).toEqual({ text: 'Result' });
      expect(call.mock.calls).toEqual([['c', 'teamwork/crossTeamTask', { request: { sessionId: 's', ...input } }]]);
    },
  );

  it('returns confirmation for an explicit second call and never replays an uncertain write', async () => {
    const input = { ...prompt, operation: 'knowledge_create', title: 'Notes', spaceId: 'space' } as const;
    const preview = { text: 'Confirm', confirmation: 'opaque-token' };
    const call = vi.fn().mockResolvedValueOnce(preview).mockRejectedValueOnce(new Error('offline'));
    const client = sessions(call);
    expect(await client.crossTeamTask('c', 's', input)).toEqual(preview);
    expect(call).toHaveBeenCalledTimes(1);
    const confirmed = { ...input, confirmation: preview.confirmation };
    await expect(client.crossTeamTask('c', 's', confirmed)).rejects.toThrow('offline');
    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls[1]).toEqual(['c', 'teamwork/crossTeamTask', { request: { sessionId: 's', ...confirmed } }]);
  });

  it('rejects unlisted cross-team operations, session overrides, extra fields and malformed results', async () => {
    const input = { ...prompt, operation: 'team_members' } as const;
    const call = vi.fn().mockResolvedValueOnce({ text: 'Result', confirmation: true }).mockResolvedValueOnce({ confirmation: 'missing-text' });
    const client = sessions(call);
    for (const injected of [{ sessionId: 'other' }, { operation: 'knowledge_delete' }, { approved: true }, { confirmation: '' }, { spaceId: 1 }]) {
      await expect(client.crossTeamTask('c', 's', { ...input, ...injected } as typeof input)).rejects.toThrow();
    }
    expect(call).not.toHaveBeenCalled();
    await expect(client.crossTeamTask('c', 's', input)).rejects.toThrow();
    await expect(client.crossTeamTask('c', 's', input)).rejects.toThrow();
  });

  it('does not retry a skill or acquire another ticket after a lost reply', async () => {
    const call = vi.fn().mockRejectedValue(new Error('offline'));
    const client = sessions(call);
    await expect(client.invokeSkill('c', 's', prompt)).rejects.toThrow('offline');
    await expect(client.executeCommand('c', 's', command)).rejects.toThrow('offline');
    expect(call.mock.calls.map(args => args[1])).toEqual(['teamwork/invokeSkill', 'teamwork/executeCommand']);
  });

  it('reconciles the original request without submitting again', async () => {
    const call = vi.fn().mockResolvedValue({ invocationId: 'i', state: 'unknown' });
    expect(await sessions(call).skillStatus('c', 's', 'id')).toEqual({ invocationId: 'i', state: 'unknown' });
    expect(call.mock.calls).toEqual([['c', 'teamwork/skillStatus', { request: { sessionId: 's', requestId: 'id' } }]]);
  });

  it('keeps raw arguments and the ticket, rejects a mismatched result', async () => {
    const catalog = { version: 1, commands: ['plan'], ticket: 'one' };
    const call = vi.fn().mockResolvedValueOnce(catalog).mockResolvedValueOnce({ name: 'plan', kind: 'success' })
      .mockResolvedValueOnce({ name: 'compact', kind: 'success' });
    const client = sessions(call);
    expect(await client.commandCatalog('c', 's')).toEqual(catalog);
    expect(await client.executeCommand('c', 's', command)).toEqual({ name: 'plan', kind: 'success' });
    expect(call.mock.calls[1]).toEqual(['c', 'teamwork/executeCommand', { request: { sessionId: 's', ...command } }]);
    await expect(client.executeCommand('c', 's', command)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('does not send empty tasks, extra attachments, malformed arguments or another session id', async () => {
    const call = vi.fn();
    const client = sessions(call);
    const extra = { ...prompt, attachments: ['other'] };
    const wrong = { ...command, sessionId: 'other' };
    await expect(client.invokeSkill('c', 's', { ...prompt, prompt: '\t' })).rejects.toThrow();
    await expect(client.invokeSkill('c', 's', extra)).rejects.toThrow();
    await expect(client.executeCommand('c', 's', wrong)).rejects.toThrow();
    await expect(client.executeCommand('c', 's', { ...command, rawInput: 'off' })).rejects.toThrow();
    expect(call).not.toHaveBeenCalled();
  });
});
