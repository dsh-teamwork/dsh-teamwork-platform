/**
 * DSH's Remote API, read into what a session screen draws (`types.ts`). Pure:
 * the live client (`live.ts`) feeds it what the relay carries, the hosted
 * edition's cloud sessions what its server relays from a cloud computer, and
 * the tests frames recorded from a real DSH (`__tests__/fixtures/dsh-session.json`).
 *
 * What is read, and from where (docs/tech/relay.md):
 * - `session/list` → `SessionSummary`: its `items`, minus blank sessions.
 * - `session/follow` → the conversation: a `snapshot` of the log's records, then
 *   one `event` per committed event, and `assistant-stream` frames carrying a
 *   reply's text as it is written. Only what a person said
 *   (`user/message` from `source.kind: 'user'`, or `'schedule'` when one of
 *   their automation tasks delivered it), what the agent said
 *   (`assistant/message` text) and its tool calls become items; the system
 *   prompt, runtime context and bookkeeping events are DSH's own.
 * - `$events` waterfalls → `Pending`: `user-questions/request` and
 *   `approval/request`, answered through `$events/result`.
 */

import { toolKey, visibleReasoning } from './conversation';
import { goalEventOf, goalProjectionOf } from './goal';
import { remindersOf } from './schedule';
import type { ConversationAttachment, ConversationItem, FileTarget, Pending, QuestionReply, PublishedArtifact, SessionChange, QueuedPrompt, SessionState, SessionStatus, SessionSummary, SessionWorkspace, TodoItem, ToolResult } from './types';

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const TODO_STATUSES = new Set(['pending', 'in_progress', 'completed']);
const TEAMWORK_RPC = /^teamwork-skill:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads native inbox occurrences without turning them into already-consumed conversation messages. */
function queueItems(value: unknown, target: QueuedPrompt['target']): QueuedPrompt[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((message) => {
    if (!isObject(message) || typeof message.id !== 'string' || !Array.isArray(message.content)) return [];
    const parts = message.content;
    return [{ id: message.id, target, editable: parts.every(part => isObject(part) && part.type === 'text'),
      text: parts.map(part => !isObject(part) ? '' : part.type === 'text' && typeof part.text === 'string' ? part.text : typeof part.name === 'string' ? part.name : `[${String(part.type)}]`).join('\n') }];
  });
}

/** A complete native todo array, or undefined when the wire value is not one. */
function todoListOf(value: unknown): TodoItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const todos: TodoItem[] = [];
  for (const item of value) {
    if (!isObject(item) || typeof item.content !== 'string' || typeof item.status !== 'string' || !TODO_STATUSES.has(item.status)) return undefined;
    todos.push({ content: item.content, status: item.status as TodoItem['status'] });
  }
  return todos;
}

const text = (content: unknown, type = 'text') =>
  Array.isArray(content)
    ? content
        .filter((part): part is { type: string; text: string } => isObject(part) && part.type === type && typeof part.text === 'string')
        .map((part) => part.text)
        .join('')
    : '';

/** The last part of a path, on either separator: what a person calls the project. */
export function directoryName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? '';
}

/** One `session/list` item, or null for a blank session nobody has written in yet. */
export function summaryOf(item: unknown): SessionSummary | null {
  if (!isObject(item) || typeof item.sessionId !== 'string' || item.blank === true) return null;
  const values = isObject(item.projections) && isObject(item.projections.values) ? item.projections.values : {};
  const task = isObject(values.teamworkTask) ? values.teamworkTask.task : undefined;
  const step = isObject(values.teamworkStep) ? values.teamworkStep : {};
  const title = typeof values.title === 'string' && values.title ? values.title : typeof task === 'string' ? task : '';
  return {
    id: item.sessionId,
    title,
    status: item.running === true ? 'running' : 'idle',
    updatedAt: new Date(typeof item.updatedAt === 'number' ? item.updatedAt : 0).toISOString(),
    directory: typeof item.cwd === 'string' ? directoryName(item.cwd) : '',
    pending: null,
    marks: isObject(item.teamwork)
      ? { pinned: item.teamwork.pinned === true, archived: item.teamwork.archived === true, workspace: workspaceOf(item.teamwork.workspace) }
      : null,
    // An older plugin reports no step, and an idle session's step is cleared.
    step:
      item.running === true && typeof step.count === 'number' && step.count > 0
        ? { count: step.count, tool: typeof step.tool === 'string' ? step.tool : '', target: typeof step.target === 'string' ? step.target : '' }
        : null,
  };
}

/**
 * `session/list`'s value as the app lists it: no blank sessions; those waiting
 * on the member first, then those pinned, then those running, then the rest,
 * newest change first within each. Archived ones stay in it, marked: a screen
 * hides them until asked.
 */
export function sessionsOf(value: unknown, pending: ReadonlyMap<string, Pending> = new Map()): SessionSummary[] {
  const items = isObject(value) && Array.isArray(value.items) ? value.items : [];
  const rank = (s: SessionSummary) => (s.pending ? 0 : s.marks?.pinned ? 1 : s.status === 'running' ? 2 : 3);
  return items
    .map(summaryOf)
    .filter((s): s is SessionSummary => s !== null)
    .map((s) => ({ ...s, pending: pending.get(s.id) ?? null }))
    .sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
}

/** The workspace a `teamwork` mark names, or null: Ungrouped, or a plugin that names none. */
function workspaceOf(value: unknown): SessionWorkspace | null {
  if (!isObject(value) || typeof value.id !== 'string' || typeof value.title !== 'string') return null;
  const index = typeof value.index === 'number' ? value.index : 0;
  const position = typeof value.position === 'number' ? value.position : 0;
  const ancestors = Array.isArray(value.ancestors) ? value.ancestors.flatMap((a: unknown) =>
    isObject(a) && typeof a.id === 'string' && typeof a.title === 'string' && typeof a.index === 'number'
      ? [{ id: a.id, title: a.title, index: a.index }] : []) : [];
  return { id: value.id, title: value.title, index, position, ...(ancestors.length ? { ancestors } : {}) };
}

/** One group of a computer's sessions as DSH's sidebar shows it: a workspace's, or Ungrouped's with `workspace` null. */
export interface SessionGroup {
  workspace: { id: string; title: string; index: number; ancestors?: SessionWorkspace['ancestors'] } | null;
  sessions: SessionSummary[];
}

/** Pinned sessions first, archived ones never among them, each part in the order it came. */
const pinnedFirst = (sessions: SessionSummary[]) => [
  ...sessions.filter((s) => s.marks?.pinned && !s.marks.archived),
  ...sessions.filter((s) => !(s.marks?.pinned && !s.marks.archived)),
];
const newestFirst = (a: SessionSummary, b: SessionSummary) => b.updatedAt.localeCompare(a.updatedAt) || (a.id < b.id ? -1 : 1);

/**
 * A computer's sessions grouped as DSH's own sidebar groups them (`@deepseek-ai/dsh-client-ui-workspace`): each
 * workspace in DSH's order with its sessions in the workspace's own order, then Ungrouped, newest change first, and
 * within every group the pinned ones lead. Archived sessions are left out unless `archived`; then they stay in their
 * group. A workspace with no session listed here has no group, and a plugin that marks no workspace lists them all
 * under Ungrouped.
 */
export function sessionGroups(sessions: readonly SessionSummary[], archived = false): SessionGroup[] {
  const workspaces = new Map<string, { workspace: SessionWorkspace; sessions: SessionSummary[] }>();
  const ungrouped: SessionSummary[] = [];
  for (const s of sessions) {
    if (s.marks?.archived && !archived) continue;
    const workspace = s.marks?.workspace;
    if (!workspace) {
      ungrouped.push(s);
      continue;
    }
    const group = workspaces.get(workspace.id) ?? { workspace, sessions: [] };
    group.sessions.push(s);
    workspaces.set(workspace.id, group);
  }
  const groups: SessionGroup[] = [...workspaces.values()]
    .sort((a, b) => a.workspace.index - b.workspace.index)
    .map(({ workspace, sessions: members }) => ({
      workspace: { id: workspace.id, title: workspace.title, index: workspace.index, ...(workspace.ancestors?.length ? { ancestors: workspace.ancestors } : {}) },
      sessions: pinnedFirst(members.sort((a, b) => a.marks!.workspace!.position - b.marks!.workspace!.position)),
    }));
  if (ungrouped.length > 0) groups.push({ workspace: null, sessions: pinnedFirst(ungrouped.sort(newestFirst)) });
  return groups;
}

/**
 * DSH's immediate sidebar search without its matches inside conversations: title, workspace title or Session id,
 * ignoring case, newest change first, archived ones only with `archived`.
 */
export function searchSessions(sessions: readonly SessionSummary[], query: string, archived = false): SessionSummary[] {
  const needle = query.trim().toLocaleLowerCase();
  return sessions
    .filter((s) => archived || !s.marks?.archived)
    .filter((s) => `${s.title}\n${s.marks?.workspace?.title ?? ''}\n${s.id}`.toLocaleLowerCase().includes(needle))
    .sort(newestFirst);
}

const TOOL_OUTPUT_LIMIT = 4096;
const REASONING_LIMIT = 16384;
const TOOL_SUMMARY_LIMIT = 1024;

function preview(value: string, limit: number) {
  return value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '');
}

function toolArgs(args: unknown): Json {
  try {
    const value: unknown = typeof args === 'string' ? JSON.parse(args) : args;
    if (isObject(value)) return value;
  } catch {
    // Older or clipped records can contain incomplete argument JSON.
  }
  return {};
}

/** Only known display arguments: never stringify a call or copy write content into the row. */
function callSummary(name: string, args: Json, target: unknown) {
  if ((name === 'grep' || name === 'glob') && typeof args.pattern === 'string' && args.pattern.trim()) {
    return typeof args.path === 'string' && args.path.trim() ? `${args.pattern} · ${args.path}` : args.pattern;
  }
  if ((name === 'job_output' || name === 'job_kill') && typeof args.job_id === 'string' && args.job_id.trim()) return args.job_id;
  if (name === 'todo_write') {
    const todos = todoListOf(args.todos);
    if (todos) {
      const counts = `${todos.filter(t => t.status === 'completed').length}/${todos.length}`;
      const active = todos.filter(t => t.status === 'in_progress');
      const first = active[0]?.content.trim();
      const extra = active.length > 1 ? ` +${active.length - 1}` : '';
      return first ? `${counts} · ${preview(first, TOOL_SUMMARY_LIMIT - counts.length - extra.length - 3)}${extra}` : counts;
    }
  }
  return [args.command, target, args.query, args.url, args.description].find((value): value is string => typeof value === 'string');
}

function bridgeCut(text: string, length = text.length) {
  return text.endsWith('…') && [1024, 4096, 16384, 65536].some(cap => length === cap || length === cap + 1);
}

/** Native file-mutation rows count decoded input, not disk bytes. Carry only numbers across pages. */
function mutationInput(name: string, args: Json) {
  if (name === 'edit') {
    const { old_string: before, new_string: after } = args;
    if (typeof before === 'string' && typeof after === 'string' && !bridgeCut(before) && !bridgeCut(after)) {
      return { inputKB: Math.ceil((before.length + after.length) / 1024) };
    }
  }
  const content = args.content;
  if (name !== 'write' || typeof content !== 'string' || bridgeCut(content)) return;
  // A terminating newline is not an extra line; count interior blanks without allocating a lines array.
  let inputLines = 0;
  for (let i = 0; i < content.length; i++) if (i === 0 || content[i - 1] === '\n') inputLines++;
  return { inputKB: Math.ceil(content.length / 1024), inputLines };
}

function fileTarget(path: unknown, offset?: unknown): FileTarget | undefined {
  if (typeof path !== 'string' || !path.trim() || path.length > TOOL_SUMMARY_LIMIT || /[\u0000-\u001F\u007F]/.test(path)) return undefined;
  return typeof offset === 'number' && Number.isSafeInteger(offset) && offset > 0 ? { path, line: offset } : { path };
}

const DENIED_TOOL_CODES = new Set(['APPROVAL_REJECTED', 'AUTO_REVIEW_DENIED', 'FS_SANDBOX_DENIED', 'FS_PERMISSION_DENIED', 'HOOK_DENIED', 'HOOK_BLOCKED']);

function toolResultOf(data: Json, message: Json): ToolResult {
  const error = isObject(data.error) ? data.error : {};
  const meta = isObject(data.meta) ? data.meta : {};
  const body = text(message.content);
  const clipped = body.length > TOOL_OUTPUT_LIMIT;
  const reason = typeof error.reason === 'string' && error.reason.trim() ? preview(error.reason, TOOL_OUTPUT_LIMIT) : undefined;
  const file = fileTarget(meta.path, meta.offset);
  const artifact = publishedArtifact(meta);
  return {
    // Keep the first screen and the status markers at the end, even if the call
    // is on an older page and the reader expands its result much later.
    output: preview(body, TOOL_OUTPUT_LIMIT),
    outputLength: body.length,
    ...(Array.isArray(message.content) && message.content.length > 1 ? { joinedBlocks: true } : {}),
    ...(meta.operation === 'create' ? { createdFile: true } : {}),
    ...(clipped ? { tail: body.slice(-512) } : {}),
    ...(typeof error.reason === 'string' && error.reason.length > TOOL_OUTPUT_LIMIT ? { reasonClipped: true } : {}),
    isError: message.isError === true,
    ...(typeof error.code === 'string' ? { code: error.code } : {}),
    ...(reason ? { reason } : {}),
    ...(file ? { file } : {}),
    ...(artifact ? { artifact } : {}),
  };
}

/** DSH appends this line after stdout. Ignore the optional producer detail and any earlier lookalikes. */
function jobStatusOf(ending: string) {
  const status = /\n\[status: (\w+)(?:, [^\]\r\n]*)?\]$/.exec(ending)?.[1];
  if (status === 'running' || status === 'stopping' || status === 'completed' || status === 'killed' || status === 'failed') return status;
}

export function settleTool(call: Extract<ConversationItem, { kind: 'tool' }>, outcome: ToolResult): typeof call {
  const command = toolKey(call.name) === 'tools.command';
  const ending = outcome.tail ?? outcome.output;
  const denied = DENIED_TOOL_CODES.has(outcome.code ?? '') ||
    (outcome.isError && /^Error: the user rejected tool "/.test(outcome.output)) ||
    (command && /^\[sandbox: file access denied under [^\r\n]+ mode\]$/m.test(ending));
  const exit = command ? /(?:^|\r?\n)\[exit code: (-?\d+|null)\]\s*$/.exec(ending) : null;
  const signal = command && /(?:^|\n)\[killed by signal: [^\]\n]+\]\s*$/.test(ending);
  // The relay's frame limiter appends an ellipsis only at one of these string caps.
  const bridgeClipped = bridgeCut(ending, outcome.outputLength);
  const truncated = bridgeClipped || /(?:^|\n)\[(?:output truncated;|some output was dropped from memory;)/.test(ending);
  const failed = outcome.isError || signal || (exit?.[1] != null && exit[1] !== '0');
  const exitCode = exit && exit[1] !== 'null' ? Number(exit[1])
    : command && outcome.output && !exit && !failed && !denied && !call.background && !truncated &&
      !/\[(?:still running|timed out|stopped|running in background)/i.test(ending) ? 0 : undefined;
  const status = denied ? 'denied' : failed ? 'failed' : 'done';
  const jobStatus = call.name === 'job_output' && status === 'done' && !outcome.joinedBlocks && !bridgeClipped
    ? jobStatusOf(ending) : undefined;
  const bodyLength = exit ? outcome.outputLength - ending.length + exit.index : outcome.outputLength;
  const body = command || status !== 'done'
    ? (outcome.reason ?? outcome.output.slice(0, bodyLength))
    : '';
  const detail = body || exitCode !== undefined ? {
    output: preview(body, TOOL_OUTPUT_LIMIT),
    truncated: truncated || (outcome.reason ? outcome.reasonClipped === true : bodyLength > TOOL_OUTPUT_LIMIT),
    ...(Number.isSafeInteger(exitCode) ? { exitCode } : {}),
  } : undefined;
  const file = call.file && (outcome.file
    ? { ...call.file, ...outcome.file } : call.file);
  const { inputLines, ...row } = call;
  const changes = call.name === 'write' && status === 'done' && outcome.createdFile && inputLines !== undefined
    ? { added: inputLines, removed: 0 } : undefined;
  return { ...row, status, ...changes, ...(jobStatus ? { jobStatus } : {}), ...(file ? { file } : {}), ...(detail ? { detail } : {}) };
}

/** The artifact a `teamwork_artifact` result's `meta` names, when it names one completely. */
function publishedArtifact(meta: unknown): PublishedArtifact | null {
  if (!isObject(meta) || !isObject(meta.teamworkArtifact)) return null;
  const a = meta.teamworkArtifact;
  const kinds = ['html', 'svg'];
  return typeof a.teamId === 'string' && typeof a.artifactId === 'string' && typeof a.version === 'number' &&
    typeof a.title === 'string' && typeof a.kind === 'string' && kinds.includes(a.kind)
    ? { teamId: a.teamId, artifactId: a.artifactId, version: a.version, title: a.title, kind: a.kind as PublishedArtifact['kind'] }
    : null;
}

export function toolArtifact(call: Extract<ConversationItem, { kind: 'tool' }>, outcome: ToolResult): Extract<ConversationItem, { kind: 'artifact' }> | undefined {
  if (call.name === 'teamwork_artifact' && call.status === 'done' && outcome.artifact) {
    return { kind: 'artifact', id: `artifact-${call.id}`, artifact: outcome.artifact };
  }
}

/** A durable message's event time, kept as an ISO string in the client's conversation shape. */
function messageCreatedAt(event: unknown): string | undefined {
  if (!isObject(event) || typeof event.time !== 'number') return undefined;
  const date = new Date(event.time);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

/**
 * What one committed session event means to the screen, given the state so
 * far (a tool result needs the call it answers). Most events mean nothing.
 */
export function eventsOf(event: unknown, state: Pick<SessionState, 'items'> & Partial<Pick<SessionState, 'goal' | 'queue'>>): SessionChange[] {
  if (!isObject(event) || typeof event.type !== 'string') return [];
  const data = isObject(event.data) ? event.data : {};
  const id = `seq-${String(event.seq)}`;
  const createdAt = messageCreatedAt(event);
  switch (event.type) {
    case 'agent/inbox/spliced': {
      if ((data.target !== 'next-turn' && data.target !== 'next-step') || !Number.isSafeInteger(data.start) || (data.start as number) < 0 || !Array.isArray(data.inserted)) return [];
      const target = data.target;
      const items = (state.queue ?? []).filter(item => item.target === target);
      const removed = data.removedCount ?? 0;
      if (!Number.isSafeInteger(removed) || (removed as number) < 0 || (data.start as number) > items.length || (data.start as number) + (removed as number) > items.length) return [];
      items.splice(data.start as number, removed as number, ...queueItems(data.inserted, target));
      const other = (state.queue ?? []).filter(item => item.target !== target);
      return [{ type: 'queue', queue: target === 'next-turn' ? [...items, ...other] : [...other, ...items] }];
    }
    case 'goal/change': {
      const goal = goalEventOf(event, state.goal ?? null);
      return goal === undefined ? [] : [{ type: 'goal', goal }];
    }
    case 'user/message': {
      const source = isObject(data.source) ? data.source.kind : undefined;
      if (source === 'goal') {
        const goal = goalEventOf(event, state.goal ?? null);
        return goal === undefined ? [] : [{ type: 'goal', goal }];
      }
      if (source === 'schedule') {
        // An automation task's delivery is the member's own instruction, sent for them; DSH's change notices are the agent's.
        const reminders = remindersOf(text(data.content));
        return reminders.length ? [{ type: 'item', item: { kind: 'user', id, text: reminders.map((each) => each.prompt).join('\n\n'), reminders, ...(createdAt ? { createdAt } : {}) } }] : [];
      }
      if (source !== 'user') return [];
      const said = text(data.content);
      const team = data.teamwork;
      const teamwork = isObject(team) && typeof team.id === 'string' && team.id.trim() && typeof team.name === 'string' && team.name.trim()
        ? { id: team.id, name: team.name, ...(typeof team.icon === 'string' || team.icon === null ? { icon: team.icon } : {}) }
        : undefined;
      const teamworkSkill = teamwork || (isObject(data.source) && typeof data.source.rpcId === 'string' && TEAMWORK_RPC.test(data.source.rpcId));
      const attachments = Array.isArray(data.content)
        ? data.content.flatMap<ConversationAttachment>((part) => {
            if (!isObject(part) || !['file', 'image'].includes(String(part.type)) || !isObject(part.attachment))
              return [];
            const file = part.attachment;
            if (typeof file.attachmentId !== 'string' || typeof file.bytes !== 'number') return [];
            const shared = {
              attachmentId: file.attachmentId,
              name: typeof file.name === 'string' ? file.name : '',
              bytes: file.bytes,
            };
            if (part.type === 'file') return [{ kind: 'file' as const, ...shared }];
            const image = isObject(file.originalDimensions) ? file.originalDimensions : undefined;
            return ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(String(file.mediaType)) &&
                typeof file.width === 'number' && typeof file.height === 'number'
              ? [{
                kind: 'image' as const, ...shared,
                mediaType: file.mediaType as 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif',
                width: file.width, height: file.height,
                ...(image && typeof image.width === 'number' && typeof image.height === 'number'
                  ? { originalDimensions: { width: image.width, height: image.height } } : {}),
              }]
              : [];
          })
        : [];
      return said || attachments.length
        ? [{ type: 'item', item: { kind: 'user', id, text: said, ...(teamworkSkill ? { teamworkSkill: true as const } : {}), ...(teamwork ? { teamwork } : {}),
            ...(createdAt ? { createdAt } : {}), ...(attachments.length ? { attachments } : {}) } }]
        : [];
    }
    case 'assistant/message': {
      const content = isObject(data.message) ? data.message.content : undefined;
      const said = text(content);
      const reasoning = preview(visibleReasoning(text(content, 'reasoning')), REASONING_LIMIT);
      const turn = typeof data.turn === 'number' ? data.turn : undefined;
      // The streamed text of the same step has this id, so the committed reply replaces it.
      const step = typeof data.turn === 'number' && typeof data.step === 'number' ? replyId(data.turn, data.step) : id;
      return said || reasoning.trim() ? [{ type: 'item', item: {
        kind: 'assistant', id: step, text: said,
        ...(createdAt ? { createdAt } : {}),
        ...(turn !== undefined ? { turn } : {}),
        ...(reasoning.trim() ? { reasoning } : {}),
        ...(data.interrupted === true ? { interrupted: true } : {}),
      } }] : [];
    }
    case 'workspace/changes': {
      // The summary stays on the computer; the client asks for it by the event's sequence (`turnChanges`).
      const turn = data.turn;
      if (typeof turn !== 'number' || !Number.isSafeInteger(turn) || turn < 1 || typeof event.seq !== 'number') return [];
      return [{ type: 'item', item: { kind: 'changes', id, turn, seq: event.seq } }];
    }
    case 'deliverables/presented': {
      const { turn, callId, files } = data;
      if (typeof turn !== 'number' || !Number.isSafeInteger(turn) || turn < 1 || typeof callId !== 'string' || !callId || !Array.isArray(files)) return [];
      return files.flatMap((entry: unknown, index): SessionChange[] => {
        if (!isObject(entry) || (entry.description !== undefined && typeof entry.description !== 'string')) return [];
        const file = fileTarget(entry.path);
        if (!file || /^[a-z][a-z0-9+.-]*:\/\//i.test(file.path)) return [];
        const description = typeof entry.description === 'string' ? preview(entry.description, TOOL_SUMMARY_LIMIT) : '';
        return [{ type: 'item', item: { kind: 'deliverable', id: `${id}-file-${index}`, turn, file, ...(description ? { description } : {}) } }];
      });
    }
    case 'tool/call': {
      if (typeof data.callId !== 'string') return [];
      const name = String(data.name ?? '');
      const key = toolKey(name);
      const args = toolArgs(data.arguments);
      const target = args.file_path ?? args.path;
      const file = key === 'tools.read' || key === 'tools.write' || key === 'tools.edit'
        ? fileTarget(target, key === 'tools.read' ? args.offset : undefined) : undefined;
      const summary = callSummary(name, args, target);
      const description = typeof args.description === 'string' && args.description !== summary ? args.description.trim() : '';
      const item: ConversationItem = {
        kind: 'tool', id: data.callId, name, status: 'running',
        summary: preview(summary ?? '', TOOL_SUMMARY_LIMIT),
        ...mutationInput(name, args),
        ...(description ? { description: preview(description, TOOL_SUMMARY_LIMIT) } : {}),
        ...(typeof data.turn === 'number' ? { turn: data.turn } : {}),
        ...(file ? { file } : {}),
        ...(key === 'tools.command' && args.run_in_background === true ? { background: true } : {}),
      };
      return [{ type: 'item', item }];
    }
    case 'tool/result': {
      const message = isObject(data.message) ? data.message : {};
      const callId = message.toolCallId;
      if (typeof callId !== 'string') return [];
      const result = toolResultOf(data, message);
      const call = state.items.find((item) => item.kind === 'tool' && item.id === callId);
      if (!call || call.kind !== 'tool') return [{ type: 'item', item: { kind: 'tool-result', id: `result-${callId}`, callId, result } }];
      const settled = settleTool(call, result);
      const artifact = toolArtifact(settled, result);
      return [{ type: 'item', item: settled }, ...(artifact ? [{ type: 'item' as const, item: artifact }] : [])];
    }
    case 'todo/write': {
      const todos = todoListOf(data.todos);
      return todos === undefined ? [] : [{ type: 'todos', todos }];
    }
    case 'turn/start':
      return [
        ...(typeof data.turn === 'number' && createdAt ? [{ type: 'item' as const, item: { kind: 'turn-start' as const, id: `turn-start-${data.turn}`, turn: data.turn, time: Number(event.time) } }] : []),
        { type: 'status', status: 'running' }, { type: 'todos', todos: null },
      ];
    case 'turn/end': {
      const reason = isObject(data.reason) ? data.reason : {};
      const failure = reason.kind === 'error' && isObject(reason.error) ? reason.error : null;
      const end: SessionChange[] = typeof data.turn === 'number'
        ? [{ type: 'item', item: { kind: 'turn-end', id: `turn-end-${data.turn}`, turn: data.turn, completed: reason.kind === 'completed', ...(createdAt ? { time: Number(event.time) } : {}) } }]
        : [];
      if (!failure) return [...end, { type: 'status', status: 'idle' }];
      const message = typeof failure.message === 'string' ? failure.message : '';
      // DSH's words when a turn starts with no model selected (dsh-agent-loop's preStep).
      const noModel = message.includes('has no provider/model');
      return [
        ...end,
        { type: 'item', item: { kind: 'failed', id, message, noModel } },
        { type: 'status', status: 'idle' },
      ];
    }
    default:
      return [];
  }
}

/** One reply per agent step: streamed and committed text share this id. */
const replyId = (turn: number, step: number) => `assistant-${turn}-${step}`;

/** Which step each streaming attempt belongs to, and whether it has shown text yet. One per follow. */
export interface Streams {
  attempts: Map<string, { id: string; turn: number; shown: boolean }>;
}
export const newStreams = (): Streams => ({ attempts: new Map() });

/**
 * One `assistant-stream` frame (`session/follow` with `assistantStream: true`):
 * text deltas become a reply that grows as the model writes. A retried attempt
 * starts its step's reply over; tool calls and usage are not shown.
 */
export function streamEventsOf(frame: unknown, streams: Streams): SessionChange[] {
  if (!isObject(frame) || typeof frame.attemptId !== 'string') return [];
  if (frame.type === 'start' && typeof frame.turn === 'number' && typeof frame.step === 'number') {
    streams.attempts.set(frame.attemptId, { id: replyId(frame.turn, frame.step), turn: frame.turn, shown: false });
    return [];
  }
  const attempt = streams.attempts.get(frame.attemptId);
  if (!attempt) return [];
  if (frame.type === 'end') {
    streams.attempts.delete(frame.attemptId);
    const outcome = isObject(frame.outcome) ? frame.outcome : null;
    return outcome?.kind === 'abandoned' || outcome?.eventType === 'assistant/attempt'
      ? [{ type: 'discard-draft', id: attempt.id }]
      : [];
  }
  const chunk = isObject(frame.chunk) ? frame.chunk : {};
  const reasoning = chunk.type === 'reasoning-delta';
  if (frame.type !== 'chunk' || (!reasoning && chunk.type !== 'text-delta') || typeof chunk.text !== 'string' || !chunk.text) return [];
  if (attempt.shown) return [{ type: 'delta', id: attempt.id, text: chunk.text, ...(reasoning ? { reasoning: true, turn: attempt.turn } : {}) }];
  attempt.shown = true;
  return [{ type: 'item', item: {
    kind: 'assistant', id: attempt.id, text: reasoning ? '' : chunk.text, streaming: true,
    ...(reasoning ? { reasoning: preview(chunk.text, REASONING_LIMIT), turn: attempt.turn } : {}),
  } }];
}

/**
 * A window of history (a follow's opening snapshot, or a `session/page`), folded into items; and the event older
 * history is read before, or null when the window begins at the session's start.
 */
export function historyOf(frame: unknown): Pick<SessionState, 'items' | 'status' | 'earlier'> {
  const records = isObject(frame) && Array.isArray(frame.records) ? frame.records : [];
  let state: SessionState = { status: 'idle', items: [], pending: null, todos: null, goal: null, goalActivation: {}, closed: null, earlier: null };
  for (const record of records) {
    const event = isObject(record) ? record.event : undefined;
    for (const change of eventsOf(event, state)) state = applyChange(state, change);
  }
  const first = isObject(records[0]) && isObject(records[0].event) ? records[0].event.seq : undefined;
  const earlier = isObject(frame) && frame.hasMore === true && typeof first === 'number' ? first : null;
  return { items: state.items, status: state.status, earlier };
}

/** A follow's opening snapshot, folded into the state the screen starts from. */
export function snapshotOf(frame: unknown, streams = newStreams()): SessionState {
  const values = isObject(frame) && isObject(frame.projections) && isObject(frame.projections.values) ? frame.projections.values : {};
  // The projection is the current session-tail value; records are only the loaded conversation window.
  let state: SessionState = {
    ...historyOf(frame), pending: null, todos: todoListOf(values.todos) ?? null,
    goal: goalProjectionOf(values.goal) ?? null, goalActivation: {}, closed: null,
    ...(isObject(values.inbox) ? { queue: [...queueItems(values.inbox['next-turn'], 'next-turn'), ...queueItems(values.inbox['next-step'], 'next-step')] } : {}),
  };
  streams.attempts.clear();
  const baseline = isObject(frame) && isObject(frame.assistantStream) ? frame.assistantStream : null;
  const active = isObject(baseline?.activeAttempt) ? baseline.activeAttempt : null;
  if (active && typeof active.turn === 'number' && typeof active.step === 'number' && Array.isArray(active.stream)) {
    const id = replyId(active.turn, active.step);
    // Current DSH snapshots pack adjacent text deltas. Earlier hosts can send raw chunks.
    const records: unknown[] = active.stream;
    const collect = (kind: 'text' | 'reasoning') => records.flatMap((record) => {
      if (!isObject(record)) return [];
      if (record.type === `${kind}-chunks` && Array.isArray(record.texts)) {
        return record.texts.filter((part: unknown): part is string => typeof part === 'string');
      }
      const chunk = record.type === 'chunk' ? record.chunk : record;
      return isObject(chunk) && chunk.type === `${kind}-delta` && typeof chunk.text === 'string' ? [chunk.text] : [];
    }).join('');
    const written = collect('text');
    const reasoning = preview(collect('reasoning'), REASONING_LIMIT);
    // A follow can open between the durable message and the stream's terminal frame.
    if (state.items.some((item) => item.id === id)) return state;
    if (typeof active.attemptId === 'string') streams.attempts.set(active.attemptId, { id, turn: active.turn, shown: !!(written || reasoning) });
    if (written || reasoning) {
      state = applyChange(state, { type: 'item', item: {
        kind: 'assistant', id, text: written, streaming: true, ...(reasoning ? { reasoning, turn: active.turn } : {}),
      } });
    }
    if (written || reasoning || typeof active.attemptId === 'string') state = { ...state, status: 'running' };
  }
  return state;
}

/** Folds one change into a session. Pure, so a reducer can use it. */
export function applyChange<S extends SessionState<unknown>>(state: S, change: SessionChange): S {
  switch (change.type) {
    case 'status':
      return { ...state, status: change.status as SessionStatus };
    case 'queue':
      return { ...state, queue: change.queue };
    case 'todos':
      return { ...state, todos: change.todos };
    case 'goal': {
      const current = change.goal?.goal;
      const goalActivation = current && state.goalActivation.id === current.id && state.goalActivation.revision === current.revision
        ? state.goalActivation : {};
      return { ...state, goal: change.goal, goalActivation };
    }
    case 'goal-activation':
      return { ...state, goalActivation: change.activation };
    case 'item': {
      const at = state.items.findIndex((i) => i.id === change.item.id);
      if (at === -1) return { ...state, items: [...state.items, change.item] };
      const items = state.items.slice();
      items[at] = change.item;
      return { ...state, items };
    }
    case 'discard-draft':
      return { ...state, items: state.items.filter((item) => item.id !== change.id || item.kind !== 'assistant' || !item.streaming) };
    case 'delta':
      return {
        ...state,
        items: state.items.map((item) => {
          if (item.id !== change.id || item.kind !== 'assistant' || !item.streaming) return item;
          return change.reasoning
            ? { ...item, reasoning: preview((item.reasoning ?? '') + change.text, REASONING_LIMIT), turn: change.turn }
            : { ...item, text: item.text + change.text };
        }),
      };
  }
}

/** One question of a `user-questions/request` batch. */
export type Question = Omit<Extract<Pending, { kind: 'question' }>, 'kind' | 'progress'>;

function localized(value: unknown, locale: string) {
  if (!isObject(value)) return undefined;
  const text = value[locale] ?? value.en;
  return typeof text === 'string' ? text : undefined;
}

/** What the agent waits on, read from a `$events` waterfall; null for any other event. */
export type Waiting =
  | { kind: 'questions'; eventId: string; agentId: string; questions: Question[] }
  | { kind: 'approval'; eventId: string; callId?: string; agentId: string; toolName: string; reason: string };

function readQuestions(items: unknown, locale: string): Question[] {
    return (Array.isArray(items) ? items : []).flatMap((q): Question[] => {
      if (!isObject(q) || typeof q.id !== 'string' || typeof q.question !== 'string') return [];
      const intent = isObject(q.intent) ? q.intent : {};
      const display = intent.kind === 'approval' && isObject(intent.display) ? intent.display : {};
      const options: Question['options'] = [];
      for (const o of Array.isArray(q.options) ? q.options : []) {
        if (!isObject(o) || typeof o.label !== 'string') continue;
        const action = intent.kind === 'approval' || intent.kind === 'plan-review'
          ? o.label === intent.approve ? 'approve' : o.label === intent.always ? 'always' : o.label === intent.reject ? 'reject' : undefined : undefined;
        options.push({ id: o.label, label: (action === 'approve' && localized(display.approve, locale)) || o.label,
          ...(typeof o.description === 'string' && { description: o.description }), ...(action && { action }) });
      }
      const detail = localized(display.detail, locale) ?? q.detail;
      return [{ id: q.id, question: localized(display.question, locale) ?? q.question, options,
        ...(typeof q.header === 'string' && { header: q.header }), ...(typeof detail === 'string' && { detail }),
        ...(isObject(intent.subject) && typeof intent.subject.name === 'string' && { subject: intent.subject.name }),
        ...((intent.kind === 'approval' || intent.kind === 'plan-review') && { intent: intent.kind }),
        ...(q.multiSelect === true && { multiSelect: true }) }];
    });
}

/** Only the Host's continued ordinary questions may be answered after the live request disappears. */
export function continuedQuestionsOf(projection: unknown, sessionId: string, locale: string, state: 'open' | 'continued' = 'continued') {
  if (!isObject(projection) || !Array.isArray(projection.active)) return [];
  return projection.active.flatMap(call => {
    if (!isObject(call) || call.state !== state || typeof call.callId !== 'string' || !Array.isArray(call.questions)) return [];
    const questions = readQuestions(call.questions, locale);
    if (!questions.length || questions.length !== call.questions.length || questions.some(q => q.intent)) return [];
    return [{ kind: 'questions' as const, agentId: sessionId, eventId: `continued:${encodeURIComponent(call.callId)}`, callId: call.callId, questions }];
  });
}

type ContinuedCall = ReturnType<typeof continuedQuestionsOf>[number];

/** A result must belong to the question tool and explicitly say pending; cancellation alone never reopens a decision. */
export function lateQuestionEvent(event: unknown, sessionId: string, locale: string, open: Map<string, ContinuedCall>):
  { add: ContinuedCall } | { remove: string } | undefined {
  if (!isObject(event) || !isObject(event.data)) return;
  const data = event.data;
  if (event.type === 'user/message' && isObject(data.source) && data.source.kind === 'user-question-reply' && typeof data.source.callId === 'string') return { remove: data.source.callId };
  const ptc = event.type === 'tool/ptc-dispatch';
  if ((event.type === 'tool/call' || ptc) && data.name === 'ask_user_question') {
    const callId = ptc ? data.subCallId : data.callId;
    const items = toolArgs(data.arguments).questions;
    if (typeof callId !== 'string' || !Array.isArray(items) || data.isError) return;
    const questions = items.map(q => isObject(q) ? { ...q, multiSelect: q.multi_select === true } : q);
    const [call] = continuedQuestionsOf({ active: [{ state: 'open', callId, questions }] }, sessionId, locale, 'open');
    if (call) open.set(callId, call);
  }
  const message = ptc ? data : event.type === 'tool/result' && isObject(data.message) ? data.message : undefined;
  if (!message) return;
  const id = ptc ? data.subCallId : message.toolCallId;
  if (typeof id !== 'string') return;
  const call = open.get(id);
  open.delete(id);
  if (!call || data.error || message.isError || !Array.isArray(message.content)) return;
  const text = message.content.find(b => isObject(b) && b.type === 'text')?.text;
  if (typeof text === 'string' && toolArgs(text).pending === true) return { add: call };
}

export function waitingOf(frame: unknown, locale: string): Waiting | null {
  if (!isObject(frame) || frame.type !== 'waterfall' || typeof frame.eventId !== 'string' || typeof frame.agentId !== 'string') return null;
  const request = isObject(frame.request) ? frame.request : {};
  if (frame.event === 'user-questions/request') {
    const questions = readQuestions(request.questions, locale);
    return questions.length ? { kind: 'questions', eventId: frame.eventId, agentId: frame.agentId, questions } : null;
  }
  if (frame.event === 'approval/request') {
    const display = isObject(request.displayReason) ? request.displayReason : {};
    const reason = [display[locale], display.en, request.reason].find((r) => typeof r === 'string');
    return { kind: 'approval', eventId: frame.eventId, ...(typeof request.callId === 'string' && request.callId && { callId: request.callId }), agentId: frame.agentId, toolName: String(request.toolName ?? ''), reason: typeof reason === 'string' ? reason : '' };
  }
  return null;
}

/**
 * The card for a waiting request, `answered` questions in: a batch is asked one
 * question at a time, and answered together once the last one is.
 */
export function pendingOf(waiting: Waiting, answered: number): Pending {
  if (waiting.kind === 'approval') return { kind: 'approval', id: waiting.eventId, ...(waiting.callId && { callId: waiting.callId }), title: waiting.toolName, detail: waiting.reason };
  const q = waiting.questions[answered]!;
  return { ...q, kind: 'question', id: `${waiting.eventId}#${answered}`,
    ...(waiting.questions.length > 1 && { progress: { current: answered + 1, total: waiting.questions.length } }) };
}

/** The value `$events/result` carries for a finished batch of answers, in DSH's `ask_user_question` shape. */
export function questionsResult(waiting: Extract<Waiting, { kind: 'questions' }>, replies: QuestionReply[]) {
  return { answers: waiting.questions.map((q, i) => ({ id: q.id, ...replies[i]! })) };
}

/** DSH's approval outcomes (`dsh-user-approval`): a one-shot grant or a rejection. */
export const approvalResult = (approve: boolean) => (approve ? 'allowed-once' : 'rejected');
