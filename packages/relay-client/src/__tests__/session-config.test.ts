import { expect, it } from 'vitest';
import { configurationOf, defaultDirectory, directoriesOf, directoryDisplayTitle, modelDetail, presetDisplayName, sessionTeam, startableDirectories, workspaceDisplayTitle, workspaceSource } from '../session-config';
import type { SessionSummary } from '../types';

it('keeps full paths so equal folder names never select the wrong project', () => {
  expect(
    directoriesOf({
      items: [
        { cwd: '/a/site', updatedAt: 1 },
        { cwd: '/b/site', updatedAt: 3 },
        { cwd: '/a/site', updatedAt: 2 },
      ],
    }),
  ).toEqual([
    { path: '/b/site', name: 'site' },
    { path: '/a/site', name: 'site' },
  ]);
});
it('reads native model capabilities and the desktop-confirmed session selection', () => {
  const value = configurationOf(
    { items: [] },
    {
      default: { provider: 'p', model: 'm' },
      groups: [
        {
          id: 'p',
          name: 'Provider',
          models: [{ id: 'm', name: 'Coder', reasoning: { efforts: [{ id: 'high', name: 'High' }] } }],
        },
      ],
      failures: [{ name: 'Offline provider' }],
    },
    {
      presets: [],
      current: {
        sessionId: 's',
        cwd: '/work',
        agentPreset: null,
        model: { provider: 'p', model: 'm', reasoningEffort: 'high' },
        started: true,
        running: false,
      },
    },
  );
  expect(value.models[0]).toMatchObject({ provider: 'p', id: 'm', reasoning: { efforts: [{ id: 'high' }] } });
  expect(value.current?.model?.reasoningEffort).toBe('high');
  expect(value.modelFailures).toEqual(['Offline provider']);
});

it('reads the session\'s permission preset, and none from an older plugin', () => {
  const catalog = { default: { provider: 'p', model: 'm' }, groups: [] };
  const permissions = { current: 'read-only', defaultPreset: 'workspace-write', options: [{ id: 'danger-full-access', name: 'Full access', risky: true }] };
  expect(configurationOf({ items: [] }, catalog, { presets: [], current: null, permissions }).permissions).toEqual(permissions);
  expect(configurationOf({ items: [] }, catalog, { presets: [], current: null }).permissions).toBeNull();
});

it('starts a new session in the team’s default workspace, else in the folder of the latest session', () => {
  const startable = startableDirectories({ items: [{ cwd: '/a', updatedAt: 1 }, { cwd: '/b', updatedAt: 9 }] }, ['/srv/team']);
  expect(defaultDirectory(startable, { t: '/srv/team' }, 't')).toBe('/srv/team');
  expect(defaultDirectory(startable, { t: '/srv/team' })).toBe('/b');
  expect(defaultDirectory(startable, { other: '/srv/team' }, 't')).toBe('/b');
  // A default the computer does not offer is never where a session starts.
  expect(defaultDirectory(startable, { t: '/etc' }, 't')).toBe('/b');
  expect(defaultDirectory([], {}, 't')).toBeUndefined();
});

it("shows under a model's name the model it calls, never a team configuration's id", () => {
  // A team model's id is its configuration's (dsh-teamwork's teamProvider); the plugin describes it by its model.
  const team = { provider: 'teamwork-platform-t1', id: '47YLA3GOROXBO7H6VJ6FQTSAQR', name: 'DeepSeek V4 Pro' };
  expect(modelDetail({ ...team, description: 'deepseek-v4-pro' })).toBe('deepseek-v4-pro');
  expect(modelDetail({ ...team, description: 'DeepSeek V4 Pro' })).toBeUndefined();
  // An older plugin gives no description: still never the configuration's id.
  expect(modelDetail(team)).toBeUndefined();
  expect(modelDetail({ provider: 'openai', id: 'gpt-5.5', name: 'GPT-5.5' })).toBe('gpt-5.5');
  expect(modelDetail({ provider: 'deepseek', id: 'deepseek-v4-pro', name: 'deepseek-v4-pro' })).toBeUndefined();
});

it('shows native preset names for shipped ids and leaves custom names verbatim', () => {
  const name = (id: string) => `native:${id}`;
  expect(presetDisplayName({ id: 'standard', name: 'standard' }, name)).toBe('native:standard');
  expect(presetDisplayName({ id: 'cordis', name: 'cordis' }, name)).toBe('native:cordis');
  expect(presetDisplayName({ id: 'wsl-standard', name: 'WSL · Standard mode' }, name)).toBe('WSL · Standard mode');
  expect(presetDisplayName({ id: 'standard', name: 'My standard' }, name)).toBe('My standard');
});

it('localizes the native default workspace marker without changing custom titles', () => {
  expect(workspaceDisplayTitle('default-workspace', 'Default workspace')).toBe('Default workspace');
  expect(workspaceDisplayTitle('Renamed workspace', 'Default workspace')).toBe('Renamed workspace');
});

it('uses a registered workspace title before the directory leaf fallback', () => {
  const sessions = [{ directory: 'project', marks: { pinned: false, archived: false, workspace: { id: 'w', title: 'Native project', index: 0, position: 0 } } }] as SessionSummary[];
  expect(directoryDisplayTitle({ path: '/work/project', name: 'project' }, sessions, 'Default workspace')).toBe('Native project');
  expect(directoryDisplayTitle({ path: '/work/other', name: 'other' }, sessions, 'Default workspace')).toBe('other');
  expect(directoryDisplayTitle({ path: '/work/default-workspace', name: 'default-workspace' }, null, 'Default workspace')).toBe('Default workspace');
});

it('selects the current or only synced team and explains the workspace source', () => {
  expect(sessionTeam('current', { current: '/a', other: '/b' })).toBe('current');
  expect(sessionTeam('current', { other: '/b' })).toBe('other');
  expect(sessionTeam('current', { one: '/a', other: '/b' })).toBe('current');
  expect(workspaceSource('current', { current: '/a' }, '/a')).toEqual({ kind: 'team', teamId: 'current', default: '/a' });
  expect(workspaceSource('current', { current: '/a' }, '/b')).toEqual({ kind: 'chosen', teamId: 'current', default: '/a' });
  expect(workspaceSource('missing', { current: '/a' }, '/a')).toEqual({ kind: 'unsynced', teamId: 'missing' });
  expect(workspaceSource('current', {}, '/a')).toBeNull();
});
