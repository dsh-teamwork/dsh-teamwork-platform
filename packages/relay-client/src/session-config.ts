/** Desktop-owned session configuration. Paths and native ids are preserved exactly. */
import { UploadLimitsSchema } from './uploads';
import { z } from 'zod';
import { directoryName } from './dsh';
import type { SessionSummary } from './types';

export const ModelSelectionSchema = z.object({
  provider: z.string(),
  model: z.string(),
  reasoningEffort: z.string().optional(),
});
export type ModelSelection = z.infer<typeof ModelSelectionSchema>;
export interface SessionOptions {
  cwd?: string;
  /** A native Workspace registry id; when present, Session creation uses it instead of cwd or a team default. */
  workspaceId?: string;
  /**
   * The team a new session is started for: it lands in that team's default workspace on the computer
   * (`teamDirectories`) unless `cwd` names another folder.
   */
  teamId?: string;
  agentPreset?: string;
  model?: ModelSelection;
  /** A permission preset other than DSH's default (`SessionConfiguration.permissions`), applied once the session exists. */
  permission?: string;
}
const PresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  isDefault: z.boolean(),
  blocked: z.string().nullable(),
});
const ModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  reasoning: z
    .object({ efforts: z.array(z.object({ id: z.string(), name: z.string() })), defaultEffort: z.string().optional() })
    .optional(),
});
const CatalogSchema = z.object({
  default: ModelSelectionSchema.nullable(),
  groups: z.array(z.object({ id: z.string(), name: z.string(), models: ModelSchema.array() })),
  failures: z.array(z.object({ name: z.string() })).default([]),
});
const ConfigurationSchema = z.object({
  teamworkSkillV1: z.literal(true).optional().catch(undefined),
  nativeCommandsV1: z.literal(true).optional().catch(undefined),
  uploads: UploadLimitsSchema.nullish().catch(null),
  presets: PresetSchema.array(),
  /** Where the computer lets a session start: where DSH was started, then its workspaces. Older plugins send none. */
  directories: z.string().array().default([]),
  /** Each team's default workspace on the computer, by team id, always one of `directories`. Older plugins send none. */
  teamDirectories: z.record(z.string(), z.string()).default({}),
  /** Additional authorized team-only folders, never defaults or evidence of a session's team. */
  dedicatedDirectories: z.record(z.string(), z.string()).optional(),
  /**
   * DSH's permission presets (read-only, workspace write, full access…), the session's current one and the default
   * (the plugin's `src/phone-permission.ts`). A `risky` one leaves the workspace's sandbox or skips approval, and a
   * client confirms it once. Null where DSH composes no presets, or from an older plugin.
   */
  permissions: z
    .object({
      current: z.string().nullable(),
      defaultPreset: z.string(),
      fullAccessOffer: z.object({ callId: z.string().min(1), id: z.string().min(1), preset: z.literal('danger-full-access') }).optional(),
      options: z.array(z.object({ id: z.string(), name: z.string(), description: z.string().optional(), risky: z.boolean() })),
    })
    .nullable()
    .default(null),
  /** Whether the plugin lets a session's files be browsed, read only (`listFiles`, `searchFiles`, `readFile`); an older one does not say. */
  files: z.boolean().default(false),
  current: z
    .object({
      sessionId: z.string(),
      cwd: z.string(),
      agentPreset: z.string().nullable(),
      model: ModelSelectionSchema.nullable(),
      started: z.boolean(),
      running: z.boolean(),
    })
    .nullable(),
});

/** The ownership decision only needs the configuration reply, not the model catalog or session inventory. */
const DirectoryScopeSchema = ConfigurationSchema.pick({teamDirectories:true,dedicatedDirectories:true});
export type DirectoryScope = z.infer<typeof DirectoryScopeSchema>;
export const directoryScopeOf = (reply: unknown): DirectoryScope => DirectoryScopeSchema.parse(reply);
export type WorkspaceScope = DirectoryScope & Pick<SessionConfiguration, 'current'>;
export const workspaceScopeOf = (reply: unknown): WorkspaceScope => ConfigurationSchema.pick({teamDirectories:true,dedicatedDirectories:true,current:true}).parse(reply);

/** Compare only exact paths. A shared default remains available to each of its owners. */
export function otherWorkspaceTeams(path: string | undefined, scope: DirectoryScope, teamId: string): string[] {
  if (!path) return [];
  const owners = new Set<string>();
  for (const assignments of [scope.teamDirectories, scope.dedicatedDirectories ?? {}]) {
    for (const [id, folder] of Object.entries(assignments)) if (folder === path) owners.add(id);
  }
  return owners.has(teamId) ? [] : [...owners];
}

export function directoriesOf(value: unknown): { path: string; name: string }[] {
  const parsed = z
    .object({ items: z.array(z.object({ cwd: z.string().optional(), updatedAt: z.number().optional() })) })
    .parse(value);
  const paths = new Set<string>();
  return parsed.items
    .slice()
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .flatMap((item) => {
      if (!item.cwd || paths.has(item.cwd)) return [];
      paths.add(item.cwd);
      return [{ path: item.cwd, name: directoryName(item.cwd) || item.cwd }];
    });
}
/**
 * The folders a new session can start in: those of the reader's own sessions, newest first, then the ones the
 * computer offers. A computer with no session yet has only the second.
 */
export function startableDirectories(sessions: unknown, offered: readonly string[]) {
  const known = directoriesOf(sessions);
  const seen = new Set(known.map((item) => item.path));
  return [...known, ...offered.filter((path) => !seen.has(path)).map((path) => ({ path, name: directoryName(path) || path }))];
}

/**
 * Where a new session starts when its member names no folder: the team's default workspace on the computer, else the
 * folder of the reader's latest session, else the first the computer offers. `startable` is `startableDirectories`.
 */
export function defaultDirectory(
  startable: readonly { path: string }[],
  teamDirectories: Readonly<Record<string, string>>,
  teamId?: string,
): string | undefined {
  const team = teamId ? teamDirectories[teamId] : undefined;
  return team && startable.some((item) => item.path === team) ? team : startable[0]?.path;
}

/** The team a new session starts for: the current team when synced, one synced team, else the current fallback. */
export function sessionTeam(current: string | null | undefined, synced: Readonly<Record<string, string>>): string | undefined {
  const teams = Object.keys(synced);
  if (current && teams.includes(current)) return current;
  if (teams.length === 1) return teams[0];
  return current ?? undefined;
}

/** Why the new session opens there: its team's default, a manual choice, or an unsynced team's fallback. */
export type WorkspaceSource =
  | { kind: 'team' | 'chosen'; teamId: string; default: string }
  | { kind: 'unsynced'; teamId: string };
export function workspaceSource(teamId: string | undefined, synced: Readonly<Record<string, string>>, path: string | undefined): WorkspaceSource | null {
  if (!teamId || Object.keys(synced).length === 0) return null;
  const teamDefault = synced[teamId];
  if (teamDefault === undefined) return { kind: 'unsynced', teamId };
  return { kind: teamDefault === path ? 'team' : 'chosen', teamId, default: teamDefault };
}

const BUILT_IN_PRESETS = ['standard', 'ptc', 'minimal', 'cordis'] as const;
export type BuiltInPresetId = (typeof BUILT_IN_PRESETS)[number];

/** The native roster sends an id as the fallback name; a custom name always stays verbatim. */
export function presetDisplayName(preset: { id: string; name: string }, builtInName: (id: BuiltInPresetId) => string): string {
  const id = BUILT_IN_PRESETS.find((candidate) => candidate === preset.id);
  return id && preset.name === preset.id ? builtInName(id) : preset.name;
}

/** The first-use workspace's stored title is a stable, language-neutral marker. */
export function workspaceDisplayTitle(title: string, localizedDefault: string): string {
  return title === 'default-workspace' ? localizedDefault : title;
}

/** A registered workspace title wins; the directory's leaf name is the older-wire and unlisted-session fallback. */
export function directoryDisplayTitle(directory: { path: string; name: string }, sessions: readonly SessionSummary[] | null | undefined, localizedDefault: string): string {
  const registered = sessions?.find((session) => session.directory === directory.name && session.marks?.workspace)?.marks?.workspace?.title;
  return workspaceDisplayTitle(registered ?? directory.name, localizedDefault);
}

export function configurationOf(sessions: unknown, models: unknown, configuration: unknown) {
  const catalog = CatalogSchema.parse(models);
  const parsed = ConfigurationSchema.parse(configuration);
  return {
    ...parsed,
    directories: startableDirectories(sessions, parsed.directories),
    defaultModel: catalog.default,
    models: catalog.groups.flatMap((group) =>
      group.models.map((model) => ({ ...model, provider: group.id, providerName: group.name })),
    ),
    modelFailures: catalog.failures.map((failure) => failure.name),
  };
}
export type SessionConfiguration = ReturnType<typeof configurationOf>;

/**
 * What a selector shows under a model's name, alike on the web, the phone and in DSH: its id, which for a team model is
 * its readable model id (platform ADR 0080), and nothing where the id only repeats the name.
 */
export function modelDetail(model: { id: string; name: string }): string | undefined {
  return model.id !== model.name ? model.id : undefined;
}
