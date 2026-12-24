/** Composer classification shared by web and mobile. A match is not permission to run a command. */
import { z } from 'zod';

const commands = ['compact', 'plan', 'goal'] as const;
export const nativeSlashNames = [...commands, 'permission'] as const;
export const slashActionNames = ['help', 'model', 'new', 'stop', 'rename', 'files', 'changes'] as const;
export type NativeSlashName = typeof nativeSlashNames[number];
export type SlashActionName = typeof slashActionNames[number];

const oldSubcommands = new Set([
  'members', 'knowledge', 'artifact', 'loop', 'list', 'info', 'new', 'use', 'install', 'plugins', 'tools', 'session', 'help',
  'continue', 'cancel', 'retry',
]);

export type SlashInput =
  | { kind: 'message'; text: string }
  | { kind: 'menu' }
  | { kind: 'skill'; name: 'teamwork'; prompt: string }
  | { kind: 'legacy'; draft: string }
  | { kind: 'native'; name: NativeSlashName; rawInput: string }
  | { kind: 'action'; name: SlashActionName; rawInput: string }
  | { kind: 'unknown'; token: string };

export interface SlashOptions {
  /** Only set after the user picks a skill. The draft then contains the body, not the slash token. */
  selectedSkill?: 'teamwork';
  /** Exact localized spellings without the slash, not fuzzy search terms. */
  aliases?: Partial<Record<NativeSlashName, readonly string[]>>;
}

/** Parse the original, untrimmed draft before uploading or sending. Only `message` falls through to chat.
 * An empty skill prompt opens the examples. Keep unknown and legacy input for an explicit user decision. */
export function parseSlashInput(text: string, options: SlashOptions = {}): SlashInput {
  // Never offer a literal send or copy a retired command's arguments into a task.
  if (/^\s*\/teamwork-cli(?:\s|$)/i.test(text)) return { kind: 'legacy', draft: '/teamwork ' };
  if (options.selectedSkill === 'teamwork') return teamworkInput(text, true);
  if (text === '/') return { kind: 'menu' };
  const token = /^\/(\S+)/.exec(text)?.[1];
  if (!token || token.includes('/') || token.includes('\\')) return { kind: 'message', text };
  const rawInput = text.slice(token.length + 1);
  if (token === 'teamwork') return teamworkInput(rawInput, false);
  const action = slashActionNames.find(name => name === token);
  if (action) return { kind: 'action', name: action, rawInput };
  const native = nativeSlashNames.find(name => name === token)
    ?? nativeSlashNames.find(name => options.aliases?.[name]?.includes(token));
  return native ? { kind: 'native', name: native, rawInput } : { kind: 'unknown', token };
}

function teamworkInput(rawInput: string, selected: boolean): SlashInput {
  const prompt = rawInput.trim();
  const first = prompt.split(/\s+/, 1)[0].toLowerCase();
  // Picker selection can disambiguate a business term, never a retired sign-in code.
  if (['status', 'login', 'authorize', 'sync', 'logout', 'pin'].includes(first)) return { kind: 'legacy', draft: '/teamwork ' };
  if (!selected && oldSubcommands.has(first)) return { kind: 'legacy', draft: `/teamwork ${prompt}` };
  return { kind: 'skill', name: 'teamwork', prompt };
}

export interface SlashCandidate {
  name: string;
  aliases?: readonly string[];
  description?: string;
}

/** Search only the caller's available catalog. Keep its grouping, recent order and extra display fields. */
export function slashCandidates<T extends SlashCandidate>(text: string, catalog: readonly T[]): T[] {
  if (!/^\/[^\s/\\]*$/.test(text)) return [];
  const query = text.slice(1).toLowerCase();
  return catalog.filter(item => [item.name, ...(item.aliases ?? []), item.description ?? '']
    .some(field => field.toLowerCase().includes(query)));
}

const skillTeam = z.object({ id: z.string().min(1), name: z.string(), icon: z.string().nullish() });
export const SkillContextSchema = z.object({
  revision: z.string().min(1), teams: z.array(skillTeam),
  // Separate, one-task destinations never change the session's own team.
  crossTeams: z.array(skillTeam).optional(),
  teamId: z.string().min(1).optional(), fixed: z.boolean(), modelLabel: z.string(), requiresDisclosure: z.boolean(),
});
export type SkillContext = z.infer<typeof SkillContextSchema>;

/**
 * Binds a session just created to the team it was started for (the server's ADR 0113), once its model is chosen: a
 * session whose folder is a team's workspace is already bound and stays as it is, and one the member cannot bind to
 * that team is left unbound. Bound, the session has the team's skills and knowledge.
 */
export async function bindSessionTeam(
  relay: { skillContext(computerId: string, sessionId: string): Promise<SkillContext>; selectSkillTeam(computerId: string, sessionId: string, teamId: string, expectedRevision: string): Promise<SkillContext> },
  computerId: string, sessionId: string, teamId: string,
): Promise<void> {
  const context = await relay.skillContext(computerId, sessionId);
  if (context.fixed || !context.teams.some(team => team.id === teamId)) return;
  await relay.selectSkillTeam(computerId, sessionId, teamId, context.revision);
}
export const CrossTeamRequestSchema = z.strictObject({
  teamId: z.string().min(1), bindingRevision: z.string().min(1), requestId: z.string().min(1),
  operation: z.enum(['knowledge_search', 'knowledge_read', 'knowledge_tree', 'team_members', 'knowledge_create', 'artifact_create']),
  prompt: z.string(), title: z.string().optional(), spaceId: z.string().optional(), confirmation: z.string().min(1).optional(),
});
export type CrossTeamRequest = z.infer<typeof CrossTeamRequestSchema>;
export const CrossTeamResultSchema = z.object({ text: z.string(), confirmation: z.string().min(1).optional() });
export type CrossTeamResult = z.infer<typeof CrossTeamResultSchema>;
export const SkillRequestSchema = z.strictObject({
  teamId: z.string().min(1), bindingRevision: z.string().min(1), requestId: z.string().min(1), prompt: z.string().trim().min(1),
});
export const SkillReceiptSchema = z.object({ invocationId: z.string().min(1), state: z.string().min(1) });
export type SkillReceipt = z.infer<typeof SkillReceiptSchema>;
export const CommandCatalogSchema = z.object({ version: z.literal(1), commands: z.enum(commands).array(), ticket: z.string().min(1) });
export const CommandRequestSchema = z.strictObject({
  ticket: z.string().min(1), name: z.enum(commands), rawInput: z.string().max(65536).regex(/^(?:$|\s)/),
});
export const CommandResultSchema = z.object({ name: z.enum(commands), kind: z.enum(['success', 'error']), noHistory: z.literal(true).optional() });
export type CommandCatalog = z.infer<typeof CommandCatalogSchema>;
export type CommandResult = z.infer<typeof CommandResultSchema>;

/** One concurrent menu read per composer scope. Execution never borrows a preview ticket. */
export function createPreviewRead<T>() {
  let pending: Promise<T> | undefined;
  function preview(read: () => Promise<T>) {
    if (pending) return pending;
    const current = read().finally(() => { if (pending === current) pending = undefined; });
    return pending = current;
  }
  preview.clear = () => { pending = undefined; };
  return preview;
}

export interface SlashPort {
  skillContext(computerId: string, sessionId: string): Promise<SkillContext>;
  crossTeamTask(computerId: string, sessionId: string, input: CrossTeamRequest): Promise<CrossTeamResult>;
  selectSkillTeam(computerId: string, sessionId: string, teamId: string, expectedRevision: string): Promise<SkillContext>;
  invokeSkill(computerId: string, sessionId: string, input: z.infer<typeof SkillRequestSchema>): Promise<SkillReceipt>;
  skillStatus(computerId: string, sessionId: string, requestId: string): Promise<SkillReceipt>;
  commandCatalog(computerId: string, sessionId: string): Promise<CommandCatalog>;
  executeCommand(computerId: string, sessionId: string, input: z.infer<typeof CommandRequestSchema>): Promise<CommandResult>;
}
