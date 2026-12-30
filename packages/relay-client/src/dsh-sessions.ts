/**
 * A computer's sessions over any link to its DSH: what the screens ask of a computer (list, follow, start, prompt,
 * answer, configure, upload), spoken as DSH's Remote API and the teamwork plugin's bridge calls
 * (docs/tech/relay.md, "The allow-list"). The relay's encrypted channel is one link (`live.ts`); an edition may
 * bring another, a server that reaches a computer itself, and the same screens then read it.
 *
 * - A unary call answers with its value, or rejects with a `RelayError`.
 * - A stream (`session/follow`, `workspace/follow`, `$events`) delivers DSH's own mux frames (`item`, `error`, `end`) until it ends or is
 *   closed.
 * - The link says when a computer's streams ended (`ended`), so its follows close and, for a reason that passes,
 *   open again.
 *
 * What DSH sends is read in `dsh.ts`; this module only holds the state the screens follow.
 */

import { fileReferenceCandidates, sessionReferenceCandidates } from './references';
import { unbase64 } from './secure-channel';
import { z } from 'zod';
import { UploadLimitsSchema } from './uploads';
import { configurationOf, workspaceScopeOf, directoryScopeOf, otherWorkspaceTeams, defaultDirectory, ModelSelectionSchema, startableDirectories } from './session-config';
import { CommandCatalogSchema, CommandRequestSchema, CommandResultSchema, CrossTeamRequestSchema, CrossTeamResultSchema, SkillContextSchema, SkillReceiptSchema, SkillRequestSchema } from './slash';
import {
  approvalResult,
  directoryName,
  eventsOf,
  historyOf,
  newStreams,
  pendingOf,
  questionsResult,
  sessionsOf,
  snapshotOf,
  streamEventsOf,
  waitingOf,
  continuedQuestionsOf,
  lateQuestionEvent,
  type Streams,
  type Waiting,
} from './dsh';
import { goalActivationEventOf, goalViewOf, type GoalActivationSnapshot, type GoalRef } from './goal';
import { sharedRead } from './shared-read';
import { deletedResult, historyResult, taskResult, tasksOf } from './schedule';
import { applySessionEvent, EMPTY_SESSION } from './session';
import { RelayError, type Answer, type QuestionReply, type CatalogueItem, type Measure, type Pending, type PromptMode, type RelayClient, type RelayErrorCode, type SessionContentSearch, type SessionEvent, type SessionState, type TurnWindow, type WorkspaceProjection } from './types';

/** How a computer's DSH is reached: the relay's channel, or an edition's server. */
export interface DshLink {
  /** One unary call; rejects with a `RelayError` or the caller's abort reason. */
  call(computerId: string, method: string, args: unknown, signal?: AbortSignal): Promise<unknown>;
  /** Opens a stream and resolves with its id; each of its mux frames goes to `onBody`, which may be called before this resolves. */
  open(computerId: string, endpoint: string, args: unknown, onBody: (body: Record<string, unknown>) => void): Promise<string>;
  /** Stops delivering a stream; `cancel` also tells the computer, which a stream that already ended does not need. */
  close(computerId: string, streamId: string, cancel: boolean): void;
}

/** What a computer's sessions are, over a link: `RelayClient`'s session half. */
export type DshSessions = Pick<
  RelayClient,
  | 'listSessions'
  | 'watchSessions'
  | 'searchSessions'
  | 'watchWorkspaces'
  | 'follow'
  | 'getGoal'
  | 'editGoal'
  | 'pauseGoal'
  | 'resumeGoal'
  | 'clearGoal'
  | 'older'
  | 'historyPage'
  | 'turnIndex'
  | 'sessionWindow'
  | 'createSession'
  | 'configuration'
  | 'skillContext' | 'crossTeamTask' | 'selectSkillTeam' | 'invokeSkill' | 'skillStatus' | 'commandCatalog' | 'executeCommand'
  | 'selectModel'
  | 'selectPermission'
  | 'fileReferences' | 'sessionReferences'
  | 'listFiles'
  | 'searchFiles'
  | 'readFile'
  | 'readDocument'
  | 'readAttachment'
  | 'statFile'
  | 'turnChanges'
  | 'changeDiff'
  | 'uploadCapabilities'
  | 'startUpload'
  | 'uploadChunk'
  | 'finishUpload'
  | 'cancelUpload'
  | 'cancel'
  | 'renameSession'
  | 'pinSession'
  | 'archiveSession'
  | 'prompt'
  | 'updateQueue'
  | 'answer'
  | 'listTasks'
  | 'watchTasks'
  | 'createTask'
  | 'updateTask'
  | 'deleteTask'
  | 'runTask'
  | 'taskHistory'
  | 'listCatalogue'
> & {
  /** One computer's streams ended (its channel closed, or it went offline): its follows close, and retry when `reason` passes. */
  ended(computerId: string, reason: RelayErrorCode): void;
  /** Every computer's streams ended (the socket closed); follows retry. */
  endedAll(): void;
  /** Signed out: every follow ends for good, and nothing comes back. */
  reset(): void;
};

/** How long a follow that lost its computer waits before it tries again, doubling to the last. */
export const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];

/** Why a follow may end and come back: the socket, the channel or the computer went away for now. */
// These subscriptions only read. Reopening is safe even if the previous read reached the host.
const RETRIED: ReadonlySet<RelayErrorCode> = new Set(['unavailable', 'offline', 'request_cancelled', 'team_verification_pending']);

const KeepSchema = z.union([
  z.object({ mode: z.literal('latest') }),
  z.object({ mode: z.literal('pinned'), version: z.number().int().positive() }),
]);

const CatalogueItemSchema = z.object({
  id: z.string(),
  kind: z.enum(['plugin', 'skill']),
  name: z.string(),
  description: z.string(),
  version: z.number(),
  author: z.string(),
  users: z.number(),
  recommended: z.number(),
  installed: KeepSchema.optional(),
  withdrawn: z.boolean(),
});

/** A computer's catalogue; an item the plugin writes in a shape this client does not know is left out. */
function catalogueOf(value: unknown): CatalogueItem[] {
  if (!Array.isArray(value)) throw new RelayError('unavailable');
  return value.flatMap((item) => {
    const read = CatalogueItemSchema.safeParse(item);
    if (!read.success) return [];
    const { installed, ...rest } = read.data;
    return [{ ...rest, ...(installed ? { installed } : {}) }];
  });
}

const FolderSchema = z.object({
  path: z.string(),
  entries: z.object({ name: z.string(), kind: z.enum(['file', 'directory']), bytes: z.number().optional() }).array(),
  truncated: z.boolean(),
});

const SessionSearchSchema = z.object({
  items: z.object({
    sessionId: z.string(), snippet: z.string(), title: z.string().optional(), field: z.string().optional(),
    highlights: z.object({ start: z.number().int().nonnegative(), end: z.number().int().nonnegative() }).array().optional(),
  }).array(),
  hasMore: z.boolean(),
});
const LEGACY_SEARCH = new Set([
  'stream_not_allowed', 'method_not_allowed', 'configuration_unsupported', 'workspace_not_allowed', 'stream_closed',
  'gateway/invocation-unavailable', 'gateway/method-unavailable', 'gateway/definition-unavailable',
]);
const SearchFrame = z.discriminatedUnion('type', [
  z.object({ type: z.literal('matches'), items: SessionSearchSchema.shape.items }),
  z.object({
    type: z.literal('done'), hasMore: z.boolean(), available: z.boolean(), complete: z.boolean(),
    progress: z.object({ state: z.string() }).optional(),
  }),
]);
const WorkspaceEntrySchema = z.object({
  workspaceId: z.string(), path: z.string(), title: z.string(), sessionIds: z.string().array(),
  createdAt: z.string(), updatedAt: z.string(),
});
const WorkspaceBaselineSchema = z.object({
  items: WorkspaceEntrySchema.array(), archivedSessionIds: z.string().array(), pinnedSessionIds: z.string().array(),
});
const WorkspaceFrameSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('baseline'), value: WorkspaceBaselineSchema }),
  z.object({ type: z.literal('replace'), value: WorkspaceBaselineSchema }),
  z.object({ type: z.literal('upsert'), workspace: WorkspaceEntrySchema }),
  z.object({ type: z.literal('remove'), workspaceId: z.string() }),
  z.object({ type: z.literal('order'), workspaceIds: z.string().array() }),
  z.object({ type: z.literal('archived'), archivedSessionIds: z.string().array() }),
  z.object({ type: z.literal('pinned'), pinnedSessionIds: z.string().array() }),
]);

function workspaceBaseline(value: z.infer<typeof WorkspaceBaselineSchema>): WorkspaceProjection {
  return {
    items: value.items.map(({ workspaceId, ...workspace }) => ({ id: workspaceId, ...workspace })),
    pinned: value.pinnedSessionIds,
    archived: value.archivedSessionIds,
  };
}

/** Apply one validated native Workspace frame; increments before a baseline are ignored. */
export function applyWorkspaceFrame(current: WorkspaceProjection | null, input: unknown): WorkspaceProjection | null {
  const frame = WorkspaceFrameSchema.parse(input);
  if (frame.type === 'baseline' || frame.type === 'replace') return workspaceBaseline(frame.value);
  if (!current) return null;
  switch (frame.type) {
    case 'upsert': {
      const { workspaceId: id, ...rest } = frame.workspace;
      const workspace = { id, ...rest };
      const items = current.items.some((item) => item.id === workspace.id)
        ? current.items.map((item) => item.id === workspace.id ? workspace : item)
        : [...current.items, workspace];
      return { ...current, items };
    }
    case 'remove':
      return { ...current, items: current.items.filter((item) => item.id !== frame.workspaceId) };
    case 'order': {
      const rank = new Map(frame.workspaceIds.map((id, index) => [id, index]));
      return { ...current, items: [...current.items].sort((a, b) =>
        (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER)) };
    }
    case 'archived':
      return { ...current, archived: frame.archivedSessionIds };
    case 'pinned':
      return { ...current, pinned: frame.pinnedSessionIds };
  }
}

/** How many deliveries one read of a task's history asks for. */
const TASK_HISTORY_PAGE = 20;

/** How many messages one read of older history asks for, as many as DSH's own opening window. */
const HISTORY_PAGE = 50;
const turnMarker = z.object({ seq: z.number().int(), type: z.string(), data: z.object({ turn: z.number().int() }) });
const sequence = z.number().int().nonnegative();
const directoryPage = z.object({
  totalTurns: sequence, latestSeq: z.number().int().min(-1),
  items: z.array(z.object({
    turn: z.number().int().positive(), promptSeq: sequence, startSeq: sequence, endSeq: sequence.optional(),
    timestamp: z.number().optional(), prompt: z.string().max(512), response: z.string().max(1024),
  })).max(50),
});
const windowPage = z.object({
  anchorSeq: sequence, firstSeq: sequence, lastSeq: sequence, hasEarlier: z.boolean(), hasLater: z.boolean(),
  records: z.array(z.object({ event: z.looseObject({ seq: sequence, type: z.string() }) })).min(1).max(101),
});

/** DSH's and the bridge's refusals, in the words the screens already have. */
const DSH_ERRORS: Record<string, RelayErrorCode> = {
  workspace_not_allowed: 'not_allowed', team_verification_pending: 'team_verification_pending', request_cancelled: 'request_cancelled',
  'method_not_allowed': 'configuration_unsupported', configuration_unsupported: 'configuration_unsupported',
  'no_web_server': 'offline', dsh_unreachable: 'offline',
  'session/not-found': 'not_found', 'session/agent-busy': 'busy',
  'session/queue-item-not-found': 'stale', 'session/steer-unavailable': 'stale',
  'session/model-unavailable': 'model_unavailable', 'session/provider-credentials-unavailable': 'model_unavailable',
  'session/provider-models-unavailable': 'model_unavailable', 'agent-preset/not-found': 'preset_unavailable',
  'agent-preset/invalid': 'preset_unavailable', 'agent-preset/locked': 'busy',
  'teamwork/busy': 'busy', 'teamwork/not_found': 'not_found', 'teamwork/outside_workspace': 'outside_workspace', 'teamwork/not_authenticated': 'not_authenticated',
  'teamwork/preset_unavailable': 'preset_unavailable',
  'teamwork/image_model_unsupported': 'image_model_unsupported',
  'teamwork/file_type': 'file_type', 'teamwork/file_name': 'file_name', 'teamwork/file_too_large': 'file_too_large', 'teamwork/invalid_upload': 'invalid_upload',
  'teamwork/upload_expired': 'upload_expired', 'teamwork/upload_failed': 'upload_failed', 'session/attachment-invalid': 'upload_expired',
  'teamwork/locked': 'locked', 'teamwork/preset_changed': 'preset_changed', 'teamwork/model_unavailable': 'model_unavailable', 'teamwork/invalid_request': 'invalid_request',
  'teamwork/document_too_large': 'document_too_large', 'teamwork/document_empty': 'document_empty', 'teamwork/preview_unavailable': 'preview_unavailable',
  'teamwork/not_text': 'not_text', 'session/title-invalid': 'invalid_request', 'workspace/session-active': 'busy', 'workspace/not-found': 'not_found',
  // A cloud computer's server: an answer to a question no page of that computer still holds.
  'teamwork/stale': 'stale',
  'GOAL_STALE_REVISION': 'stale', 'GOAL_NOT_FOUND': 'not_found', 'GOAL_AGENT_NOT_LIVE': 'unavailable',
  'GOAL_ALREADY_EXISTS': 'invalid_request', 'GOAL_INVALID_OBJECTIVE': 'invalid_request', 'GOAL_INVALID_MAX_ROUNDS': 'invalid_request',
  'GOAL_INVALID_BLOCK_REASON': 'invalid_request', 'GOAL_INVALID_EDIT': 'invalid_request', 'GOAL_INVALID_TRANSITION': 'invalid_request',
  'schedule/input-invalid': 'schedule_invalid', 'schedule/target-archived': 'target_archived',
};

/**
 * A bridge call's answer (`{ status, body }`, the relay's `result` or a server's) as its value, or the `RelayError` its
 * refusal means.
 */
export function bridgeValue(status: number, body: unknown): unknown {
  const wire = body as { error?: string; retryable?: boolean; result?: { ok?: boolean; value?: unknown; error?: { code?: string; details?: { code?: unknown } } } } | null;
  const result = wire?.result;
  if (status === 200 && result?.ok) return result.value;
  const detail = result?.error?.details?.code;
  const code = DSH_ERRORS[result?.error?.code ?? wire?.error ?? ''] ?? 'unavailable';
  throw new RelayError(code, typeof detail === 'string' ? detail : undefined, code === 'team_verification_pending' ? wire?.retryable === true : undefined);
}

interface Follow {
  turnWindow?: TurnWindow;
  computerId: string;
  sessionId: string;
  /** Its stream on the computer, or empty while it is (re)opening or waits to retry. */
  streamId: string;
  state: SessionState;
  streams: Streams;
  statusRead?: object;
  /** Invalidates an activation read when a projection, event or reconnect supersedes it. */
  goalRead: number;
  continued: ReturnType<typeof continuedQuestionsOf>;
  openQuestions: Map<string, ReturnType<typeof continuedQuestionsOf>[number]>;
  lateReplies: Map<string, QuestionReply[]>;
  opening?: object;
  ready: boolean;
  denied?: boolean;
  listeners: Set<(event: SessionEvent) => void>;
  emit: (event: SessionEvent) => void;
}

interface Events {
  streamId: string;
  clientId?: string;
  waiting: Map<string, Waiting>;
  /** Answers so far to a batch of questions, by event id. */
  answered: Map<string, QuestionReply[]>;
}

interface WorkspaceWatch {
  streamId: string;
  opening?: object;
  projection: WorkspaceProjection | null;
  paused?: 'unsupported' | 'denied';
  watchers: Set<(projection: WorkspaceProjection | null) => void>;
}

export function createDshSessions(link: DshLink, options: { locale: () => string; nextId: () => string; measure?: Measure; observePayload?: (stage: 'list' | 'snapshot', value: unknown) => void }): DshSessions {
  const measure = options.measure ?? (() => {});
  /** When the member last sent a message in each session (`computerId sessionId`), until the agent's answer begins. */
  const sent = new Map<string, number>();
  const { call } = link;
  // Older plugins reject unknown routes at either the method or scoped workspace gate.
  // Retry only the equivalent read on that same computer, with the same address and scope.
  async function readHistory(computerId: string, sessionId: string, beforeSeq: number, maxMessages: number) {
    const args = { request: { address: { kind: 'session', sessionId }, beforeSeq, maxMessages } };
    try {
      return await call(computerId, 'session/events', args);
    } catch (error) {
      if (!(error instanceof RelayError && ['configuration_unsupported', 'not_allowed'].includes(error.code))) throw error;
      return call(computerId, 'session/page', args);
    }
  }

  const searches = new Set<{ computerId: string; stop: (code: RelayErrorCode) => void }>();

  // A mux can deliver a whole result before open resolves. Close exactly once in either order.
  function streamSearch(computerId: string, query: string, signal: AbortSignal | undefined,
    options: Parameters<DshSessions['searchSessions']>[3]): Promise<SessionContentSearch | undefined> {
    return new Promise((resolve, reject) => {
      const hits = new Map<string, SessionContentSearch['items'][number]>();
      let streamId: string | undefined;
      let settled = false;
      let cancel = true;
      let received = false;
      const active = { computerId, stop: (code: RelayErrorCode) => finish(() => reject(new RelayError(code)), false) };
      const abort = () => finish(() => reject(signal?.reason ?? new RelayError('request_cancelled')));
      function finish(settle: () => void, notify = true) {
        if (settled) return;
        settled = true;
        cancel = notify;
        searches.delete(active);
        signal?.removeEventListener('abort', abort);
        clearTimeout(timer);
        settle();
        if (streamId) link.close(computerId, streamId, cancel);
      }
      const timer = setTimeout(() => finish(() => reject(new RelayError('unavailable'))), 30_000);
      searches.add(active);
      signal?.addEventListener('abort', abort, { once: true });
      const request = { query, archived: options?.archived ?? 'exclude' };
      void link.open(computerId, 'session/searchStream', { request }, body => {
        if (settled) return;
        if (body.type === 'error' || body.type === 'end') {
          const code = String((body.error as { code?: string } | undefined)?.code ?? '');
          if (!received && LEGACY_SEARCH.has(code)) {
            finish(() => resolve(undefined), false);
          } else active.stop(DSH_ERRORS[code] ?? 'unavailable');
          return;
        }
        if (body.type !== 'item') return;
        received = true;
        const frame = SearchFrame.safeParse(body.value);
        if (!frame.success) return finish(() => reject(new RelayError('unavailable')));
        const value = frame.data;
        if (value.type === 'matches') {
          for (const item of value.items) if (!hits.has(item.sessionId)) hits.set(item.sessionId, item);
          options?.onProgress?.({ items: [...hits.values()], hasMore: false });
        } else {
          const { hasMore, available, complete, progress } = value;
          finish(() => resolve({ items: [...hits.values()], hasMore, available, complete, progress: progress?.state }), false);
        }
      }).then(id => {
        streamId = id;
        if (settled) link.close(computerId, id, cancel);
      }, error => finish(() => {
        if (!received && error instanceof RelayError && error.code === 'configuration_unsupported') resolve(undefined);
        else reject(error);
      }, false));
    });
  }

  const recentInventory = new Map<string, { value?: unknown; until: number }>();
  const inventory = sharedRead(async (id: string) => {
    const copy = { value: undefined as unknown, until: 0 };
    recentInventory.set(id, copy);
    const value = await call(id, 'session/list', { _request: {} });
    copy.value = value;
    copy.until = Date.now() + 5_000;
    options.observePayload?.('list', value);
    return value;
  });
  const follows = new Set<Follow>();
  const events = new Map<string, Events>();
  /** Lists watching a computer's sessions, by computer id. */
  const listWatchers = new Map<string, Set<() => void>>();
  const sessionsChanged = (computerId: string) => {
    recentInventory.delete(computerId);
    listWatchers.get(computerId)?.forEach((onChange) => onChange());
  };
  const workspaceWatches = new Map<string, WorkspaceWatch>();
  /** Lists watching a computer's automation tasks, by computer id; DSH says `schedule/changed` on `$events`. */
  const taskWatchers = new Map<string, Set<() => void>>();

  /**
   * Follows that lost their computer for now try again, all together, after a wait that doubles while they keep
   * failing. Each says it is closed meanwhile; its fresh snapshot, once it opens again, clears that.
   */
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retries = 0;

  function workspaceRetryNeeded(watch: WorkspaceWatch): boolean {
    return watch.watchers.size > 0 && !watch.paused && watch.streamId === '';
  }

  /** Open one shared native Workspace projection for every watcher of this computer. */
  function openWorkspace(computerId: string, watch: WorkspaceWatch) {
    if (!workspaceRetryNeeded(watch)) return;
    const opening = {};
    watch.opening = opening;
    watch.streamId = 'opening';
    void link.open(computerId, 'workspace/follow', {}, (body) => {
      if (workspaceWatches.get(computerId) !== watch || watch.opening !== opening) return;
      if (body.type === 'error' || body.type === 'end') {
        watch.streamId = '';
        watch.opening = undefined;
        const code = body.type === 'error' && typeof body.error === 'object' && body.error
          ? String((body.error as Record<string, unknown>).code ?? '') : '';
        pauseWorkspace(watch, code === 'workspace_not_allowed' ? 'denied' : ['method_not_allowed', 'stream_not_allowed', 'configuration_unsupported'].includes(code) ? 'unsupported' : undefined);
        return;
      }
      if (body.type !== 'item') return;
      try {
        const next = applyWorkspaceFrame(watch.projection, body.value);
        if (!next) return;
        watch.projection = next;
        retries = 0;
        watch.watchers.forEach((onChange) => onChange(next));
      } catch {
        // An unknown frame is not a projection; close it and retain the old list-marks fallback.
        if (watch.streamId && watch.streamId !== 'opening') link.close(computerId, watch.streamId, true);
        watch.streamId = '';
        watch.opening = undefined;
        pauseWorkspace(watch, 'unsupported');
      }
    }).then((streamId) => {
      if (workspaceWatches.get(computerId) !== watch || watch.opening !== opening) {
        link.close(computerId, streamId, true);
        return;
      }
      watch.streamId = streamId;
    }, (error) => {
      if (workspaceWatches.get(computerId) !== watch || watch.opening !== opening) return;
      watch.streamId = '';
      watch.opening = undefined;
      const code = error instanceof RelayError ? error.code : undefined;
      pauseWorkspace(watch, code === 'not_allowed' ? 'denied' : code === 'configuration_unsupported' ? 'unsupported' : undefined);
    });
  }

  function pauseWorkspace(watch: WorkspaceWatch, paused: WorkspaceWatch['paused']) {
    watch.paused = paused;
    if (!paused) return retryLater();
    watch.projection = null;
    watch.watchers.forEach(onChange => onChange(null));
  }

  // A cancelled read-only event stream may reopen while it still has consumers.
  const eventRetries = new Set<string>();
  function eventsInUse(id: string) {
    return !!listWatchers.get(id)?.size || !!taskWatchers.get(id)?.size || [...follows].some(f => f.computerId === id && !f.denied);
  }
  function retryEvents(id: string) {
    if (!eventsInUse(id)) return;
    eventRetries.add(id);
    retryLater();
  }
  function retryLater() {
    const needed = eventRetries.size > 0 || [...follows].some((follow) => !follow.streamId && !follow.denied)
      || [...workspaceWatches.values()].some(workspaceRetryNeeded);
    if (retryTimer || !needed) return;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      retries++;
      for (const id of [...eventRetries]) {
        eventRetries.delete(id);
        if (eventsInUse(id)) void watchEvents(id).catch(() => {});
      }
      for (const follow of follows) if (!follow.streamId && !follow.denied) void open(follow);
      for (const [computerId, watch] of workspaceWatches) if (workspaceRetryNeeded(watch)) openWorkspace(computerId, watch);
    }, RETRY_MS[Math.min(retries, RETRY_MS.length - 1)]);
  }
  /** A follow's stream ended: for good unless `reason` is one that passes. */
  function interrupted(follow: Follow, reason: RelayErrorCode, cancel = false, retryable?: boolean) {
    follow.statusRead = undefined;
    follow.goalRead++;
    if (follow.streamId && follow.streamId !== 'opening') link.close(follow.computerId, follow.streamId, cancel);
    follow.streamId = '';
    follow.opening = undefined;
    follow.ready = false;
    follow.emit({ type: 'closed', reason, ...(retryable !== undefined && { retryable }) });
    follow.denied = reason === 'not_allowed';
    if (follow.denied) return;
    if (RETRIED.has(reason)) return retryLater();
    follows.delete(follow);
  }

  // A long tool loop can push turn/start outside the tail with no active assistant stream.
  // Only an ambiguous tail needs a list read; never delay rendering or supersede a live status.
  function recoverStatus(follow: Follow) {
    follow.statusRead = undefined;
    const { state, computerId, sessionId } = follow;
    if (state.earlier === null || state.status === 'running' || state.items.some(item => item.kind === 'turn-end')) return;
    const read = {};
    follow.statusRead = read;
    void inventory(computerId, true).then(value => {
      if (!follows.has(follow) || follow.statusRead !== read) return;
      const session = sessionsOf(value, new Map()).find(item => item.id === sessionId);
      if (session?.status !== 'running') return;
      const event = { type: 'status', status: 'running' } as const;
      follow.state = applySessionEvent(follow.state, event);
      follow.emit(event);
    }, () => { /* Keep the snapshot until a live status arrives if the list is unavailable. */ });
  }

  /** Opens a follow's stream: its snapshot, then every change. A failure ends it, or retries it (`interrupted`). */
  async function open(follow: Follow) {
    const { computerId, sessionId } = follow;
    const opening = {};
    const asked = Date.now();
    follow.opening = opening;
    follow.streamId = 'opening';
    try {
      // Pending requests arrive on a separate stream and can update an already displayed snapshot.
      void watchEvents(computerId).catch(error => {
        if (follows.has(follow) && follow.opening === opening)
          interrupted(follow, error instanceof RelayError ? error.code : 'unavailable', true, error instanceof RelayError ? error.retryable : undefined);
      });
      if (!follows.has(follow) || follow.opening !== opening) return;
      const request = {
        address: { kind: 'session', sessionId }, activate: true, assistantStream: true,
        ...(follow.turnWindow && { turnWindow: follow.turnWindow }),
      };
      const streamId = await link.open(computerId, 'session/follow', { request }, (body) => {
        // Frames can come before `open` returns, while the follow still says it is opening.
        if (!follows.has(follow) || follow.opening !== opening) return;
        if (body.type === 'end') return interrupted(follow, 'unavailable');
        if (body.type === 'error') {
          const error = body.error as { code?: string; message?: string; details?: { retryable?: boolean } } | undefined;
          const code = error?.code;
          if (code === 'team_verification_pending' || (code === 'dsh_unreachable' && error?.message === 'team_verification_pending'))
            return interrupted(follow, 'team_verification_pending', false, error?.details?.retryable === true);
          if (code === 'workspace_not_allowed' || code === 'request_cancelled') return interrupted(follow, DSH_ERRORS[code]);
          // DSH or its web server went away, and may come back; anything else is this session's own end.
          return interrupted(follow, code === 'dsh_closed' || code === 'dsh_unreachable' || code === 'no_web_server' ? 'unavailable' : 'not_found');
        }
        if (body.type !== 'item') return;
        const value = body.value as Record<string, unknown> | undefined;
        if (value?.type === 'snapshot') {
          retries = 0;
          follow.goalRead++;
          const projection = (value.projections as { values?: { userQuestions?: unknown } } | undefined)?.values?.userQuestions;
          follow.continued = continuedQuestionsOf(projection, sessionId, options.locale());
          follow.openQuestions = new Map(continuedQuestionsOf(projection, sessionId, options.locale(), 'open').map(call => [call.callId, call]));
          follow.lateReplies.clear();
          follow.state = { ...snapshotOf(value, follow.streams), pending: pendingFor(computerId, sessionId) };
          options.observePayload?.('snapshot', value);
          measure('snapshot', Date.now() - asked);
          follow.ready = true;
          recoverStatus(follow);
          follow.emit({ type: 'snapshot', state: follow.state });
          readGoalActivation(follow);
          return;
        }
        if (value?.type === 'event') {
          const late = lateQuestionEvent(value.event, sessionId, options.locale(), follow.openQuestions);
          if (late) {
            if ('add' in late) follow.continued = [...follow.continued.filter(call => call.callId !== late.add.callId), late.add];
            else {
              follow.continued = follow.continued.filter(call => call.callId !== late.remove);
              follow.lateReplies.delete(`continued:${encodeURIComponent(late.remove)}`);
            }
            tellFollowers(computerId, sessionId, { type: 'pending', pending: pendingFor(computerId, sessionId) });
          }
        }
        const changes =
          value?.type === 'event'
            ? eventsOf(value.event, follow.state)
            : value?.type === 'assistant-stream'
              ? streamEventsOf(value.frame, follow.streams)
              : [];
        for (const change of changes) {
          const key = `${computerId} ${sessionId}`;
          if (sent.has(key) && (change.type === 'delta' || (change.type === 'item' && change.item.kind !== 'user'))) {
            measure('reply', Date.now() - sent.get(key)!);
            sent.delete(key);
          }
          if (change.type === 'status') follow.statusRead = undefined;
          follow.state = applySessionEvent(follow.state, change);
          follow.emit(change);
          if (change.type === 'goal') readGoalActivation(follow);
        }
      });
      if (follows.has(follow) && follow.opening === opening) follow.streamId = streamId;
      // Stopped, or interrupted, while it opened.
      else link.close(computerId, streamId, true);
    } catch (error) {
      if (!follows.has(follow) || follow.opening !== opening) return;
      follow.streamId = '';
      interrupted(follow, error instanceof RelayError ? error.code : 'unavailable', false, error instanceof RelayError ? error.retryable : undefined);
    }
  }

  /** What a session's follower should show as waiting: the oldest request for it, or nothing. */
  function pendingFor(computerId: string, sessionId: string) {
    const known = events.get(computerId);
    for (const waiting of known?.waiting.values() ?? []) {
      if (waiting.agentId === sessionId) return pendingOf(waiting, known!.answered.get(waiting.eventId)?.length ?? 0);
    }
    const follow = [...follows].find(f => f.computerId === computerId && f.sessionId === sessionId);
    const late = follow?.continued[0];
    return late ? pendingOf(late, follow!.lateReplies.get(late.eventId)?.length ?? 0) : null;
  }

  function tellFollowers(computerId: string, sessionId: string, event: SessionEvent) {
    for (const follow of follows) {
      if (follow.computerId !== computerId || follow.sessionId !== sessionId) continue;
      if (event.type === 'status') follow.statusRead = undefined;
      follow.state = applySessionEvent(follow.state, event);
      follow.emit(event);
    }
  }

  async function getGoal(computerId: string, sessionId: string) {
    const value = goalViewOf(await call(computerId, 'goals/get', { agentId: sessionId }));
    if (value === undefined) throw new RelayError('unavailable');
    return value;
  }

  function publishGoalActivation(follow: Follow, activation: GoalActivationSnapshot) {
    const event: SessionEvent = { type: 'goal-activation', activation };
    follow.state = applySessionEvent(follow.state, event);
    follow.emit(event);
  }

  /** Read process-local activation only for the exact active goal revision that asked for it. */
  function readGoalActivation(follow: Follow) {
    const projected = follow.state.goal;
    if (projected?.goal.phase !== 'active') return;
    const ref: GoalRef = projected.goal;
    const read = ++follow.goalRead;
    void getGoal(follow.computerId, follow.sessionId).then((goal) => {
      if (read !== follow.goalRead || !follows.has(follow)) return;
      const current = follow.state.goal?.goal;
      if (!current || current.id !== ref.id || current.revision !== ref.revision) return;
      if (!goal || goal.id !== ref.id || goal.revision !== ref.revision || goal.phase !== 'active') return;
      publishGoalActivation(follow, { id: goal.id, revision: goal.revision, activation: goal.activation });
    }, () => {
      // An older plugin, or a session that went away, leaves activation unknown; edit and clear remain available.
    });
  }

  /** One `$events` stream per computer, opened by its first follower and kept while its link lives. */
  async function watchEvents(computerId: string) {
    if (events.has(computerId)) return;
    const watched: Events = { streamId: '', waiting: new Map(), answered: new Map() };
    events.set(computerId, watched);
    // A stream that never opened is not kept: the next follow or list opens one again.
    const opened = link.open(computerId, '$events', {}, (body) => {
      if (events.get(computerId) !== watched) return;
      // The stream ended on its own: the next follow or list opens it again.
      if (body.type === 'error' || body.type === 'end') {
        events.delete(computerId);
        const error = body.error as { code?: string; message?: string } | undefined;
        if (error?.code === 'request_cancelled' || error?.code === 'team_verification_pending' || (error?.code === 'dsh_unreachable' && error.message === 'team_verification_pending')) retryEvents(computerId);
        return;
      }
      if (body.type !== 'item') return;
      const value = body.value as Record<string, unknown> | undefined;
      if (!value) return;
      if (value.type === 'ready' && typeof value.clientId === 'string') {
        watched.clientId = value.clientId;
      } else if (value.type === 'emit' && value.event === 'api-session/status' && Array.isArray(value.args)) {
        const [sessionId, running] = value.args as [unknown, unknown];
        if (typeof sessionId === 'string') {
          tellFollowers(computerId, sessionId, { type: 'status', status: running === true ? 'running' : 'idle' });
          for (const follow of follows) if (follow.computerId === computerId && follow.sessionId === sessionId) readGoalActivation(follow);
        }
        sessionsChanged(computerId);
      } else if (value.type === 'emit' && ['api-session/added', 'api-session/activity', 'api-session/removed'].includes(String(value.event))) {
        sessionsChanged(computerId);
      } else if (value.type === 'emit' && value.event === 'goal/activation-changed' && Array.isArray(value.args)) {
        const changed = goalActivationEventOf(value.args[0]);
        if (!changed) return;
        for (const follow of follows) {
          if (follow.computerId !== computerId || follow.sessionId !== changed.sessionId) continue;
          // A live activation edge wins over any read already in flight.
          follow.goalRead++;
          publishGoalActivation(follow, changed.activation);
        }
      } else if (value.type === 'emit' && value.event === 'schedule/changed') {
        taskWatchers.get(computerId)?.forEach((onChange) => onChange());
      } else if (value.type === 'waterfall') {
        const waiting = waitingOf(value, options.locale());
        if (!waiting) return;
        watched.waiting.set(waiting.eventId, waiting);
        tellFollowers(computerId, waiting.agentId, { type: 'pending', pending: pendingFor(computerId, waiting.agentId) });
        sessionsChanged(computerId);
      } else if (value.type === 'cancel' && typeof value.eventId === 'string') {
        const waiting = watched.waiting.get(value.eventId);
        if (!waiting) return;
        watched.waiting.delete(value.eventId);
        watched.answered.delete(value.eventId);
        tellFollowers(computerId, waiting.agentId, { type: 'pending', pending: pendingFor(computerId, waiting.agentId) });
        sessionsChanged(computerId);
      }
    });
    try {
      watched.streamId = await opened;
    } catch (error) {
      if (events.get(computerId) === watched) {
        events.delete(computerId);
        if (error instanceof RelayError && RETRIED.has(error.code)) retryEvents(computerId);
      }
      throw error;
    }
  }

  function interruptWorkspace(computerId: string) {
    const watch = workspaceWatches.get(computerId);
    if (!watch || watch.paused === 'unsupported') return;
    watch.paused = undefined;
    if (watch.streamId && watch.streamId !== 'opening') link.close(computerId, watch.streamId, false);
    watch.streamId = '';
    watch.opening = undefined;
    retryLater();
  }

  async function selectPermission(computerId: string, sessionId: string, preset: string, offerId?: string) {
    const request = { sessionId, preset, ...(offerId !== undefined && { offerId }) };
    return z.object({ current: z.string() }).parse(await call(computerId, 'teamwork/selectPermission', { request })).current;
  }

  return {
    ended(computerId, reason) {
      for (const search of searches) if (search.computerId === computerId) search.stop(reason);
      recentInventory.delete(computerId);
      inventory.clear(computerId);
      const gone = events.get(computerId);
      if (gone?.streamId) link.close(computerId, gone.streamId, false);
      events.delete(computerId);
      for (const follow of [...follows]) if (follow.computerId === computerId && (follow.streamId || follow.denied)) interrupted(follow, reason);
      interruptWorkspace(computerId);
      if (RETRIED.has(reason)) retryEvents(computerId);
    },

    endedAll() {
      for (const search of searches) search.stop('unavailable');
      recentInventory.clear();
      inventory.reset();
      events.clear();
      for (const follow of [...follows]) interrupted(follow, 'unavailable');
      for (const computerId of workspaceWatches.keys()) interruptWorkspace(computerId);
      for (const id of new Set([...listWatchers.keys(), ...taskWatchers.keys()])) retryEvents(id);
    },

    reset() {
      for (const search of searches) search.stop('not_found');
      recentInventory.clear();
      inventory.reset();
      clearTimeout(retryTimer);
      retryTimer = undefined;
      retries = 0;
      eventRetries.clear();
      for (const follow of [...follows]) interrupted(follow, 'not_found');
      events.clear();
      listWatchers.clear();
      taskWatchers.clear();
      workspaceWatches.clear();
    },

    async listSessions(computerId) {
      // Replayed waiting events notify list watchers. A slow subscription must not hold up the rows.
      void watchEvents(computerId).catch(() => {}); // A later read retries a failed subscription.
      const value = await inventory(computerId);
      const watch = workspaceWatches.get(computerId);
      if (watch?.paused === 'denied') { watch.paused = undefined; openWorkspace(computerId, watch); }
      const pending = new Map<string, Pending>();
      for (const { agentId } of events.get(computerId)?.waiting.values() ?? []) {
        const next = pendingFor(computerId, agentId);
        if (next && !pending.has(agentId)) pending.set(agentId, next);
      }
      const visible = sessionsOf(value, pending);
      for (const follow of follows) if (follow.computerId === computerId && follow.denied && visible.some(session => session.id === follow.sessionId)) {
        follow.denied = false;
        void open(follow);
      }
      return visible;
    },

    watchSessions(computerId, onChange) {
      let watchers = listWatchers.get(computerId);
      if (!watchers) listWatchers.set(computerId, (watchers = new Set()));
      watchers.add(onChange);
      return () => void watchers.delete(onChange);
    },

    async searchSessions(computerId, query, signal, options): Promise<SessionContentSearch> {
      signal?.throwIfAborted();
      const streamed = await streamSearch(computerId, query, signal, options);
      signal?.throwIfAborted();
      if (streamed) return streamed;
      const result = SessionSearchSchema.parse(await call(computerId, 'session/search', { request: { query } }, signal));
      // Unary relay calls have no cancel frame; an aborted search still cannot replace a newer one.
      signal?.throwIfAborted();
      return result;
    },

    watchWorkspaces(computerId, onChange) {
      let watch = workspaceWatches.get(computerId);
      if (!watch) {
        watch = { streamId: '', projection: null, watchers: new Set() };
        workspaceWatches.set(computerId, watch);
      }
      watch.watchers.add(onChange);
      onChange(watch.projection);
      if (workspaceRetryNeeded(watch)) openWorkspace(computerId, watch);
      return () => {
        watch.watchers.delete(onChange);
        if (watch.watchers.size) return;
        if (watch.streamId && watch.streamId !== 'opening') link.close(computerId, watch.streamId, true);
        workspaceWatches.delete(computerId);
      };
    },

    follow(computerId, sessionId, onEvent, turnWindow) {
      // Tabs sharing a connection and history window need one native subscription and one history cursor.
      const existing = [...follows].find(f => f.computerId === computerId && f.sessionId === sessionId
        && f.turnWindow?.minMessages === turnWindow?.minMessages && f.turnWindow?.minTurns === turnWindow?.minTurns);
      const listeners = existing?.listeners ?? new Set<(event: SessionEvent) => void>();
      const notify = (event: SessionEvent) => onEvent(event);
      listeners.add(notify);
      const follow: Follow = existing ?? {
        turnWindow, computerId, sessionId, streamId: '', state: { ...EMPTY_SESSION }, streams: newStreams(),
        goalRead: 0, continued: [], openQuestions: new Map(), lateReplies: new Map(), ready: false, listeners, emit: event => listeners.forEach(listener => listener(event)),
      };
      if (!existing) { follows.add(follow); void open(follow); }
      else if (follow.denied) notify({ type: 'closed', reason: 'not_allowed' });
      else if (follow.ready) notify({ type: 'snapshot', state: follow.state });
      return () => {
        if (!listeners.delete(notify) || listeners.size) return;
        follows.delete(follow);
        const streamId = follow.streamId;
        if (!streamId || streamId === 'opening') return;
        link.close(computerId, streamId, true);
      };
    },

    async turnIndex(computerId, sessionId, startTurn) {
      return directoryPage.parse(await call(computerId, 'teamwork/turnIndex', { request: { sessionId, startTurn, limit: HISTORY_PAGE } }));
    },

    async sessionWindow(computerId, sessionId, anchorSeq, before, after) {
      const page = windowPage.parse(await call(computerId, 'teamwork/sessionWindow', { request: { sessionId, anchorSeq, before, after } }));
      if (page.anchorSeq !== anchorSeq || page.records[0]!.event.seq !== page.firstSeq || page.records.at(-1)!.event.seq !== page.lastSeq
        || !page.records.some(record => record.event.seq === anchorSeq)) throw new RelayError('unavailable');
      const { items } = historyOf(page);
      return { items, earlier: page.hasEarlier ? page.firstSeq : null, before: page.lastSeq + 1, hasLater: page.hasLater };
    },

    async historyPage(computerId, sessionId, beforeSeq, maxMessages) {
      const response = await readHistory(computerId, sessionId, beforeSeq, maxMessages);
      const { items, earlier } = historyOf(response);
      const records = z.object({ records: z.array(z.object({ event: z.unknown() })) }).parse(response).records;
      const markers = records.flatMap(({ event }) => {
        const parsed = turnMarker.safeParse(event);
        if (!parsed.success) return [];
        const { seq, type, data } = parsed.data;
        return [{ seq, turn: data.turn, start: type === 'turn/start' }];
      });
      return { items, earlier, markers };
    },

    async older(computerId, sessionId, signal) {
      const follow = [...follows].find(f => f.computerId === computerId && f.sessionId === sessionId && f.ready);
      if (signal?.aborted || !follow || follow.state.earlier === null) return;
      const before = follow.state.earlier;
      const opening = follow.opening;
      const response = await readHistory(computerId, sessionId, before, HISTORY_PAGE);
      // A reconnect may reuse both the follow object and the cursor. Only update this exact stream.
      if (signal?.aborted || !follows.has(follow) || !follow.ready || follow.opening !== opening || follow.state.earlier !== before) return;
      const page = historyOf(response);
      const event: SessionEvent = { type: 'older', items: page.items, earlier: page.earlier };
      follow.state = applySessionEvent(follow.state, event);
      follow.emit(event);
    },

    getGoal,

    async editGoal(computerId, sessionId, ref, objective) {
      await call(computerId, 'goals/edit', { agentId: sessionId, ref, request: { objective } });
    },

    async pauseGoal(computerId, sessionId, ref) {
      await call(computerId, 'goals/pause', { agentId: sessionId, ref });
    },

    async resumeGoal(computerId, sessionId, ref) {
      await call(computerId, 'goals/resume', { agentId: sessionId, ref });
    },

    async clearGoal(computerId, sessionId, ref) {
      await call(computerId, 'goals/clear', { agentId: sessionId, ref });
    },

    async createSession(computerId, choice = {}) {
      const teamId = choice.teamId;
      const readFolders = async () => {
        const offered = await call(computerId, 'teamwork/configuration', { request: {} }).catch(error => {
          if (teamId) throw error;
          return null;
        }) as { directories?: unknown } | null;
        const scope = directoryScopeOf(offered ?? {});
        const allowed = (path: string) => !teamId || !otherWorkspaceTeams(path, scope, teamId).length;
        return { offered, allowed, teams: scope.teamDirectories };
      };
      if (choice.workspaceId) {
        if (teamId) {
          const { allowed } = await readFolders();
          const workspace = workspaceWatches.get(computerId)?.projection?.items.find(item => item.id === choice.workspaceId);
          if (!workspace || !allowed(workspace.path)) throw new RelayError('invalid_directory');
        }
        const created = (await call(computerId, 'session/create', {
          request: { workspaceId: choice.workspaceId, ...(choice.agentPreset ? { agentPreset: choice.agentPreset } : {}) },
        })) as { sessionId?: unknown } | null;
        if (typeof created?.sessionId !== 'string') throw new RelayError('unavailable');
        // The following configuration read supplies the canonical cwd; no directory is guessed from an id.
        return { id: created.sessionId, directory: '' };
      }
      const sessions = await call(computerId, 'session/list', { _request: {} });
      const { offered, allowed, teams } = await readFolders();
      const directories = startableDirectories(sessions, Array.isArray(offered?.directories) ? offered.directories.filter((path): path is string => typeof path === 'string') : []).filter(item => allowed(item.path));
      const cwd = choice.cwd ?? defaultDirectory(directories, teams, choice.teamId);
      if (!cwd) throw new RelayError('no_directory');
      if (!directories.some(directory => directory.path === cwd)) throw new RelayError('invalid_directory');
      const created = (await call(computerId, 'session/create', { request: { cwd, ...(choice.agentPreset ? { agentPreset: choice.agentPreset } : {}) } })) as { sessionId?: unknown } | null;
      if (typeof created?.sessionId !== 'string') throw new RelayError('unavailable');
      return { id: created.sessionId, directory: directoryName(cwd) };
    },

    async fileReferences(computerId, sessionId, query, signal) {
      return fileReferenceCandidates(await call(computerId, 'fileReferences/list', { agentId: sessionId, query }, signal));
    },
    async sessionReferences(computerId, sessionId, query, signal) {
      return sessionReferenceCandidates(await call(computerId, 'sessionReferenceResolver/candidates', { agentId: sessionId, query }, signal));
    },
    async skillContext(computerId, sessionId) {
      return SkillContextSchema.parse(await call(computerId, 'teamwork/skillContext', { request: { sessionId } }));
    },
    async crossTeamTask(computerId, sessionId, input) {
      const request = { sessionId, ...CrossTeamRequestSchema.parse(input) };
      return CrossTeamResultSchema.parse(await call(computerId, 'teamwork/crossTeamTask', { request }));
    },
    async selectSkillTeam(computerId, sessionId, teamId, expectedRevision) {
      return SkillContextSchema.parse(await call(computerId, 'teamwork/selectSkillTeam', { request: { sessionId, teamId, expectedRevision } }));
    },
    async invokeSkill(computerId, sessionId, input) {
      const request = { sessionId, ...SkillRequestSchema.parse(input), attachments: [] };
      return SkillReceiptSchema.parse(await call(computerId, 'teamwork/invokeSkill', { request }));
    },
    async skillStatus(computerId, sessionId, requestId) {
      return SkillReceiptSchema.parse(await call(computerId, 'teamwork/skillStatus', { request: { sessionId, requestId } }));
    },
    async commandCatalog(computerId, sessionId) {
      return CommandCatalogSchema.parse(await call(computerId, 'teamwork/commandCatalog', { request: { sessionId } }));
    },
    async executeCommand(computerId, sessionId, input) {
      const request = { sessionId, ...CommandRequestSchema.parse(input) };
      const result = CommandResultSchema.parse(await call(computerId, 'teamwork/executeCommand', { request }));
      if (result.name !== request.name) throw new RelayError('unavailable');
      return result;
    },
    async configuration(computerId, sessionId, onWorkspaceScope) {
      const latest = recentInventory.get(computerId);
      const [sessions, models, configuration] = await Promise.all([
        latest && latest.until > Date.now() ? latest.value : inventory(computerId), call(computerId, 'session/modelCatalog', {}),
        call(computerId, 'teamwork/configuration', { request: sessionId ? { sessionId } : {} }).then(reply => {
           onWorkspaceScope?.(workspaceScopeOf(reply));
           return reply;
         }),
      ]);
      return configurationOf(sessions, models, configuration);
    },

    async listFiles(computerId, sessionId, path) {
      return FolderSchema.parse(await call(computerId, 'teamwork/listFiles', { request: { sessionId, path } }));
    },

    async searchFiles(computerId, sessionId, query) {
      return z.object({ matches: z.string().array(), truncated: z.boolean() }).parse(await call(computerId, 'teamwork/searchFiles', { request: { sessionId, query } }));
    },

    async readDocument(computerId, sessionId, path, signal) {
      const chunkSize = 128 * 1024;
      const schema = z.object({ version: z.string().min(1).max(128), size: z.number().int().positive().max(16 * 1024 * 1024),
        offset: z.number().int().nonnegative(), data: z.string().min(1).max(Math.ceil(chunkSize / 3) * 4),
        missingFonts: z.string().max(200).array().max(50).optional() });
      let result: Uint8Array | undefined;
      let version: string | undefined;
      let missingFonts: string[] = [];
      let offset = 0;
      do {
        signal?.throwIfAborted();
        const answer = await call(computerId, 'teamwork/readDocument', {
          request: { sessionId, path, offset, ...(version ? { version } : {}) },
        }).catch((error: unknown) => {
          // A plugin from before previews refuses the method itself.
          throw error instanceof RelayError && error.code === 'configuration_unsupported' ? new RelayError('preview_unsupported') : error;
        });
        const response = schema.safeParse(answer);
        signal?.throwIfAborted();
        if (!response.success) throw new RelayError('unavailable');
        const chunk = response.data;
        result ??= new Uint8Array(chunk.size);
        version ??= chunk.version;
        if (chunk.missingFonts) missingFonts = chunk.missingFonts;
        if (chunk.offset !== offset || chunk.version !== version || chunk.size !== result.length) throw new RelayError('unavailable');
        let data: Uint8Array;
        try { data = unbase64(chunk.data); } catch { throw new RelayError('unavailable'); }
        if (data.length !== Math.min(chunkSize, result.length - offset)) throw new RelayError('unavailable');
        result.set(data, offset);
        offset += data.length;
      } while (offset < result.length);
      return { bytes: result, missingFonts };
    },
    async readAttachment(computerId, sessionId, attachment, signal) {
      const chunkSize = 128 * 1024;
      const schema = z.object({
        size: z.number().int().nonnegative().max(16 * 1024 * 1024),
        offset: z.number().int().nonnegative(),
        data: z.string().max(Math.ceil(chunkSize / 3) * 4),
      });
      let result: Uint8Array | undefined;
      let offset = 0;
      do {
        signal?.throwIfAborted();
        const answer = schema.safeParse(await call(computerId, 'teamwork/readAttachment', {
          request: { sessionId, attachment, offset },
        }));
        signal?.throwIfAborted();
        if (!answer.success) throw new RelayError('unavailable');
        const chunk = answer.data;
        result ??= new Uint8Array(chunk.size);
        if (chunk.offset !== offset || chunk.size !== attachment.bytes || chunk.size !== result.length) throw new RelayError('unavailable');
        let data: Uint8Array;
        try { data = unbase64(chunk.data); } catch { throw new RelayError('unavailable'); }
        if (data.length !== Math.min(chunkSize, result.length - offset)) throw new RelayError('unavailable');
        result.set(data, offset);
        offset += data.length;
      } while (offset < result.length);
      return result!;
    },
    async readFile(computerId, sessionId, path, page) {
      return z.object({
        path: z.string(), text: z.string(), bytes: z.number(), truncated: z.boolean(),
        offset: z.number().int().nonnegative().optional(), next: z.number().int().positive().optional(), version: z.string().max(128).optional(),
      }).parse(await call(computerId, 'teamwork/readFile', { request: { sessionId, path, ...(page ? { offset: page.offset, version: page.version } : {}) } }));
    },
    async statFile(computerId, sessionId, path) {
      return z.object({ version: z.string().min(1).max(128), bytes: z.number().int().nonnegative() })
        .parse(await call(computerId, 'teamwork/statFile', { request: { sessionId, path } }));
    },
    async turnChanges(computerId, sessionId, seq) {
      const count = z.number().int().nonnegative();
      return z.object({
        turn: count, total: count, added: count, deleted: count,
        files: z.object({ path: z.string().max(4096), display: z.string().max(4096), added: count, deleted: count, binary: z.boolean().optional(), oversized: z.boolean().optional() }).array().max(200),
      }).parse(await call(computerId, 'teamwork/changes', { request: { sessionId, seq } }));
    },
    async changeDiff(computerId, sessionId, seq, index) {
      const count = z.number().int().nonnegative();
      const named = { path: z.string().max(4096), display: z.string().max(4096) };
      return z.discriminatedUnion('kind', [
        z.object({
          kind: z.literal('text'), ...named, before: z.boolean(), after: z.boolean(), coarse: z.boolean(), truncated: z.boolean(),
          hunks: z.object({ oldStart: count, oldLines: count, newStart: count, newLines: count, lines: z.string().array() }).array(),
        }),
        z.object({ kind: z.enum(['binary', 'oversized']), ...named }),
      ]).parse(await call(computerId, 'teamwork/changeDiff', { request: { sessionId, seq, index } }));
    },

    selectPermission,

    async selectModel(computerId, sessionId, selection) {
      return z.object({ selected: ModelSelectionSchema }).parse(await call(computerId, 'teamwork/selectModel', { request: { sessionId, ...selection } })).selected;
    },

    async uploadCapabilities(computerId) {
      return (
        z
          .object({ uploads: UploadLimitsSchema.nullish() })
          .parse(await call(computerId, 'teamwork/configuration', { request: {} })).uploads ?? null
      );
    },
    async startUpload(computerId, sessionId, name, bytes) {
      return z
        .object({
          uploadId: z.string(),
          chunkBytes: z
            .number()
            .int()
            .positive()
            .max(256 * 1024),
        })
        .parse(await call(computerId, 'teamwork/uploadStart', { request: { sessionId, name, bytes } }));
    },
    async uploadChunk(computerId, sessionId, uploadId, offset, data) {
      return z
        .object({ received: z.number().int().nonnegative() })
        .parse(await call(computerId, 'teamwork/uploadChunk', { request: { sessionId, uploadId, offset, data } }))
        .received;
    },
    async finishUpload(computerId, sessionId, uploadId) {
      return z
        .object({
          receiptId: z.string(),
          file: z.object({ attachmentId: z.string(), name: z.string(), bytes: z.number().int().nonnegative() }),
        })
        .parse(await call(computerId, 'teamwork/uploadFinish', { request: { sessionId, uploadId } }));
    },
    async cancelUpload(computerId, sessionId, uploadId) {
      await call(computerId, 'teamwork/uploadCancel', { request: { sessionId, uploadId } });
    },
    async cancel(computerId, sessionId) {
      await call(computerId, 'session/cancel', { request: { sessionId } });
    },

    // Pins and archives change no session, so nothing of DSH's says so: the lists watching read themselves again.
    async renameSession(computerId, sessionId, title) {
      const renamed = z.object({ title: z.string() }).parse(await call(computerId, 'session/rename', { request: { sessionId, title } }));
      sessionsChanged(computerId);
      return renamed.title;
    },

    async pinSession(computerId, sessionId, pinned) {
      await call(computerId, pinned ? 'workspace/pinSession' : 'workspace/unpinSession', { request: { sessionId } });
      sessionsChanged(computerId);
    },

    async archiveSession(computerId, sessionId, archived) {
      await call(computerId, archived ? 'workspace/archiveSession' : 'workspace/unarchiveSession', { request: { sessionId } });
      sessionsChanged(computerId);
    },

    async listTasks(computerId) {
      return tasksOf(await call(computerId, 'schedule/catalog', {}));
    },

    watchTasks(computerId, onChange) {
      let watchers = taskWatchers.get(computerId);
      if (!watchers) taskWatchers.set(computerId, (watchers = new Set()));
      watchers.add(onChange);
      // The change comes on the computer's $events; a stream that cannot open now opens with the next list or follow.
      void watchEvents(computerId).catch(() => {});
      return () => void watchers.delete(onChange);
    },

    async createTask(computerId, input) {
      return taskResult(await call(computerId, 'schedule/create', { request: input }));
    },

    async updateTask(computerId, task, patch) {
      return taskResult(await call(computerId, 'schedule/edit', { request: { id: task.id, action: 'update', patch, expectedUpdatedAt: task.updatedAt } }));
    },

    async deleteTask(computerId, task) {
      deletedResult(await call(computerId, 'schedule/edit', { request: { id: task.id, action: 'delete', expectedUpdatedAt: task.updatedAt } }));
    },

    async runTask(computerId, taskId) {
      return taskResult(await call(computerId, 'schedule/run', { request: { id: taskId } }));
    },

    async taskHistory(computerId, taskId, before) {
      return historyResult(await call(computerId, 'schedule/history', { request: { id: taskId, limit: TASK_HISTORY_PAGE, ...(before ? { before } : {}) } }));
    },

    async listCatalogue(computerId, teamId) {
      return catalogueOf(await call(computerId, 'teamwork/catalogue', { request: { teamId } }));
    },

    async prompt(computerId, sessionId, text, attachments, mode: PromptMode = 'queue') {
      const key = `${computerId} ${sessionId}`;
      sent.set(key, Date.now());
      // A message that did not go has no answer to time.
      await call(computerId, 'session/prompt', {
        request: {
          requestId: attachments?.requestId ?? options.nextId(),
          sessionId,
          mode,
          content: [
            ...(text.trim() ? [{ type: 'text', text }] : []),
            ...(attachments?.receipts ?? []).map((receiptId) => ({ type: 'file', receiptId })),
          ],
        },
      }).catch((error: unknown) => {
        sent.delete(key);
        throw error;
      });
    },

    async updateQueue(computerId, sessionId, itemId, action) {
      await call(computerId, 'session/updateQueue', { request: { sessionId, itemId, action } });
    },

    async answer(computerId, sessionId, pendingId, answer: Answer) {
      const watched = events.get(computerId);
      const eventId = pendingId.split('#')[0]!;
      const follow = [...follows].find(f => f.computerId === computerId && f.sessionId === sessionId && f.ready);
      const live = watched?.waiting.get(eventId);
      const late = !live && follow?.continued.find(call => call.eventId === eventId);
      const waiting = live || late;
      const replies = late ? follow!.lateReplies : watched?.answered;
      if ((!late && !watched?.clientId) || !waiting || !replies || waiting.agentId !== sessionId || pendingFor(computerId, sessionId)?.id !== pendingId) throw new RelayError('stale');
      let value: unknown;
      if (waiting.kind === 'questions' && answer.kind === 'question') {
        const previous = replies.get(eventId) ?? [];
        const question = waiting.questions[previous.length]!;
        const custom = answer.custom?.trim();
        if ((!question.multiSelect && answer.selected.length > 1) || new Set(answer.selected).size !== answer.selected.length ||
            answer.selected.some(id => !question.options.some(option => option.id === id)) ||
            (question.intent && (custom || answer.selected.length !== 1))) throw new RelayError('stale');
        const selected = [...previous, { selected: custom && !question.multiSelect ? [] : answer.selected, ...(custom && { custom }) }];
        if (selected.length < waiting.questions.length) {
          replies.set(eventId, selected);
          // The list shows the next question of the batch too.
          sessionsChanged(computerId);
          return tellFollowers(computerId, sessionId, { type: 'pending', pending: pendingFor(computerId, sessionId) });
        }
        value = questionsResult(waiting, selected);
      } else if (waiting.kind === 'approval' && answer.kind === 'approval') {
        if (answer.approve && answer.fullAccessOffer) {
          const { preset, id, callId } = answer.fullAccessOffer;
          if (!callId || callId !== waiting.callId || !id || preset !== 'danger-full-access') throw new RelayError('stale');
          const current = await selectPermission(computerId, sessionId, preset, id);
          if (current !== preset || events.get(computerId) !== watched || watched?.waiting.get(eventId) !== live ||
              pendingFor(computerId, sessionId)?.id !== pendingId) throw new RelayError('stale');
        }
        value = approvalResult(answer.approve);
      } else {
        throw new RelayError('stale');
      }
      let stale = false;
      if (late) {
        const accepted = await call(computerId, 'userQuestions/answer', { agent: sessionId, callId: late.callId, answer: value });
        stale = accepted !== true;
        follow!.continued = follow!.continued.filter(call => call.eventId !== eventId);
      } else {
        await call(computerId, '$events/result', { clientId: watched!.clientId, eventId, outcome: { kind: 'result', value } });
        watched!.waiting.delete(eventId);
      }
      replies.delete(eventId);
      sessionsChanged(computerId);
      tellFollowers(computerId, sessionId, { type: 'pending', pending: pendingFor(computerId, sessionId) });
      if (stale) throw new RelayError('stale');
    },
  };
}
