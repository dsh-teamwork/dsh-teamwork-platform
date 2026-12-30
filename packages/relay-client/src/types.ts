/**
 * What a client (the phone app, the web console) needs from a member's computers. Screens are written against
 * `RelayClient`; its implementation (`live.ts`) carries the frames in docs/tech/relay.md ("Frames") and reads DSH's
 * Remote API into these shapes (`dsh.ts`). They are the clients', not the wire's.
 */
import type { GoalActivationSnapshot, GoalProjection, GoalRef, GoalView } from './goal';
import type { AutomationTask, Reminder, TaskHistory, TaskInput, TaskPatch } from './schedule';
import type { Identity } from './secure-channel';
import type { SlashPort } from './slash';

/**
 * Where a client keeps its keys: its E2EE identity, the relay credential that admits this handset (separate from the
 * identity, and seen by the relay), and each computer's pinned key.
 */
export interface DeviceKeys {
  identity(): Promise<Identity>;
  relayKey(session: { server: string; token?: string }): Promise<string>;
  peer(id: string): Promise<string | undefined>;
  trust(id: string, key: string): Promise<void>;
  forget(id: string): Promise<void>;
}

/** A member's computer's operating system, as its plugin reports it to the relay. */
export const HOST_OS = ['macos', 'windows', 'linux'] as const;
export type HostOs = (typeof HOST_OS)[number];

/** How a client names an operating system: a product name, the same in every language. */
export const HOST_OS_NAMES: Record<HostOs, string> = { macos: 'macOS', windows: 'Windows', linux: 'Linux' };

export interface Computer {
  /** The pairing's id: every frame for this computer names it. */
  id: string;
  /** The machine's name, as its DSH reported it. */
  name: string;
  /** Its operating system; null from a plugin too old to report one. */
  os: HostOs | null;
  /** Whether its DSH holds a connection to the relay right now. */
  online: boolean;
  /** When its DSH last connected to the relay (ISO), to say how long it has been away; null when never known. */
  lastSeenAt: string | null;
  /** A locally pinned desktop identity exists; routing status alone does not grant trust. */
  verified?: boolean;
  /** Whether the relay notifies this phone when the agent on it waits; the token itself never comes back. */
  push: boolean;
  /** The relay host the pairing reaches. */
  hostId: string;
}

/**
 * One of the member's own computers (`GET /relay/hosts`), paired with this device or not: what a switcher offers to
 * pair.
 */
export interface OwnComputer {
  webOnline?: boolean;
  /** The relay host's id. */
  hostId: string;
  name: string;
  os: HostOs | null;
  online: boolean;
  /** When its DSH last connected to the relay (ISO). */
  lastSeenAt: string;
  dshVersion: string;
  /** The Teamwork plugin's version; null from a plugin too old to report it. */
  pluginVersion: string | null;
  /** Whether this device holds a confirmed pairing to it. */
  paired: boolean;
}

export interface Pairing {
  id: string;
  hostName: string;
  status: 'pending' | 'confirmed';
  safetyCode?: string;
  verificationError?: boolean;
}

export type SessionStatus = 'running' | 'idle';

/** The DSH workspace that lists a session: its id and title, its place among the workspaces and the session's among its sessions, both DSH's own order. */
export interface SessionWorkspace {
  /** Registered parent folders from root to nearest. Older hosts omit this. */
  ancestors?: { id: string; title: string; index: number }[];
  id: string;
  title: string;
  index: number;
  position: number;
}

export interface SessionSummary {
  id: string;
  title: string;
  status: SessionStatus;
  /** ISO time of the last change. */
  updatedAt: string;
  /** The last part of the session's working directory: the project it works in. */
  directory: string;
  /** What the agent waits on the member for, a question or an approval, or null: the list answers it in place. */
  pending: Pending | null;
  /** A running turn's progress (the plugin's `teamworkStep`): its tool calls so far and what the latest works on; null when idle or not reported. */
  step: { count: number; tool: string; target: string } | null;
  /**
   * Where DSH's sidebar lists it (the plugin's `teamwork` mark on `session/list`): pinned, archived, and the workspace
   * that lists it, or null under Ungrouped. Null from a plugin too old to mark its list, which cannot rename, pin or
   * archive either.
   */
  marks: { pinned: boolean; archived: boolean; workspace: SessionWorkspace | null } | null;
}

/** One registered DSH workspace from `workspace/follow`, including members that have not reached `session/list` yet. */
export interface WorkspaceRegistryEntry {
  id: string;
  title: string;
  path: string;
  sessionIds: readonly string[];
  createdAt: string;
  updatedAt: string;
}

/** The complete Workspace registry projection; unlike list marks, it also accounts for empty Workspaces. */
export interface WorkspaceProjection {
  items: readonly WorkspaceRegistryEntry[];
  pinned: readonly string[];
  archived: readonly string[];
}

/** Cumulative, ranked content hits. Older hosts omit index coverage and highlighting. */
export interface SessionContentSearch {
  items: readonly {
    sessionId: string;
    snippet: string;
    title?: string;
    field?: string;
    /** UTF-16 offsets in snippet, with an exclusive end. */
    highlights?: readonly { start: number; end: number }[];
  }[];
  available?: boolean;
  complete?: boolean;
  progress?: string;
  hasMore: boolean;
}

/** A folder of a session's working directory (the plugin's `src/phone-files.ts`); paths are relative, with `/`. */
export interface FolderListing {
  path: string;
  entries: { name: string; kind: 'file' | 'directory'; bytes?: number }[];
  truncated: boolean;
}

/**
 * A page of a text file of a session's working directory, 256 KiB at most, from byte `offset`; `bytes` is the whole
 * file's size. `truncated` says more follows, from `next`. `version` is the file's, for asking the following page of
 * the same file and noticing a change (`statFile`); a plugin from before 0.23.0 sends neither and reads only the start.
 */
export interface FileText {
  path: string;
  text: string;
  bytes: number;
  truncated: boolean;
  offset?: number;
  next?: number;
  version?: string;
}

/** A previewable file's bytes; `missingFonts` are the font families the computer's Office Kit lacked to render it. */
export interface DocumentBytes {
  bytes: Uint8Array;
  missingFonts: string[];
}

/** What one turn changed, as DSH records it (the plugin's `teamwork/changes`): the files with their line counts. */
export interface TurnChanges {
  turn: number;
  /** Every changed file, past the 200 listed. */
  total: number;
  added: number;
  deleted: number;
  files: { path: string; display: string; added: number; deleted: number; binary?: boolean; oversized?: boolean }[];
}

/** DSH's comparison of one changed file before and after its turn (`teamwork/changeDiff`). */
export type FileDiff =
  | {
    kind: 'text';
    path: string;
    display: string;
    /** Whether the file existed before the turn, and after it. */
    before: boolean;
    after: boolean;
    /** Every line shown replaced: DSH's comparison ran out of time. */
    coarse: boolean;
    /** Cut to fit one message. */
    truncated: boolean;
    hunks: { oldStart: number; oldLines: number; newStart: number; newLines: number; lines: string[] }[];
  }
  | { kind: 'binary' | 'oversized'; path: string; display: string };

export type ToolStatus = 'running' | 'done' | 'failed' | 'denied' | 'stopped';

/** One entry in DSH's current, whole-list-replaced `todos` session projection. */
export interface TodoItem {
  content: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface FileTarget { path: string; line?: number }

export interface ToolDetail {
  output: string;
  truncated: boolean;
  exitCode?: number;
}

export interface ToolResult {
  output: string;
  outputLength: number;
  /** Joined blocks are a preview, never a native single-text job receipt. */
  joinedBlocks?: true;
  /** Keep the create receipt when its write call is on a preceding page. */
  createdFile?: true;
  tail?: string;
  isError: boolean;
  code?: string;
  reason?: string;
  reasonClipped?: true;
  file?: FileTarget;
  artifact?: PublishedArtifact;
}

/** One durable attachment a user message carries, with the facts the store verifies when reading it. */
export type ConversationAttachment =
  | { kind: 'file'; attachmentId: string; name: string; bytes: number }
  | {
    kind: 'image'; attachmentId: string; name: string; bytes: number;
    mediaType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'; width: number; height: number;
    originalDimensions?: { width: number; height: number };
  };

export type ConversationItem =
  /** The member's turn; one an automation task delivered carries its `reminders`, and `text` is their instructions. */
  | { kind: 'user'; id: string; text: string; createdAt?: string; attachments?: ConversationAttachment[]; reminders?: Reminder[];
      /** Older Host messages identify a skill invocation but carry no destination snapshot. */
      teamworkSkill?: true;
      /** Display snapshot from the Host at invocation, never inferred from text or the current session binding. */
      teamwork?: { id: string; name: string; icon?: string | null } }
  | { kind: 'assistant'; id: string; text: string; createdAt?: string; reasoning?: string; turn?: number; streaming?: true; interrupted?: true }
  | { kind: 'deliverable'; id: string; turn: number; file: FileTarget; description?: string }
  /** DSH summarised what a turn changed (`workspace/changes`); `seq` asks the computer for it (`turnChanges`). */
  | { kind: 'changes'; id: string; turn: number; seq: number }
  /** `summary` is what the call acts on (its command, path, query or address); `description` is the agent's own line saying why, when it gave one. */
  | { kind: 'tool'; id: string; name: string; summary: string; description?: string; status: ToolStatus; turn?: number; file?: FileTarget; background?: true; detail?: ToolDetail;
      /** The job observed by job_output, independent of whether the read itself succeeded. */
      jobStatus?: 'running' | 'stopping' | 'completed' | 'killed' | 'failed';
      /** Decoded input length in 1024-character units, not bytes written. */
      inputKB?: number;
      /** Pending write only: the numeric count to join with a future create receipt. */
      inputLines?: number;
      added?: number; removed?: number }
  /** A result whose call was outside the loaded history window. */
  | { kind: 'tool-result'; id: string; callId: string; result: ToolResult }
  | { kind: 'turn-start'; id: string; turn: number; time: number }
  | { kind: 'turn-end'; id: string; turn: number; completed: boolean; time?: number }
  /** An artifact the agent published with `teamwork_artifact` (the platform's docs/tech/artifacts.md), after the tool that did. */
  | { kind: 'artifact'; id: string; artifact: PublishedArtifact }
  /**
   * A turn that ended in an error: DSH's own message, which the screen shows,
   * and `noModel` when the session had no model to call, which it explains.
   */
  | { kind: 'failed'; id: string; message: string; noModel: boolean };

/** What `teamwork_artifact` reports, in its result's `meta.teamworkArtifact`. */
export interface PublishedArtifact {
  teamId: string;
  artifactId: string;
  version: number;
  title: string;
  kind: 'html' | 'svg';
}

/** Something the agent is waiting on the member for. At most one at a time. */
export type Pending =
  | { kind: 'question'; id: string; question: string; header?: string; detail?: string; subject?: string; intent?: 'approval' | 'plan-review'; multiSelect?: boolean; progress?: { current: number; total: number }; options: { id: string; label: string; description?: string; action?: 'approve' | 'reject' | 'always' }[] }
  | { kind: 'approval'; id: string; callId?: string; title: string; detail: string };

export type QuestionReply = { selected: string[]; custom?: string };
export type Answer = ({ kind: 'question' } & QuestionReply) | { kind: 'approval'; approve: boolean; fullAccessOffer?: NonNullable<import('./session-config').SessionConfiguration['permissions']>['fullAccessOffer'] };

/** Where DSH places a prompt: after the current Turn, or beside its current Step as steering. */
export type PromptMode = 'queue' | 'steer';

/** A native pending inbox occurrence; non-text parts are retained and cannot be edited as plain text. */
export interface QueuedPrompt {
  id: string;
  target: 'next-turn' | 'next-step';
  text: string;
  editable: boolean;
}

/**
 * A session as a screen draws it. `Closed` is why a client's stream ended for good, in that client's own words: the
 * relay's codes here, another reason for a session the hosted edition reaches through its server.
 */
export interface SessionState<Closed = RelayErrorCode> {
  status: SessionStatus;
  items: ConversationItem[];
  /** Native pending input; absent when the host supplies no inbox projection. */
  queue?: QueuedPrompt[];
  pending: Pending | null;
  /** The agent's current task list; null before its first write and when a new turn clears it. */
  todos: TodoItem[] | null;
  /** The session's durable goal projection, or null before creation and after a clear. */
  goal: GoalProjection | null;
  /** Process-local continuation activation, matched to the goal by id and revision. */
  goalActivation: GoalActivationSnapshot;
  /** Set once the stream has ended for good; the screen says why. */
  closed: Closed | null;
  closedRetryable?: boolean;
  /** The event older history is read before (`RelayClient.older`), or null when the items begin at the session's start. */
  earlier: number | null;
}

/** What one frame changes in a session (`eventsOf`, `streamEventsOf` in `dsh.ts`), folded in by `applyChange`. */
export type SessionChange =
  /** An item added, or replaced when its id is already there. */
  | { type: 'item'; item: ConversationItem }
  /** Streamed text appended to an assistant item. */
  | { type: 'delta'; id: string; text: string; reasoning?: true; turn?: number }
  | { type: 'discard-draft'; id: string }
  | { type: 'status'; status: SessionStatus }
  | { type: 'queue'; queue: QueuedPrompt[] }
  /** The current whole task list, never a per-item patch. */
  | { type: 'todos'; todos: TodoItem[] | null }
  /** The whole durable goal value after a mutation, admitted round or clear. */
  | { type: 'goal'; goal: GoalProjection | null }
  /** A process-local activation edge addressed to one exact goal revision. */
  | { type: 'goal-activation'; activation: GoalActivationSnapshot };

/** What `follow` delivers, in order. `applySessionEvent` (session.ts) folds them into a `SessionState`. */
export type SessionEvent =
  /** The whole state, first on every follow. */
  | { type: 'snapshot'; state: SessionState }
  | SessionChange
  | { type: 'pending'; pending: Pending | null }
  /** Items from before the oldest shown, read by `RelayClient.older`. */
  | { type: 'older'; items: ConversationItem[]; earlier: number | null }
  | { type: 'closed'; reason: RelayErrorCode; retryable?: boolean };

/**
 * What a client times, in milliseconds, for whoever is measuring the route (a developer on a real network):
 * `socket` from dialling to the relay's welcome, `channel` from asking for a computer's encrypted channel to its being
 * usable, `snapshot` from opening a session's follow to its snapshot, `call` one call's round trip, and `reply` from
 * sending a message to the first of the agent's answer. Nothing is sent anywhere.
 */
export type TimingName = 'socket' | 'channel' | 'snapshot' | 'call' | 'reply';
export type Measure = (name: TimingName, ms: number) => void;

export type RelayErrorCode =
  | 'offline'
  | 'not_found'
  | 'outside_workspace'
  | 'busy'
  | 'stale'
  | 'unavailable'
  | 'no_directory'
  | 'request_cancelled'
  | 'not_allowed'
  | 'team_verification_pending'
  | 'invalid_directory'
  | 'configuration_unsupported'
  | 'model_unavailable'
  | 'not_authenticated'
  | 'preset_changed'
  | 'preset_unavailable'
  | 'invalid_request'
  | 'not_text'
  | 'file_type'
  | 'image_too_large'
  | 'image_model_unsupported'
  | 'camera_permission'
  | 'file_name'
  | 'file_too_large'
  | 'document_too_large'
  | 'document_empty'
  | 'preview_unavailable'
  | 'preview_unsupported'
  | 'invalid_upload'
  | 'upload_expired'
  | 'upload_failed'
  | 'upload_cancelled'
  | 'upload_unsupported'
  | 'send_uncertain'
  | 'device_verification_required'
  | 'device_key_changed'
  | 'locked'
  /** Automation tasks: another device changed it since it was read; it already ended. */
  | 'schedule_conflict'
  | 'schedule_ended'
  /** DSH refused a task's input; `RelayError.detail` is DSH's own reason (`invalid_rule`, `not_future`, …). */
  | 'schedule_invalid'
  /** A task's session is archived, so nothing is delivered to it. */
  | 'target_archived';

/**
 * Where a computer's PIN lock stands (the server's `docs/tech/relay.md`, "The PIN"): open, asked for (or asked
 * to be set), refused with the tries left, or locked until cleared on that computer. Undefined until it says.
 */
export type PinState =
  | { kind: 'unlocked' }
  | { kind: 'required'; set: boolean }
  | { kind: 'wrong'; left: number }
  | { kind: 'locked' }
  | { kind: 'invalid' };

export class RelayError extends Error {
  constructor(readonly code: RelayErrorCode, readonly detail?: string, readonly retryable?: boolean) {
    super(code);
    this.name = 'RelayError';
  }
}

/** DSH's native history window stops at a turn boundary after both minima are met. */
export interface TurnWindow { minMessages: number; minTurns: number }

export interface RelayClient extends SlashPort {
  /** Ends this account's socket, calls and streams before another account can connect. */
  reset(): void;
  /**
   * Asks the relay at once whether the open socket still carries frames, as the app does when it comes back to the
   * foreground; a socket that does not answer is replaced, and follows open again.
   */
  checkConnection(): void;
  /** The member's paired computers: confirmed pairings only. */
  listComputers(): Promise<Computer[]>;
  /**
   * Calls `onChange` whenever one of the member's computers connects or leaves, and after the socket comes back from
   * a drop (what changed meanwhile was not heard), so a screen lists them again instead of asking on a timer. It
   * keeps the relay's socket open while anyone watches.
   */
  watchComputers(onChange: () => void): () => void;
  /** The member's own computers, paired with this device or not; none from a server too old to list them to an app. */
  listHosts(): Promise<OwnComputer[]>;
  renameHost(hostId: string, name: string): Promise<void>;
  /**
   * Redeems the code a computer's Teamwork panel shows; the pairing then waits
   * for the member to confirm it on that computer. Rejects
   * `not_found` for a wrong, spent or expired code, or one shown on someone
   * else's computer.
   */
  pair(code: string, deviceName: string, expectedKey?: string): Promise<Pairing>;
  confirmPairing(id: string): Promise<void>;
  /** A computer's PIN lock as it last said, and every change from now on; returns the unsubscribe. */
  watchPin(computerId: string, onChange: (state: PinState | undefined) => void): () => void;
  /** Gives the PIN; resolves with the computer's answer. */
  unlock(computerId: string, pin: string): Promise<PinState>;
  /** Sets a first PIN, or a new one with the old; resolves with the computer's answer. */
  setPin(computerId: string, pin: string, old?: string): Promise<PinState>;
  /** The exact pairing just submitted, including pending; null after refusal or revocation. */
  getPairing(id: string): Promise<Pairing | null>;
  /** Disconnects this phone from one computer, after the member confirms. */
  revokeComputer(id: string): Promise<void>;
  /** Whether the signed-in server delivers notifications at all; a self-hosted one never does. */
  offersPush(): Promise<boolean>;
  /**
   * Turns one computer's notifications on with this phone's token and
   * language, or off with null. Rejects `not_found` once the pairing is gone.
   */
  setPush(id: string, push: { pushToken: string; locale?: string } | null): Promise<void>;
  /** A computer's sessions, newest change first. Rejects `offline` when its DSH is not connected. */
  listSessions(computerId: string): Promise<SessionSummary[]>;
  /**
   * Creates with a native Workspace id, or an exact known directory, and native preset; an omitted folder
   * is the team's default workspace on the computer (`defaultDirectory`), and an
   * omitted preset the desktop default. Model changes are a separate
   * acknowledged session-only operation.
   */
  createSession(
    computerId: string,
    options?: Pick<import('./session-config').SessionOptions, 'cwd' | 'workspaceId' | 'agentPreset' | 'teamId'>,
  ): Promise<{ id: string; directory: string }>;
  configuration(computerId: string, sessionId?: string, onWorkspaceScope?: (scope: import('./session-config').WorkspaceScope) => void): Promise<import('./session-config').SessionConfiguration>;
  selectModel(
    computerId: string,
    sessionId: string,
    selection: import('./session-config').ModelSelection,
  ): Promise<import('./session-config').ModelSelection>;
  uploadCapabilities(computerId: string): Promise<import('./uploads').UploadLimits | null>;
  startUpload(
    computerId: string,
    sessionId: string,
    name: string,
    bytes: number,
  ): Promise<{ uploadId: string; chunkBytes: number }>;
  uploadChunk(computerId: string, sessionId: string, uploadId: string, offset: number, data: string): Promise<number>;
  finishUpload(
    computerId: string,
    sessionId: string,
    uploadId: string,
  ): Promise<Omit<import('./uploads').UploadedFile, 'uploadId'>>;
  cancelUpload(computerId: string, sessionId: string, uploadId: string): Promise<void>;
  /** Paths and other sessions offered by the computer's native @ picker, without their contents. */
  fileReferences(computerId: string, sessionId: string, query: string, signal?: AbortSignal): Promise<import('./references').ReferenceCandidate[]>;
  sessionReferences(computerId: string, sessionId: string, query: string, signal?: AbortSignal): Promise<import('./references').ReferenceCandidate[]>;
  /** One folder of a session's working directory ("" is the directory itself), folders first; read only. */
  listFiles(computerId: string, sessionId: string, path: string): Promise<FolderListing>;
  /** Files under a session's working directory whose name holds `query`, nearest first. */
  searchFiles(computerId: string, sessionId: string, query: string): Promise<{ matches: string[]; truncated: boolean }>;
  /**
   * A page of a text file under a session's working directory: its first 256 KiB, or the page from `page.offset` of
   * `page.version`, which another version of the file refuses as `invalid_request`; a binary one is `not_text`, and
   * one outside the working directory `outside_workspace`.
   */
  readFile(computerId: string, sessionId: string, path: string, page?: { offset: number; version: string }): Promise<FileText>;
  /** A file's version and size, to notice a change; a plugin from before 0.23.0 is `configuration_unsupported`. */
  statFile(computerId: string, sessionId: string, path: string): Promise<{ version: string; bytes: number }>;
  /** What the turn a `changes` item names changed; `configuration_unsupported` from a plugin before 0.23.0. */
  turnChanges(computerId: string, sessionId: string, seq: number): Promise<TurnChanges>;
  /** DSH's comparison of one file of a turn's changes, by its place in `turnChanges`' files. */
  changeDiff(computerId: string, sessionId: string, seq: number, index: number): Promise<FileDiff>;
  /**
   * A PDF, a workbook or (from plugin 0.23.0) an image under a session's working directory, or a Word or PowerPoint
   * file as the PDF the computer's Office Kit renders: its bytes, read in versioned 128 KiB ranges, at most 16 MiB. A plugin from before previews is
   * `preview_unsupported`; `signal` stops asking for further ranges.
   */
  readDocument(computerId: string, sessionId: string, path: string, signal?: AbortSignal): Promise<DocumentBytes>;
  /** Reads a message's immutable attachment from the computer in verified 128 KiB ranges; `signal` stops further ranges. */
  readAttachment(computerId: string, sessionId: string, attachment: ConversationAttachment, signal?: AbortSignal): Promise<Uint8Array>;
  /** Switches an idle session's permission preset (one of `configuration`'s `permissions`), and returns the one now in force. */
  selectPermission(computerId: string, sessionId: string, preset: string): Promise<string>;
  /** Stops the agent's current turn; what it already did stays. */
  cancel(computerId: string, sessionId: string): Promise<void>;
  /** Gives a session the title the member typed (DSH's `session/rename`), and returns it as DSH settled it. */
  renameSession(computerId: string, sessionId: string, title: string): Promise<string>;
  /** Pins a session ahead of the others, or unpins it, in DSH's sidebar as in every list. */
  pinSession(computerId: string, sessionId: string, pinned: boolean): Promise<void>;
  /** Archives a session, hidden from the lists until shown, or restores it; a running one is refused as `busy`. */
  archiveSession(computerId: string, sessionId: string, archived: boolean): Promise<void>;
  /**
   * Called whenever a session of the computer starts or stops running, or
   * starts or stops waiting on the member, so a list can read itself again.
   * Returns a function that stops the calls.
   */
  watchSessions(computerId: string, onChange: () => void): () => void;
  /** Searches native Session content; abort fences a superseded answer even on a link without unary cancellation. */
  searchSessions(computerId: string, query: string, signal?: AbortSignal, options?: {
    onProgress?: (content: SessionContentSearch) => void;
    archived?: 'exclude' | 'include' | 'only';
  }): Promise<SessionContentSearch>;
  /**
   * Follows DSH's Workspace registry, including empty Workspaces and live pin/archive changes. Null means the plugin
   * does not offer `workspace/follow`; callers then use the marks on `session/list`.
   */
  watchWorkspaces(computerId: string, onChange: (projection: WorkspaceProjection | null) => void): () => void;
  /** Follows one session: a snapshot, then every change, a reply's text as it is written. Returns a function that stops following. */
  follow(computerId: string, sessionId: string, onEvent: (event: SessionEvent) => void, turnWindow?: TurnWindow): () => void;
  /** Reads the live goal, including its process-local activation; null when no goal is current. */
  getGoal(computerId: string, sessionId: string): Promise<GoalView | null>;
  /** Replaces a goal objective using the exact current CAS ref. */
  editGoal(computerId: string, sessionId: string, ref: GoalRef, objective: string): Promise<void>;
  /** Pauses an active goal and disarms automatic continuation. */
  pauseGoal(computerId: string, sessionId: string, ref: GoalRef): Promise<void>;
  /** Resumes and arms a paused, blocked or active-but-disarmed goal. */
  resumeGoal(computerId: string, sessionId: string, ref: GoalRef): Promise<void>;
  /** Clears the current goal while retaining its durable history. */
  clearGoal(computerId: string, sessionId: string, ref: GoalRef): Promise<void>;
  /**
   * Reads the history before a followed session's oldest item (its `earlier`), delivered to its followers as an
   * `older` event. An aborted read or a changed subscription discards the response.
   */
  older(computerId: string, sessionId: string, signal?: AbortSignal): Promise<void>;
  /** Optional web directory. Start zero requests the most recent turns. */
  turnIndex?(computerId: string, sessionId: string, startTurn: number): Promise<{
    totalTurns: number;
    latestSeq: number;
    items: { turn: number; promptSeq: number; startSeq: number; endSeq?: number; timestamp?: number; prompt: string; response: string }[];
  }>;
  sessionWindow?(computerId: string, sessionId: string, anchorSeq: number, before: number, after: number): Promise<{
    items: ConversationItem[]; earlier: number | null; before: number; hasLater: boolean;
  }>;
  /** A detached read. Never advances the cursor used by follow/older. */
  historyPage?(computerId: string, sessionId: string, beforeSeq: number, maxMessages: number): Promise<{
    items: ConversationItem[];
    earlier: number | null;
    markers: { seq: number; turn: number; start: boolean }[];
  }>;
  /** Sends the member's message after the current Turn, or as steering beside its current Step. */
  prompt(
    computerId: string,
    sessionId: string,
    text: string,
    attachments?: { requestId: string; receipts: string[] },
    mode?: PromptMode,
  ): Promise<void>;
  /** Mutates only an occurrence still in the native inbox; consumed items are rejected as stale. */
  updateQueue(computerId: string, sessionId: string, itemId: string, action: { kind: 'remove' | 'steer' } | { kind: 'edit'; content: { type: 'text'; text: string }[] }): Promise<void>;
  /** Answers the pending question or approval `pendingId`. Rejects `stale` if it is no longer pending. */
  answer(computerId: string, sessionId: string, pendingId: string, answer: Answer): Promise<void>;
  /** The computer's automation tasks, active first (the server's docs/tech/automation-tasks.md). */
  listTasks(computerId: string): Promise<AutomationTask[]>;
  /** Called whenever one of the computer's tasks changes, wherever it was changed, so a list can read itself again. Returns a function that stops the calls. */
  watchTasks(computerId: string, onChange: () => void): () => void;
  /** Saves a new task; `schedule_invalid` with DSH's reason when DSH refuses its input. */
  createTask(computerId: string, input: TaskInput): Promise<AutomationTask>;
  /** Changes, pauses (`active: false`) or resumes a task as it was read; `schedule_conflict` if it changed since. */
  updateTask(computerId: string, task: Pick<AutomationTask, 'id' | 'updatedAt'>, patch: TaskPatch): Promise<AutomationTask>;
  /** Deletes a task as it was read, with its saved deliveries; the sessions it delivered to stay. */
  deleteTask(computerId: string, task: Pick<AutomationTask, 'id' | 'updatedAt'>): Promise<void>;
  /** Delivers a task now, paused or not, without moving its next run; `busy` while a delivery of it is still pending. */
  runTask(computerId: string, taskId: string): Promise<AutomationTask>;
  /** One page of a task's deliveries, newest first; `before` is the previous page's cursor. */
  taskHistory(computerId: string, taskId: string, before?: string): Promise<TaskHistory>;
  /** A team's plugins and skills as the computer has them, recommended first (the server's ADR 0098). */
  listCatalogue(computerId: string, teamId: string): Promise<CatalogueItem[]>;
}

/** How a computer keeps a team plugin or skill: always the latest version, or one version pinned. */
export type CatalogueKeep = { mode: 'latest' } | { mode: 'pinned'; version: number };

/** A team plugin or skill as a computer's catalogue lists it (the plugin's `teamwork/catalogue`). */
export interface CatalogueItem {
  id: string;
  kind: 'plugin' | 'skill';
  name: string;
  description: string;
  /** Its latest version. */
  version: number;
  /** Who shares it; empty for the team's own. */
  author: string;
  /** Members who have it on a computer. */
  users: number;
  /** The version the team's admin recommends, or 0. A label: it installs nothing. */
  recommended: number;
  /** How this computer has it; absent while it is not installed here. */
  installed?: CatalogueKeep;
  /** Withdrawn: it stays where it is installed and installs nowhere new. */
  withdrawn: boolean;
}
