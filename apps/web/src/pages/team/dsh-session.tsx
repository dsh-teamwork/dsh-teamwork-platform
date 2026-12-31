/**
 * What the console's pages for reaching a DSH share (My DSH, my-dsh.tsx): the two columns
 * beside the sidebar, a computer's sessions (grouped as DSH's own sidebar groups them) and PIN as its DSH reports them
 * through the relay, the conversation (a new
 * session included, which keeps its view as it starts), the composer laid out as DSH's own input bar, and the PIN gate. Everything here runs over `@/lib/relay`, end to end encrypted to the DSH, unless the page
 * provides another `SessionClient` (`SessionClientContext`): an edition's server may reach a computer itself.
 */

import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, Copy, Ellipsis, FileText, Folder, FolderClosed, FolderOpen, Laptop, Loader, Lock, MessageCircleMore, MessagesSquare, SquarePen, ChevronUp, Paperclip, PencilLine, Pin, PinOff, Plus, Search, ShieldAlert, ShieldCheck, SlidersHorizontal, Trash2, X, type LucideIcon } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ContextMenu, Dialog, DropdownMenu } from 'radix-ui';
import { ReferencePreview, useConversationKey, useReferencePreview } from './reference-preview';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useRelayError, canRetryRelayError } from '../../lib/relay-error';
import { useTranslations } from 'use-intl';

import {
  applySessionEvent, parseReferences, withoutTeamReferences, type ReferenceCandidate,
  OPENING_WINDOW,
  frameBatch,
  defaultDirectory,
  deliverFiles,
  imageMediaType,
  EMPTY_SESSION,
  ensureFileTarget,
  fileSize,
  newFileDraft,
  uploadFiles,
  validateFiles,
  type PickedFile,
  type UploadLimits,
  directoryName,
  directoryDisplayTitle,
  presetDisplayName,
  workspaceDisplayTitle,
  modelDetail,
  pinPrompt,
  RelayError,
  teamworkReview, bindSessionTeam,
  sessionReads,
  recallPrompt, type PromptCursor, type PromptRows,
  rowsOf,
  queueDockState,
  archiveFilters, defaultSessionView, sessionGroupings, workspaceRows, sessionSorts, visibleSessionGroups, orderedSessionGroups, readSessionView,
  mergedSessionSearch, requiredSessionWatermark, sessionTimeBucket,
  SESSION_WATERMARK_BASE,
  type SessionView,
  type SessionContentSearch,
  type SessionSearchRow as SessionSearchRowData,
  type WorkspaceProjection,
  type WorkspaceScope,
  type DirectoryScope,
  otherWorkspaceTeams,
  visibleConversationRows,
  type ModelSelection,
  type QueuedPrompt,
  type PromptMode,
  type PinState,
  type RelayClient,
  type RelayErrorCode,
  type SessionConfiguration,
  type SessionOptions,
  type SessionEvent,
  type SessionState,
  type SessionSummary,
  type SlashPort,
} from '@dsh-teamwork/relay-client';
import type { PublishedArtifact } from '@dsh-teamwork/relay-client';
import { PAGE_COLUMN } from '@/components/page';
import { confirmAction } from '@/components/confirm';
import { ARTIFACT_ICON, ArtifactViewer } from '@/components/artifact-viewer';
import { TeamIcon } from '@/components/team-icon';
import { teamFolderLabel } from '@/lib/team-workspaces';
import { ProviderMark } from '@/components/provider-mark';
import { Button } from '@/components/ui/button';
import { CodePrompt, CodeSlots } from '@/components/ui/code-entry';
import { Dialog as DialogRoot, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { dshNavigationStart, dshTiming } from '@/lib/dsh-timing';
import { listPreviewRows, readHotEntry, readPreview, recentMessages, saveHot, savePreview, workspacePreview, type PreviewMessage, type PreviewRow, type PreviewScope } from '@/lib/session-preview';
import { usePreview } from '@/lib/use-preview';
import { relayFor } from '@/lib/relay';
import { cn } from '@/lib/utils';

import { useTeam } from './layout';
import { ChangesReview, FileView, FilesPage, Highlighted, type FileTarget } from './session-files';
import { openTab, setOpen } from './session-sidebar-state';
import { acknowledgeCompletion, reconcileCompletionUnread, runningStates } from './session-completion';
import { SessionStatus } from './session-status';
import { SessionSidebar, SidebarOpenButton, SidebarSlotContext, useSidebarState } from './session-sidebar';
import { SessionMarkdown } from './session-markdown';
import { SessionAttachments } from './session-attachments';
import { MessageActions } from './session-message-actions';
import { useCitation } from './use-citation';
import { QuestionCitation } from './question-citation';
import { useHandoff, useStartArtifactLoop, type Question } from './page-handoff';
import { captureReading, useConversationScroll, useOpeningHistory, type ReadingPosition } from './session-scroll';
import { TurnRail } from './session-turn-rail';
import { adjacentPage, seekTurn, turnsOf, useTurnDirectory, visibleAnchors, type HistoryWindow } from './session-turns';
import { changesByTurn, SessionSteps, TurnFiles, turnTails, WorkToggle, type ChangesSource } from './session-work';
import { ReminderNote, SessionTasks, useTasks } from './dsh-tasks';
import { GoalDock } from './dsh-goal';
import { TodoPanel } from './dsh-todos';
import { useReferences, ReferenceMessage, readReferenceTeam, type ReferenceScope, type ReferenceSource } from './session-references';
import { useCommands, useSlash, type ComposerCommands, type SlashOptions } from './session-slash';

/** What the session parts speak to: a computer's sessions and its PIN. */
export type SessionClient = Pick<
  RelayClient,
  | 'listSessions' | 'watchSessions' | 'searchSessions' | 'watchWorkspaces' | 'follow' | 'older' | 'historyPage' | 'turnIndex' | 'sessionWindow' | 'createSession' | 'configuration' | 'selectModel'
  | 'getGoal' | 'editGoal' | 'pauseGoal' | 'resumeGoal' | 'clearGoal'
  | 'uploadCapabilities' | 'startUpload' | 'uploadChunk' | 'finishUpload' | 'cancelUpload' | 'cancel' | 'prompt' | 'updateQueue' | 'answer'
  | 'renameSession' | 'pinSession' | 'archiveSession' | 'selectPermission' | 'listFiles' | 'searchFiles' | 'readFile' | 'readDocument' | 'readAttachment' | 'statFile' | 'turnChanges' | 'changeDiff'
  | 'watchPin' | 'unlock' | 'setPin'
  | 'listTasks' | 'watchTasks' | 'createTask' | 'updateTask' | 'deleteTask' | 'runTask' | 'taskHistory'
  | 'skillContext' | 'selectSkillTeam' | 'fileReferences' | 'sessionReferences'
> & Partial<SlashPort>;

/** A client a page provides in place of this browser's relay, for computers it reaches another way. */
export const SessionClientContext = createContext<SessionClient | null>(null);

export function useSessionClient(): SessionClient {
  const { me } = useTeam();
  return useContext(SessionClientContext) ?? relayFor(me);
}

export { useRelayError } from '../../lib/relay-error';
/** Native Workspace/Session row geometry: 32px, a full-width hit area and a quiet selected fill. */
export const row = 'relative flex items-center rounded-xl px-2.5 py-1.5 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';
export const selected = 'bg-accent';

const SessionColumnContext = createContext({ open: () => {}, searchRequest: 0 });

function useNarrowColumns() {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const change = () => setNarrow(media.matches);
    change();
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  return narrow;
}

/**
 * The columns beside the sidebar: the open computer and its native-shaped Session browser on the left, conversation
 * on the right. Desktop keeps a fixed 280px Session column; below 768px the same list is a modal drawer. By default
 * children use the bounded content column; a conversation supplies its own full-width header and bounded body.
 */
export function DshColumns({ header, list, children, contained = true }: { header: ReactNode; list: (onPick: () => void) => ReactNode; children: ReactNode; contained?: boolean }) {
  const t = useTranslations('team.dsh');
  const narrow = useNarrowColumns();
  const [menu, setMenu] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const aside = useRef<HTMLElement>(null);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const measure = () => {
      if (!row.current) return;
      const beside = !narrow && aside.current ? aside.current.offsetWidth : 0;
      setRoom(row.current.clientWidth - beside);
    };
    const observer = new ResizeObserver(measure);
    if (row.current) observer.observe(row.current);
    if (aside.current) observer.observe(aside.current);
    measure();
    return () => observer.disconnect();
  }, [narrow]);
  const [searchRequest, setSearchRequest] = useState(0);
  const open = useCallback(() => setMenu(true), []);
  const requestSearch = useCallback(() => {
    setMenu(true);
    setSearchRequest((request) => request + 1);
  }, []);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      requestSearch();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [requestSearch]);
  const columnContext = useMemo(() => ({ open, searchRequest }), [open, searchRequest]);
  const listContent = list(() => setMenu(false));
  return (
    <SessionColumnContext.Provider value={columnContext}>
      <Dialog.Root open={menu} onOpenChange={setMenu}>
        <div ref={row} className="flex min-w-0 flex-1 flex-col md:flex-row">
          {!narrow && (
            <aside ref={aside} className="flex flex-col gap-3 border-r px-3 py-4 md:sticky md:top-0 md:h-dvh md:w-[280px] md:shrink-0">
              <div className="flex items-start gap-2.5 px-1"><div className="min-w-0 flex-1">{header}</div></div>
              <div className="flex min-h-0 flex-1 flex-col gap-0.5 text-sm">{listContent}</div>
            </aside>
          )}
          {narrow && (
            <div className="flex items-start gap-2.5 border-b px-4 py-4 md:hidden">
              <div className="min-w-0 flex-1">{header}</div>
              <Dialog.Trigger asChild>
                <Button ref={opener} type="button" variant="outline" size="sm" aria-expanded={menu}>
                  <MessagesSquare className="size-4" aria-hidden />
                  {t('sessions')}
                  <ChevronDown className="size-4" aria-hidden />
                </Button>
              </Dialog.Trigger>
            </div>
          )}
          {narrow && (
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/30 md:hidden" />
              <Dialog.Content
                aria-describedby={undefined}
                onCloseAutoFocus={(event) => { event.preventDefault(); opener.current?.focus(); }}
                className="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col gap-3 bg-muted px-3 py-4 md:hidden"
              >
                <Dialog.Title className="sr-only">{t('sessions')}</Dialog.Title>
                <div className="flex items-start gap-2.5 px-1">
                  <div className="min-w-0 flex-1">{header}</div>
                  <Dialog.Close asChild>
                    <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label={t('closeSessions')}>
                      <X className="size-4" />
                    </Button>
                  </Dialog.Close>
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-0.5 text-sm">{listContent}</div>
              </Dialog.Content>
            </Dialog.Portal>
          )}
          <SidebarSlotContext.Provider value={{ slot, room }}>
            <div className="flex min-w-0 flex-1 flex-col">
              {contained ? <section className={cn(PAGE_COLUMN, 'flex-1 gap-5')}>{children}</section> : children}
            </div>
            {/* A session's sidebar is drawn beside the conversation, which moves over for it. */}
            <div ref={setSlot} className="contents" />
          </SidebarSlotContext.Provider>
        </div>
      </Dialog.Root>
    </SessionColumnContext.Provider>
  );
}

/**
 * One computer's sessions and PIN lock as its DSH reports them, followed while `computerId` is open (a pairing id;
 * none is "", and then nothing is read). `locked` is whether the PIN gate stands before everything else.
 */
export function useComputer(computerId: string, openSessionId = '', cloudId?: string) {
  const { team, me } = useTeam();
  const word = useRelayError();
  const relay = useSessionClient();
  const scope = useMemo<PreviewScope>(() => [me, team.id, cloudId ? 'cloud' : 'paired', cloudId ?? computerId], [me, team.id, computerId, cloudId]);
  const received = useRef(false);
  const [result, setResult] = useState<{ scope: PreviewScope; items: SessionSummary[] } | null>(null);
  const sessions = result?.scope === scope ? result.items : null;
  const [completionUnread, setCompletionUnread] = useState<ReadonlySet<string>>(new Set());
  const sessionStatuses = useRef<ReadonlyMap<string, boolean> | null>(null);
  const openedSession = useRef(openSessionId);
  openedSession.current = openSessionId;
  const [pinResult, setPin] = useState<{ scope: PreviewScope; state?: PinState } | null>(null);
  const pin = pinResult?.scope === scope ? pinResult.state : undefined;
  const [grant, setGrant] = useState<PreviewScope | null>(null);
  const [failure, setFailure] = useState<{ scope: PreviewScope; message: string; retry: boolean } | null>(null);
  const failed = failure?.scope === scope ? failure.message : null;
  const reads = useMemo(() => sessionReads(async current => {
    if (!computerId) return;
    const start = performance.now();
    try {
      const items = await relay.listSessions(computerId);
      if (!current()) return;
      dshTiming('list-response', performance.now() - start, { rows: items.length });
      const previous = sessionStatuses.current;
      sessionStatuses.current = runningStates(items);
      setCompletionUnread(unread => reconcileCompletionUnread(unread, previous, items, openedSession.current));
      received.current = true;
      setResult({ scope, items });
      setFailure(null);
      if (!document.hidden) setGrant(scope);
      savePreview(scope, listPreviewRows(items));
    } catch (error) {
      if (!current()) return;
      setGrant(null);
      if (!(error instanceof RelayError && error.code === 'locked')) setFailure({ scope, message: word(error, 'read'), retry: canRetryRelayError(error, 'read') });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the error translator is a fresh closure on every render.
  }), [relay, scope, computerId]);
  const locked = !!computerId && pinPrompt(pin, false) !== null;
  const authorized = grant === scope && !locked && !failed;
  const previewReader = useMemo(() => authorized ? async () => {
    const [rows, workspaces] = await Promise.all([readPreview(scope), readPreview(scope, workspacePreview)]);
    if (!rows && !workspaces) return null;
    return { value: { rows: rows?.value ?? null, workspaces: workspaces?.value ?? null }, expires: Math.min(rows?.expires ?? Infinity, workspaces?.expires ?? Infinity) };
  } : null, [authorized, scope]);
  const cached = usePreview(previewReader);

  useEffect(() => {
    if (openSessionId) setCompletionUnread(unread => acknowledgeCompletion(unread, openSessionId));
  }, [openSessionId]);

  useEffect(() => {
    setCompletionUnread(new Set());
    sessionStatuses.current = null;
    if (!computerId) return;
    received.current = false;
    let subscribing = true;
    let wasLocked = false;
    let stale = false;
    const unwatch = relay.watchSessions(computerId, () => void reads.refresh(true));
    const unpin = relay.watchPin(computerId, state => {
      setPin({ scope, state });
      if (state?.kind === 'unlocked') {
        if (!subscribing && !document.hidden) setGrant(scope);
        if (wasLocked || stale || !received.current) void reads.refresh(wasLocked || stale);
        wasLocked = stale = false;
      } else if (!state) {
        // The channel ended or has not said yet: the rows stay on screen, and are read again once it unlocks.
        if (received.current) stale = true;
        received.current = false;
        setGrant(null);
      } else {
        received.current = false;
        wasLocked = true;
        setGrant(null);
        setResult(null);
        reads.reset();
      }
    });
    subscribing = false;
    void reads.refresh();
    const visibility = () => {
      setGrant(null);
      if (!document.hidden) void reads.refresh();
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      reads.reset(); unwatch(); unpin();
    };
  }, [relay, computerId, scope, reads]);

  return { sessions, preview: sessions ? null : cached?.rows ?? null, cachedWorkspaces: cached?.workspaces ?? null, cacheScope: authorized ? scope : null, completionUnread, pin, failed, canRetry: failure?.retry !== false, reload: reads.refresh, locked };
}

/**
 * The native-shaped Session browser: New Session, an expanding search and view options, then the Workspace tree or
 * flat list. Recency is the default order; view and explicit group expansion persist per member and computer. Groups
 * show five Sessions plus attention-bearing rows, with Show more/less. Search combines title/Workspace/id with native
 * content hits and reveals its target after opening. A live `workspace/follow` projection includes empty Workspaces;
 * older plugins fall back to `session/list` marks and local search. `unavailable` explains why no list can be read.
 */
type SessionListProps = { directories?: DirectoryScope; scopedProjection?: WorkspaceProjection | null; preview?: PreviewRow[] | null; cachedWorkspaces?: WorkspaceProjection | null; cacheScope?: PreviewScope | null; startedAt?: number; computerId: string; base: string; unavailable?: string; sessions: SessionSummary[] | null; completionUnread: ReadonlySet<string>; sessionId: string; onPick: () => void };
export function SessionList(props: SessionListProps) {
  const { me } = useTeam();
  const storageKey = 'dsh.session-view:' + JSON.stringify([me, props.base, props.computerId]);
  return <ComputerSessionList key={storageKey} storageKey={storageKey} {...props} />;
}

function readGroupExpansion(raw: string | null): Record<string, boolean> {
  try {
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'));
  } catch {
    return {};
  }
}

export function useWorkspaceProjection(computerId: string): WorkspaceProjection | null {
  const relay = useSessionClient();
  const [state, setState] = useState<{ relay: SessionClient; computerId: string; projection: WorkspaceProjection | null } | null>(null);
  useEffect(() => {
    if (!computerId) return;
    return relay.watchWorkspaces(computerId, (projection) => setState({ relay, computerId, projection }));
  }, [relay, computerId]);
  return state?.relay === relay && state.computerId === computerId ? state.projection : null;
}

function sanitizeSearchQuery(value: string): string {
  const clean = value.replaceAll('\0', '');
  if (clean.length <= 500) return clean;
  const last = clean.charCodeAt(499);
  const next = clean.charCodeAt(500);
  return clean.slice(0, last >= 0xD800 && last <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF ? 499 : 500);
}

function ComputerSessionList({ directories, scopedProjection, preview, cachedWorkspaces, cacheScope, startedAt, computerId, base, unavailable, sessions, completionUnread, sessionId, onPick, storageKey }: SessionListProps & { storageKey: string }) {
  const { team } = useTeam();
  const t = useTranslations('team.dsh');
  const relay = useSessionClient();
  const { open, searchRequest } = useContext(SessionColumnContext);
  const shown = preview || sessions;
  const first = useRef({ preview: false, live: false });
  useEffect(() => {
    const source = preview ? 'preview' : 'live';
    if (!shown || first.current[source] || unavailable || startedAt === undefined) return;
    first.current[source] = true;
    dshTiming(preview ? 'list-preview-visible' : 'list-live-visible', performance.now() - startedAt, { rows: shown.length });
  }, [shown, preview, unavailable, startedAt]);
  const liveWorkspaces = useWorkspaceProjection(scopedProjection === undefined ? computerId : '');
  const workspaceProjection = scopedProjection === undefined ? liveWorkspaces ?? cachedWorkspaces : scopedProjection;
  useEffect(() => {
    if (cacheScope && liveWorkspaces) savePreview(cacheScope, liveWorkspaces, workspacePreview);
  }, [cacheScope, liveWorkspaces]);
  const [view, setView] = useState(() => {
    try { return readSessionView(localStorage.getItem(storageKey)); } catch { return readSessionView(null); }
  });
  const [expansion, setExpansion] = useState<Record<string, boolean>>(() => {
    try { return readGroupExpansion(localStorage.getItem(`${storageKey}:groups`)); } catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(view)); } catch { /* Storage is optional in a private tab. */ }
  }, [view, storageKey]);
  useEffect(() => {
    try { localStorage.setItem(`${storageKey}:groups`, JSON.stringify(expansion)); } catch { /* Storage is optional. */ }
  }, [expansion, storageKey]);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [lastSearchRequest, setLastSearchRequest] = useState(0);
  if (searchRequest !== lastSearchRequest) {
    setLastSearchRequest(searchRequest);
    setSearchOpen(true);
  }
  const searchInput = useRef<HTMLInputElement>(null);
  const searchRoot = useRef<HTMLDivElement>(null);
  const [revealSessionId, setRevealSessionId] = useState('');
  const [watermarks, setWatermarks] = useState<Record<string, number>>({});
  const visible = useMemo(
    () => visibleSessionGroups(orderedSessionGroups(
      sessions ?? preview?.map(row => ({ ...row, status: 'idle' as const, pending: null, step: null })) ?? [],
      view, workspaceProjection,
    ), view.filter, sessionId),
    [sessions, preview, view, sessionId, workspaceProjection],
  );
  const listed = visible.flatMap((group) => group.sessions);
  const currentGroup = visible.find((group) => group.sessions.some((session) => session.id === sessionId));
  const currentKey = currentGroup?.workspace?.id ?? (currentGroup ? '' : undefined);
  const defaultOpen = useMemo(() => new Set(view.grouping === 'workspaceTree'
    ? visible.flatMap((group) => group.workspace?.ancestors?.map((ancestor) => ancestor.id) ?? [])
    : []), [visible, view.grouping]);
  const isOpen = (group: (typeof visible)[number]) => {
    const key = group.workspace?.id ?? '';
    return expansion[key] ?? (key === currentKey || defaultOpen.has(key));
  };
  const folded = new Set(visible.flatMap((group) => isOpen(group) ? [] : [group.workspace?.id ?? '']));
  const rows = workspaceRows(visible, view.grouping, folded, view.filter !== 'only');
  useEffect(() => {
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      setWatermarks((was) => {
        let changed = false;
        const next = { ...was };
        for (const group of visible) {
          const key = group.workspace?.id ?? '';
          const required = requiredSessionWatermark(group.sessions, sessionId, completionUnread);
          if (required > (next[key] ?? 0)) { next[key] = required; changed = true; }
        }
        return changed ? next : was;
      });
    });
    return () => { live = false; };
  }, [visible, sessionId, completionUnread]);

  const item = (session: SessionSummary, depth = 0) => (
    <SessionRow
      key={session.id} computerId={computerId} base={base} session={session} depth={depth}
      completed={completionUnread.has(session.id)} open={session.id === sessionId} onPick={onPick}
      reveal={session.id === revealSessionId} onRevealed={() => setRevealSessionId('')}
    />
  );
  const options = [
    { key: 'grouping', label: 'groupBy', values: sessionGroupings },
    { key: 'sort', label: 'orderBy', values: sessionSorts },
    { key: 'filter', label: 'filterBy', values: archiveFilters },
  ] as const;
  const fold = (key: string, open: boolean) => {
    setExpansion((was) => ({ ...was, [key]: !open }));
    if (!open) return;
    const branch = new Set(visible.flatMap((group) =>
      group.workspace?.id === key || group.workspace?.ancestors?.some((ancestor) => ancestor.id === key) ? [group.workspace.id] : []));
    setWatermarks((was) => Object.fromEntries(Object.entries(was).filter(([id]) => !branch.has(id))));
  };
  const openSearchResult = (session: SessionSummary) => {
    const group = visible.find((candidate) => candidate.sessions.some((row) => row.id === session.id));
    if (group) {
      const key = group.workspace?.id ?? '';
      const ancestors = group.workspace?.ancestors ?? [];
      setExpansion((was) => ({ ...was, ...Object.fromEntries([...ancestors.map((ancestor) => ancestor.id), key].map((id) => [id, true])) }));
      const position = group.sessions.findIndex((row) => row.id === session.id) + 1;
      if (position) setWatermarks((was) => ({ ...was, [key]: Math.max(was[key] ?? 0, position) }));
    }
    setRevealSessionId(session.id);
    setQuery('');
    setSearchOpen(false);
    onPick();
  };

  const normalizedQuery = query.trim();
  const [remote, setRemote] = useState<{ query: string; status: 'idle' | 'loading' | 'ready' | 'error'; content: SessionContentSearch }>({
    query: '', status: 'idle', content: { items: [], hasMore: false },
  });
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setRemote({
        query: normalizedQuery,
        status: !normalizedQuery || unavailable ? 'idle' : 'loading',
        content: { items: [], hasMore: false },
      });
    });
    if (!normalizedQuery || unavailable) return () => controller.abort();
    const timer = setTimeout(() => {
      relay.searchSessions(computerId, normalizedQuery, controller.signal, {
        archived: view.filter === 'hide' ? 'exclude' : view.filter === 'only' ? 'only' : 'include',
        onProgress(content) {
          if (!controller.signal.aborted) setRemote({ query: normalizedQuery, status: 'loading', content });
        },
      }).then((content) => {
        if (!controller.signal.aborted) setRemote({ query: normalizedQuery, status: 'ready', content });
      }).catch(() => {
        // A stream can close after some valid matches have arrived. Keep those results.
        if (!controller.signal.aborted) setRemote((previous) => ({ ...previous, status: 'error' }));
      });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [relay, computerId, normalizedQuery, unavailable, view.filter]);
  const currentRemote: typeof remote = remote.query === normalizedQuery ? remote : { query: normalizedQuery, status: 'loading', content: { items: [], hasMore: false } };
  const found = normalizedQuery ? mergedSessionSearch(listed, normalizedQuery, currentRemote.content, 20) : null;
  const searchPending = !!normalizedQuery && currentRemote.status === 'loading';
  const searchNotice = currentRemote.status === 'error' ? t('searchInterrupted')
    : currentRemote.content.available === false ? t('searchNoIndex')
    : currentRemote.content.complete === false ? t('searchPartial') : null;
  const searchOpenedAt = useRef(Number.NEGATIVE_INFINITY);
  const openSearch = useCallback(() => {
    searchOpenedAt.current = performance.now();
    open();
    setSearchOpen(true);
  }, [open]);
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus({ preventScroll: true });
  }, [searchOpen]);
  useEffect(() => {
    if (!searchOpen) return;
    const outside = (event: MouseEvent) => {
      // The opening click's native path ends at document after the trigger has already been replaced by the input.
      if (event.timeStamp - searchOpenedAt.current < 300) return;
      if (event.target instanceof Node && searchRoot.current?.contains(event.target)) return;
      searchInput.current?.blur();
      if (!query.trim()) setSearchOpen(false);
    };
    document.addEventListener('click', outside);
    return () => document.removeEventListener('click', outside);
  }, [searchOpen, query]);
  const filtered = view.filter !== defaultSessionView.filter;
  const newSession = () => {
    const content = <><Plus className="size-4" aria-hidden />{t('newSession')}</>;
    if (unavailable) return <Button type="button" variant="outline" disabled className="w-full">{content}</Button>;
    return (
      <Button asChild variant="outline" className="w-full">
        <Link to={base} onClick={onPick} aria-current={sessionId ? undefined : 'page'}>{content}</Link>
      </Button>
    );
  };
  const search = (
    <div ref={searchRoot} className={cn('relative min-w-0', searchOpen ? 'flex-1' : 'ml-auto')}>
      {searchOpen ? (
        <>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            ref={searchInput} type="text" value={query} disabled={!!unavailable} maxLength={500}
            onChange={(event) => { setQuery(sanitizeSearchQuery(event.target.value)); setRevealSessionId(''); }}
            onKeyDown={(event) => { if (event.key === 'Escape') { setQuery(''); setSearchOpen(false); } }}
            placeholder={t('search')} aria-label={t('search')}
            className="h-8 rounded-lg pr-8 pl-8 text-[13px] [@media(pointer:coarse)]:text-base"
          />
          <button type="button" aria-label={t('clearSearch')} title={t('clearSearch')} onClick={() => { setQuery(''); setSearchOpen(false); }}
            className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <X className="size-3.5" />
          </button>
        </>
      ) : (
        <Button type="button" size="icon" variant="ghost" className="size-8" disabled={!!unavailable}
          aria-label={t('search')} aria-keyshortcuts="Meta+K Control+K" aria-expanded={false} title={t('search')} onClick={openSearch}>
          <Search className="size-4" />
        </Button>
      )}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
        {newSession()}
        <div className="flex h-9 items-center gap-1 text-muted-foreground">
          {!searchOpen && <span className="mr-auto max-w-[45%] truncate text-sm">{t('sessionsTitle')}</span>}
          {search}
          {!searchOpen && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-auto min-w-8 gap-1 px-1" data-filtered={filtered} disabled={!!unavailable} aria-label={t('viewOptions')} aria-description={filtered ? '1' : undefined} title={t('viewOptions')}>
                  <SlidersHorizontal className="size-4" />
                  {filtered && <span className="text-xs">1</span>}
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={4} className="z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-[200px] overflow-y-auto rounded-lg border bg-card p-1 text-card-foreground shadow-lg">
                  {options.map((option, index) => (
                    <DropdownMenu.RadioGroup key={option.key} value={view[option.key]} aria-label={t(option.label)} onValueChange={(value) => setView({ ...view, [option.key]: value })}>
                      {index > 0 && <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-border" />}
                      <DropdownMenu.Label className="px-2 py-1.5 text-xs text-muted-foreground">{t(option.label)}</DropdownMenu.Label>
                      {option.values.map((value) => (
                        <DropdownMenu.RadioItem key={value} value={value} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-accent">
                          {t(value)}<DropdownMenu.ItemIndicator><Check className="size-4" /></DropdownMenu.ItemIndicator>
                        </DropdownMenu.RadioItem>
                      ))}
                    </DropdownMenu.RadioGroup>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
        </div>
        <nav aria-label={t('sessions')} className="scrollbar-quiet -mx-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1 pb-4">
          {unavailable ? <p className="px-2.5 py-1.5 text-xs text-muted-foreground">{unavailable}</p> : found ? (
            <>
              {found.items.map((result) => <SearchResultRow key={result.session.id} computerId={computerId} base={base} query={normalizedQuery} result={result} open={result.session.id === sessionId} completed={completionUnread.has(result.session.id)} onOpen={() => openSearchResult(result.session)} />)}
              {searchPending && <SearchSkeleton count={found.items.length ? 1 : 2} />}
              {!searchPending && searchNotice && <p role="status" className="px-3 py-2.5 text-xs text-muted-foreground">{searchNotice}</p>}
              {!searchPending && !searchNotice && found.items.length === 0 && <p className="px-3 py-4 text-[13px] text-muted-foreground">{t('noMatches')}</p>}
              {found.hasMore && <p className="px-3 py-2.5 text-xs text-muted-foreground">{t('searchHasMore', { count: 20 })}</p>}
            </>
          ) : (
            <>
              {sessions !== null && visible.length === 0 && <EmptySessions archived={view.filter === 'only'} onViewOthers={() => setView({ ...view, filter: 'hide' })} />}
              {view.grouping === 'flat' ? rows.map((group) => group.sessions.map((session) => item(session))) : (() => {
                const renderOne = (index: number): { node: ReactNode; next: number } => {
                  const group = rows[index]!;
                  const key = group.workspace?.id ?? '';
                  const registered = workspaceProjection?.items.find(item => item.id === key);
                  const label = registered && teamFolderLabel(directories, team, registered.path, registered.title, name => t('settings.historyWorkspace', { name }));
                  const name = label?.name ?? group.workspace?.title ?? t('ungrouped');
                  const open = isOpen(group);
                  const active = key === currentKey || currentGroup?.workspace?.ancestors?.some((ancestor) => ancestor.id === key);
                  const children: ReactNode[] = [];
                  let next = index + 1;
                  while (next < rows.length && rows[next]!.depth > group.depth) {
                    const child = renderOne(next);
                    children.push(child.node);
                    next = child.next;
                  }
                  const required = requiredSessionWatermark(group.sessions, sessionId, completionUnread);
                  const baseline = Math.max(SESSION_WATERMARK_BASE, required);
                  const watermark = Math.max(baseline, watermarks[key] ?? 0);
                  const shown = group.sessions.slice(0, watermark);
                  const hidden = group.sessions.length - shown.length;
                  const newHere = group.workspace ? `${base}?${new URLSearchParams({ workspace: group.workspace.id, workspaceName: name })}` : '';
                  const node = (
                    <div key={key} className="mt-1 flex flex-col gap-0.5 first:mt-0">
                      <div style={{ paddingInlineStart: `calc(0.625rem + ${group.depth * 12}px)` }} className={cn(row, 'group group/workspace gap-0 pr-1 text-sm')}>
                        <button type="button" onClick={() => fold(key, open)} aria-expanded={open} title={t(open ? 'collapse' : 'expand', { name })}
                          className="flex min-w-0 flex-1 items-center rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                          <span className="relative grid size-4 shrink-0 place-items-center text-muted-foreground">
                            {label?.primary ? <TeamIcon team={team} className="size-4 group-hover/workspace:hidden" /> : open ? <FolderOpen className={cn('size-4 group-hover/workspace:hidden', active && 'text-brand')} /> : <FolderClosed className={cn('size-4 group-hover/workspace:hidden', active && 'text-brand')} />}
                            <ChevronRight className={cn('hidden size-3.5 transition-transform motion-reduce:transition-none group-hover/workspace:inline', open && 'rotate-90')} aria-hidden />
                          </span>
                          <span className="ml-1.5 min-w-0 flex-1 truncate text-left">{name}</span>
                          <span className={cn('workspace-session-count ml-2 inline-flex h-6 min-w-6 shrink-0 items-center justify-center px-1 text-xs tabular-nums text-muted-foreground', group.workspace && !unavailable && 'group-hover/workspace:invisible group-focus-within/workspace:invisible [@media(hover:none)]:invisible')}>{group.sessions.length}</span>
                        </button>
                        {group.workspace && !unavailable && (
                          <Link to={newHere} onClick={onPick} aria-label={t('newInWorkspace', { name })} title={t('newInWorkspace', { name })}
                            className="session-row-actions absolute right-1 top-1/2 z-10 size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                            <Plus className="size-3.5" />
                          </Link>
                        )}
                      </div>
                      {open && children}
                      {open && shown.map((session) => item(session, group.depth))}
                      {open && hidden > 0 && (
                        <button type="button" className="h-7 rounded-md text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          style={{ paddingInlineStart: `calc(${group.depth * 12}px + 32px)` }}
                          onClick={() => setWatermarks((was) => ({ ...was, [key]: hidden <= SESSION_WATERMARK_BASE ? Number.POSITIVE_INFINITY : watermark + SESSION_WATERMARK_BASE }))}>
                          {t('showMore', { count: hidden })}
                        </button>
                      )}
                      {open && baseline < group.sessions.length && hidden === 0 && (
                        <button type="button" className="h-7 rounded-md text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          style={{ paddingInlineStart: `calc(${group.depth * 12}px + 32px)` }}
                          onClick={() => setWatermarks((was) => { const next = { ...was }; delete next[key]; return next; })}>
                          {t('showLess')}
                        </button>
                      )}
                    </div>
                  );
                  return { node, next };
                };
                const tree: ReactNode[] = [];
                for (let index = 0; index < rows.length;) {
                  const rendered = renderOne(index);
                  tree.push(rendered.node);
                  index = rendered.next;
                }
                return tree;
              })()}
            </>
          )}
        </nav>
    </div>
  );
}

function EmptySessions({ archived, onViewOthers }: { archived: boolean; onViewOthers: () => void }) {
  const t = useTranslations('team.dsh');
  return (
    <div className="mt-20 flex flex-col items-center gap-2 px-3 text-center text-[13px] text-muted-foreground">
      {archived ? <Archive className="mb-1 size-6" /> : <MessagesSquare className="mb-1 size-6" />}
      <p>{t(archived ? 'noArchived' : 'noSessions')}</p>
      {archived && <button type="button" className="text-brand hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" onClick={onViewOthers}>{t('viewOthers')}</button>}
    </div>
  );
}

function SearchSkeleton({ count }: { count: number }) {
  const t = useTranslations('team.dsh');
  return (
    <div role="status" aria-label={t('searching')}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex min-h-12 animate-pulse items-start gap-1.5 px-2.5 py-1.5 motion-reduce:animate-none" aria-hidden>
          <span className="size-4 rounded-full bg-muted" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="h-4 w-2/3 rounded-sm bg-muted" />
            <span className="h-3 w-[90%] rounded-sm bg-muted" />
          </span>
        </div>
      ))}
    </div>
  );
}

function SearchExcerpt({ result, query }: { result: SessionSearchRowData; query: string }) {
  const text = result.snippet ?? '';
  const pieces = [];
  let cursor = 0;
  for (const { start, end } of result.highlights ?? []) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < cursor || end <= start || end > text.length) continue;
    pieces.push(text.slice(cursor, start), <mark key={start} className="rounded-sm bg-brand/15 text-inherit">{text.slice(start, end)}</mark>);
    cursor = end;
  }
  return cursor ? <>{pieces}{text.slice(cursor)}</> : <Highlighted text={text} query={query} />;
}

/** Native two-line search result: title/status, then Workspace and an optional content snippet. */
function SearchResultRow({ computerId, base, query, result, open, completed, onOpen }: {
  query: string;
  computerId: string;
  base: string;
  result: SessionSearchRowData;
  open: boolean;
  completed: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations('team.dsh');
  const relay = useSessionClient();
  const word = useRelayError();
  const [busy, setBusy] = useState(false);
  const session = result.session;
  const title = session.title || t('untitled');
  const archived = session.marks?.archived === true;
  const restore = async () => {
    setBusy(true);
    try { await relay.archiveSession(computerId, session.id, false); }
    catch (error) { toast.error(word(error, 'write')); }
    finally { setBusy(false); }
  };
  return (
    <div className={cn('group relative min-h-12 rounded-xl hover:bg-accent', open && 'bg-accent')} data-menu-open={busy || undefined}>
      <Link to={`${base}/${session.id}`} onClick={onOpen} aria-current={open ? 'page' : undefined}
        className="block px-2.5 py-1 after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring">
        <span className="flex min-w-0 items-center">
          <span className="grid size-4 shrink-0 place-items-center">
            <SessionStatus session={session} completed={completed} archived={archived} />
          </span>
          <span className={cn('mx-1.5 min-w-0 flex-1 truncate text-sm leading-5', archived && 'text-muted-foreground')}><Highlighted text={title} query={query} /></span>
        </span>
        <span className="ml-[22px] flex min-w-0 items-center gap-1.5 text-xs leading-[17px]">
          <span className="max-w-[40%] shrink-0 truncate text-muted-foreground">{session.marks?.workspace?.title || t('ungrouped')}</span>
          {result.snippet !== undefined && <span title={result.snippet} className="min-w-0 flex-1 truncate text-muted-foreground"><SearchExcerpt result={result} query={query} /></span>}
        </span>
      </Link>
      {archived && session.marks && (
        <button type="button" disabled={busy} aria-label={t('actions.unarchive')} title={t('actions.unarchive')} onClick={(event) => { event.stopPropagation(); void restore(); }}
          className="session-row-actions absolute top-1 right-1 z-10 size-6 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <ArchiveRestore className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/**
 * One native-shaped Session row: fixed status cell, title, compact time and trailing pin. Hover/focus swaps the resting
 * metadata for More and quick actions; right-click and More share the same operations. Rename is a modal and also opens
 * by double-clicking the title.
 */
function SessionRow({ computerId, base, session: s, completed, open, onPick, depth, reveal, onRevealed }: {
  computerId: string;
  base: string;
  session: SessionSummary;
  completed: boolean;
  open: boolean;
  onPick: () => void;
  depth: number;
  reveal: boolean;
  onRevealed: () => void;
}) {
  const t = useTranslations('team.dsh');
  const tc = useTranslations('common');
  const word = useRelayError();
  const relay = useSessionClient();
  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const title = s.title || t('untitled');
  const archived = s.marks?.archived === true;
  const menuOpen = contextOpen || dropdownOpen;
  useEffect(() => {
    if (!reveal) return;
    rowRef.current?.scrollIntoView?.({ block: 'nearest' });
    onRevealed();
  }, [reveal, onRevealed]);

  async function act(run: () => Promise<unknown>) {
    setBusy(true);
    try {
      await run();
      return true;
    } catch (error) {
      toast.error(word(error, 'write'));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function copyId() {
    try {
      await navigator.clipboard.writeText(s.id);
      toast.success(tc('copied'));
    } catch {
      toast.error(tc('copyFailed'));
    }
  }

  const item = 'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none data-[disabled]:text-muted-foreground data-[highlighted]:bg-accent [&_svg]:size-4 [&_svg]:text-muted-foreground';
  const menuItems = (context: boolean) => {
    const Item = context ? ContextMenu.Item : DropdownMenu.Item;
    const Separator = context ? ContextMenu.Separator : DropdownMenu.Separator;
    return (
      <>
        {s.marks && !archived && (
          <Item className={item} onSelect={() => void act(() => relay.pinSession(computerId, s.id, !s.marks!.pinned))}>
            {s.marks.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
            {t(s.marks.pinned ? 'actions.unpin' : 'actions.pin')}
          </Item>
        )}
        {s.marks && <Item className={item} onSelect={() => setRenaming(true)}><PencilLine aria-hidden />{t('actions.rename')}</Item>}
        <Item className={item} onSelect={() => void copyId()}><Copy aria-hidden />{t('actions.copyId')}</Item>
        {s.marks && (
          <>
            <Separator className="-mx-1 my-1 h-px bg-border" />
            {/* Running work still follows the existing Web boundary: stop it in the Session before archiving. */}
            <Item className={item} disabled={s.status === 'running' && !archived} onSelect={() => void act(() => relay.archiveSession(computerId, s.id, !archived))}>
              {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
              {t(archived ? 'actions.unarchive' : 'actions.archive')}
            </Item>
          </>
        )}
      </>
    );
  };
  const quickButton = 'relative z-10 -my-1 grid size-6 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50';
  const pendingLabel = s.pending ? t(s.pending.kind === 'approval' ? 'pendingApproval' : 'pendingAnswer') : null;
  const time = sessionTimeBucket(s.updatedAt, Date.now());
  return (
    <>
      <ContextMenu.Root onOpenChange={setContextOpen}>
        <ContextMenu.Trigger asChild>
          <div
            ref={rowRef} data-menu-open={menuOpen || undefined}
            className={cn(row, 'session-row group gap-0 pr-1.5', open && selected, archived && 'text-muted-foreground')}
            style={{ paddingInlineStart: `calc(0.625rem + ${depth * 12}px)` }}
          >
            <Link
              to={`${base}/${s.id}`} onClick={onPick} title={title} aria-current={open ? 'page' : undefined}
              onDoubleClick={(event) => {
                if (!s.marks) return;
                event.preventDefault();
                event.stopPropagation();
                setRenaming(true);
              }}
              className="flex min-w-0 flex-1 items-center after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              <span className="grid size-4 shrink-0 place-items-center">
                <SessionStatus session={s} completed={completed} archived={archived} />
              </span>
              <span className="mx-1.5 min-w-0 flex-1 truncate text-sm leading-5">{title}</span>
              <span className="session-row-resting shrink-0 items-center gap-1.5 text-muted-foreground">
                <span aria-hidden={pendingLabel ? true : undefined} className={cn('text-[10px] leading-4', !pendingLabel && 'session-row-timestamp')}>
                  {pendingLabel ?? t(`time.${time.unit}`, { n: time.n })}
                </span>
                {s.marks?.pinned && !archived && <span role="img" aria-label={t('actions.pinned')} title={t('actions.pinned')} className="grid size-4 place-items-center"><Pin className="size-3.5" /></span>}
              </span>
            </Link>
            <span className="session-row-actions relative z-10 shrink-0 items-center gap-[5px]" onClick={(event) => event.stopPropagation()}>
              <DropdownMenu.Root onOpenChange={setDropdownOpen}>
                <DropdownMenu.Trigger disabled={busy} aria-label={t('actions.menu', { title })} title={t('actions.menu', { title })} className={quickButton}>
                  <Ellipsis className="size-4" aria-hidden />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content align="start" sideOffset={4} className="z-50 min-w-44 rounded-lg border bg-card p-1 text-card-foreground shadow-lg">{menuItems(false)}</DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
              {s.marks && !archived && (
                <button type="button" disabled={busy} aria-label={t(s.marks.pinned ? 'actions.unpin' : 'actions.pin')} title={t(s.marks.pinned ? 'actions.unpin' : 'actions.pin')}
                  className={quickButton} onClick={() => void act(() => relay.pinSession(computerId, s.id, !s.marks!.pinned))}>
                  {s.marks.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
                </button>
              )}
              {s.marks && (
                <button type="button" disabled={busy || (s.status === 'running' && !archived)} aria-label={t(archived ? 'actions.unarchive' : 'actions.archive')} title={t(archived ? 'actions.unarchive' : 'actions.archive')}
                  className={quickButton} onClick={() => void act(() => relay.archiveSession(computerId, s.id, !archived))}>
                  {archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}
                </button>
              )}
            </span>
          </div>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content className="z-50 min-w-44 rounded-lg border bg-card p-1 text-card-foreground shadow-lg">{menuItems(true)}</ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
      {renaming && <RenameSessionDialog computerId={computerId} session={s} onClose={() => setRenaming(false)} />}
    </>
  );
}

/** Native rename dialog: unchanged titles still submit, IME Enter never submits, failures stay with the draft. */
function RenameSessionDialog({ computerId, session, onClose }: { computerId: string; session: SessionSummary; onClose: () => void }) {
  const t = useTranslations('team.dsh');
  const word = useRelayError();
  const relay = useSessionClient();
  const [draft, setDraft] = useState(session.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const composing = useRef(false);
  const save = async () => {
    const title = draft.trim();
    if (!title || busy) return;
    setBusy(true);
    setError('');
    try {
      await relay.renameSession(computerId, session.id, title);
      onClose();
    } catch (reason) {
      setError(word(reason, 'write'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogRoot open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-w-sm" aria-describedby={undefined} onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}>
        <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="flex flex-col gap-4">
          <DialogHeader><DialogTitle>{t('renameTitle')}</DialogTitle><DialogDescription className="sr-only">{t('renameDescription', { title: session.title || t('untitled') })}</DialogDescription></DialogHeader>
          <Input
            value={draft} onChange={(event) => { setDraft(event.target.value); setError(''); }} autoFocus maxLength={500} disabled={busy}
            aria-label={t('actions.title')} onFocus={(event) => event.currentTarget.select()}
            onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (!composing.current) void save(); } }}
            className="h-11 rounded-lg text-sm [@media(pointer:coarse)]:text-base"
          />
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>{t('renameCancel')}</Button>
            <Button type="submit" disabled={busy || !draft.trim()}>{t('actions.rename')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </DialogRoot>
  );
}

/** Whether a computer is online, as a dot and a word: green while it is, grey when not (docs/design.md, `--success`). */
export function Presence({ online, label }: { online: boolean; label?: string }) {
  const t = useTranslations('team.dsh');
  return (
    <span className={cn('flex shrink-0 items-center gap-1.5', online ? 'text-success' : 'text-muted-foreground')}>
      <span className={cn('size-1.5 rounded-full', online ? 'bg-success' : 'bg-muted-foreground/50')} aria-hidden />
      {label ?? t(online ? 'online' : 'offline')}
    </span>
  );
}

/**
 * A session, or with `sessionId` "" a new one, which looks like one with nothing in it yet: its first message starts
 * it, and `started` hands the page its id to put in the address. The session started here keeps its view when the
 * address catches up with it, so its first message is not drawn a second time; any other change of `sessionId`
 * (another session, or a new one again) opens a fresh view.
 */
export function Conversation({ cacheScope, computerId, sessionId, title, name, started, tasks, notice, sessions, icon }: { cacheScope?: PreviewScope | null; computerId: string; sessionId: string; title: string; name: string; started: (sessionId: string, path?:string, detached?: boolean) => void; tasks?: string; notice?: ReactNode; sessions?: readonly SessionSummary[] | null; icon?: LucideIcon }) {
  const [search] = useSearchParams();
  const { team } = useTeam();
  const workspaceId = sessionId ? null : search.get('workspace');
  const workspace = workspaceId ? { id: workspaceId, title: search.get('workspaceName') || workspaceId } : undefined;
  // A team model the new session starts with, by its readable model id.
  const model = sessionId ? undefined : search.get('model') ?? undefined;
  const [born, setBorn] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [last, setLast] = useState(sessionId);
  if (sessionId !== last) {
    setLast(sessionId);
    if (sessionId !== born) {
      setBorn(null);
      setRound(round + 1);
    }
  }
  const fresh = sessionId === '' || sessionId === born;
  return (
    <ReferencePreview teamId={team.id}>
      <SessionView
        cacheScope={cacheScope}
        key={JSON.stringify([computerId, team.id, fresh ? `new:${round}` : sessionId])}
        computerId={computerId}
        sessionId={sessionId}
        title={title}
        name={name}
        tasks={tasks}
        notice={notice}
        sessions={sessions}
        icon={icon}
        workspace={workspace}
        modelId={model}
        started={(id, path, detached) => {
          setBorn(id);
          started(id, path, detached);
        }}
      />
    </ReferencePreview>
  );
}

type SessionVisit = {
  rows: PreviewMessage[];
  expanded: [string, boolean][];
  position: ReadingPosition;
};

/**
 * One session's view: its conversation, what it waits on the member for, and the composer, centred until it starts.
 * `tasks`, the computer's automation tasks' address where it has them, adds the session's tasks to its header and
 * names the task behind each delivery.
 */
function SessionView({ cacheScope, computerId, sessionId, title, name, started, tasks, notice, sessions, icon: HeroIcon = Laptop, workspace: workspaceLink, modelId }: { cacheScope?: PreviewScope | null; computerId: string; sessionId: string; title: string; name: string; started: (sessionId: string, path?:string, detached?: boolean) => void; tasks?: string; notice?: ReactNode; sessions?: readonly SessionSummary[] | null; icon?: LucideIcon; workspace?: { id: string; title: string }; modelId?: string }) {
  const { team } = useTeam();
  const t = useTranslations('team.dsh');
  const word = useRelayError();
  const relay = useSessionClient();
  // The session's id, from the address, or once its first message started it.
  const [id, setId] = useState(sessionId);
  const handoff = useHandoff();
  const questionKey = useConversationKey();
  const original = !sessionId ? handoff?.question : undefined;
  const { question, toggleCitation } = useCitation(original, questionKey);
  const questions = useTranslations('questions');
  const startLoop = useStartArtifactLoop(team.id);
  const [state, setState] = useState<SessionState>(EMPTY_SESSION);
  const [draftOptions, setOptions] = useState<SessionOptions>({});
  const [hasSnapshot, setHasSnapshot] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [entered] = useState(dshNavigationStart);
  const latestVisit = useRef<(() => void) | null>(null);
  const target = useRef(cacheScope);
  target.current = cacheScope;
  const lastSave = useRef(0);
  const targetAtSave = useRef<PreviewScope | null>(null);
  const lastSnapshot = useRef<SessionState['items'] | null>(null);
  const readEarlier = useCallback((signal?: AbortSignal) => relay.older(computerId, id, signal), [relay, computerId, id]);
  const resume = useRef<ReadingPosition | undefined>(undefined);
  const { content, staging, stop } = useOpeningHistory(!!sessionId, hasSnapshot, unavailable, state.earlier, readEarlier, resume);
  const reader = useMemo(() => cacheScope && id && staging ? () => readPreview(cacheScope, id) : null, [cacheScope, id, staging]);
  const visit = useMemo(() => cacheScope && id ? readHotEntry<SessionVisit>(cacheScope, id) : null, [cacheScope, id]);
  const seed = useMemo(() => visit && { value: visit.value.rows, expires: visit.expires }, [visit]);
  const preview = usePreview(reader, seed);
  const firstSnapshot = useRef(false);
  const firstPreview = useRef(false);
  useEffect(() => {
    if (hasSnapshot && !staging && !firstSnapshot.current) {
      firstSnapshot.current = true;
      dshTiming('detail-live-visible', performance.now() - entered);
    } else if (preview && !firstPreview.current) {
      firstPreview.current = true;
      dshTiming('detail-preview-visible', performance.now() - entered);
    }
  }, [entered, hasSnapshot, preview, staging]);
  // Live events are applied a frame at a time (`frameBatch`), not one render each; a snapshot shows at once.
  useEffect(() => {
    if (!id) return;
    let active = true;
    const batch = frameBatch<SessionEvent>((events) => setState((s) => events.reduce(applySessionEvent, s)));
    const stop = relay.follow(computerId, id, (event) => {
      if (!active) return;
      if (event.type === 'snapshot') {
        setHasSnapshot(true);
        lastSnapshot.current = event.state.items;
        if (target.current) {
          savePreview(target.current, recentMessages(event.state.items), id);
          targetAtSave.current = target.current;
          lastSave.current = Date.now();
        }
      }
      if (event.type === 'closed') {
        setUnavailable(true);
        if (['not_allowed', 'not_found', 'not_authenticated', 'locked', 'outside_workspace', 'team_verification_pending'].includes(event.reason)) {
          latestVisit.current = null;
          if (target.current) savePreview(target.current, [], id);
          setHasSnapshot(false);
          setReading(null);
          setDisclosures(new Map());
          batch.push({ type: 'snapshot', state: EMPTY_SESSION });
        }
      }
      if (event.type === 'snapshot') setUnavailable(false);
      batch.push(event);
      if (event.type === 'snapshot' || event.type === 'older' || event.type === 'closed') batch.flush();
    }, OPENING_WINDOW);
    return () => { active = false; stop(); batch.stop(); };
  }, [relay, computerId, id]);

  useEffect(() => {
    if (!cacheScope || !hasSnapshot || unavailable || !id) return;
    const snapshot = state.items === lastSnapshot.current;
    // A snapshot may arrive before the page receives its grant. Save it as soon as both are available.
    if (snapshot && lastSave.current && targetAtSave.current === cacheScope) return;
    const save = () => {
      savePreview(cacheScope, recentMessages(state.items), id);
      lastSave.current = Date.now();
      targetAtSave.current = cacheScope;
    };
    if (snapshot) { save(); return; }
    const timer = setTimeout(save, Math.max(0, Math.min(2000, lastSave.current + 10000 - Date.now())));
    return () => clearTimeout(timer);
  }, [cacheScope, id, hasSnapshot, state.items, unavailable]);
  const [rawConfig, setConfig, configUnavailable] = useConfiguration(computerId, id, !id || hasSnapshot || unavailable);
  const config = useMemo(() => rawConfig && teamConfiguration(rawConfig, team.id), [rawConfig, team.id]);
  // DSH's own presets (ADR 0108): its default unless the member picks another, which must be one it can run.
  const [manualPreset, setManualPreset] = useState('');
  const chosenPreset = manualPreset ? config?.presets.find(item => item.id === manualPreset && !item.blocked)?.id : undefined;
  const defaultBlocked = !!config?.presets.some(item => item.isDefault && item.blocked);
  const options = { ...draftOptions, cwd: config?.directories.find(item => item.path === draftOptions.cwd)?.path, agentPreset: chosenPreset };
  const registry = useWorkspaceProjection((workspaceLink && !id) || config?.dedicatedDirectories?.[team.id] ? computerId : '');
  const workspace = workspaceLink && registry?.items.find(item => item.id === workspaceLink.id && config?.directories.some(d => d.path === item.path));
  const directory = config && (options.cwd ?? defaultDirectory(config.directories, config.teamDirectories, team.id));
  const defaultModelHidden = !!rawConfig?.defaultModel && !visibleProvider(rawConfig.defaultModel.provider, team.id);
  const [tookModel, setTookModel] = useState(false);
  if (!id && !tookModel && modelId && config?.models.some(item => item.id === modelId && item.provider === teamProvider(team.id))) {
    setTookModel(true);
    setOptions(current => ({ ...current, model: {provider:teamProvider(team.id),model:modelId} }));
  }
  // A delivery names its task; only a computer whose tasks this page shows is asked for them.
  const { tasks: taskList } = useTasks(tasks && hasSnapshot ? computerId : '');
  const files = useFiles(computerId, config, configUnavailable);
  // The first message, shown until the session's own copy of it arrives.
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const retargetFiles = files.retarget;
  useEffect(() => {
    // Switching the requested Workspace before the first message rebinds any provisional attachment target.
    if (!id) retargetFiles();
  }, [id, workspace?.id, directory, options.agentPreset, retargetFiles]);
  // The session's right sidebar, kept per session in this browser, as DSH keeps its own.
  const [sidebar, changeSidebar] = useSidebarState(id ? `${computerId}.${id}` : null);
  // A file the conversation names opens in a tab of the sidebar, where the computer's plugin can read it.
  const openFile = config?.files && id ? (target: FileTarget) => changeSidebar((s) => openTab(s, { kind: 'file', path: target.path, line: target.line })) : undefined;
  const openArtifact = (artifact: PublishedArtifact) => changeSidebar((s) => openTab(s, { kind: 'artifact', artifact }));

  const [disclosures, setDisclosures] = useState<ReadonlyMap<string, boolean> | null>(null);
  const expanded = useMemo(() => disclosures ?? new Map(visit?.value.expanded), [disclosures, visit]);
  const isWorkOpen = (work: string) => expanded.get(work) === true;
  const setDisclosure = (key: string, open: boolean) => setDisclosures(previous => new Map(previous ?? expanded).set(key, open));
  const [reading, setReading] = useState<HistoryWindow | null>(null);
  const [seeking, setSeeking] = useState<number | null>(null);
  const lookup = useRef<AbortController | null>(null);
  useEffect(() => () => lookup.current?.abort(), [computerId, id]);
  const items = reading?.items ?? state.items;
  const liveRows = useMemo(() => rowsOf(state.items), [state.items]);
  const rows = useMemo(() => reading ? rowsOf(reading.items) : liveRows, [liveRows, reading]);
  // Each turn's files, gathered at its end once it ends (`turnTails`).
  const endedTurns = useMemo(() => new Set(items.flatMap((item) => (item.kind === 'turn-end' ? [item.turn] : []))), [items]);
  const changedTurns = useMemo(() => changesByTurn(items), [items]);
  // A turn's changes come from the computer's own record of them, and open as its review in the sidebar.
  const changes = useMemo<ChangesSource | undefined>(() => (config?.files && id ? {
    load: (seq) => relay.turnChanges(computerId, id, seq),
    diff: (seq, index) => relay.changeDiff(computerId, id, seq, index),
    open: (seq, turn, index) => changeSidebar((s) => openTab(s, { kind: 'changes', seq, turn, index })),
  } : undefined), [config?.files, id, relay, computerId, changeSidebar]);
  const running = state.status === 'running';
  const hero = !id && !sent;
  const sessionKey = `${computerId}.${id || `new:${workspace?.id ?? ''}`}`;
  const scroll = useConversationScroll(sessionKey);
  const liveTurns = useMemo(() => turnsOf(state.items), [state.items]);
  const turns = useMemo(() => reading ? turnsOf(reading.items) : liveTurns, [reading, liveTurns]);
  const shownRows = visibleConversationRows(rows, isWorkOpen);
  const turnAnchors = visibleAnchors(turns, items, new Set(shownRows.map(row => row.id)));
  if (reading?.target) turnAnchors.set(reading.target.id, reading.target.turn);
  const latestTurn = liveTurns.at(-1)?.turn;
  const review = teamworkReview(state.pending);
  const cardStyle = review ? 'flex flex-col gap-3 rounded-xl border border-t-[3px] border-t-signal bg-background p-4 shadow-sm [overflow-wrap:anywhere]' : 'flex flex-col gap-2 border-l-[3px] border-signal pl-3';
  const reviewContent = review && state.pending && <>
    {review.summary && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{review.summary}</p>}
    {review.more && <details key={state.pending.id} className="rounded-lg bg-muted px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">{t('reviewDetails')}</summary>
      <div className="mt-2 max-h-[32dvh] overflow-auto whitespace-pre-wrap">{state.pending.detail}</div>
    </details>}
  </>;
  const live = !reading && running && !state.pending && !state.closed && !liveTurns.at(-1)?.ended;
  const index = useTurnDirectory(relay, computerId, id, hasSnapshot && !unavailable && !state.closed, latestTurn);
  const total = index.total ? Math.max(index.total, latestTurn ?? 0) : relay.historyPage && state.earlier !== null ? latestTurn : undefined;
  const destination = useRef<number | 'latest' | 'top' | null>(null);
  function backToLive(target: number | 'latest') {
    lookup.current?.abort();
    setSeeking(null);
    if (reading) {
      destination.current = target;
      setReading(null);
    } else if (target === 'latest') scroll.tail(true);
  }
  async function navigateTurn(turn: number, before?: number) {
    lookup.current?.abort();
    setSeeking(null);
    if (before === undefined && scroll.scrollToTurn(turn)) return;
    if (before === undefined && reading && liveTurns.some(entry => entry.turn === turn)) return backToLive(turn);
    const read = relay.historyPage;
    const controller = new AbortController();
    lookup.current = controller;
    setSeeking(turn);
    try {
      const fetchPage = async (cursor: number, size: number) => {
        if (!read) throw new RelayError('configuration_unsupported');
        const result = await read(computerId, id, cursor, size);
        controller.signal.throwIfAborted();
        return result;
      };
      let page: HistoryWindow | null = null;
      if (relay.sessionWindow && index.total) {
        try {
          if (before !== undefined && reading) {
            const older = before <= reading.before && before === reading.earlier;
            page = await relay.sessionWindow(computerId, id, older ? Math.max(0, before - 1) : reading.before, older ? 49 : 0, older ? 0 : 49);
          } else {
            const entry = await index.resolve(turn);
            controller.signal.throwIfAborted();
            if (entry) {
              page = await relay.sessionWindow(computerId, id, entry.promptSeq, 8, 41);
              const promptId = `seq-${entry.promptSeq}`;
              if (page.items.some(item => item.kind === 'user' && item.id === promptId)) page.target = { turn, id: promptId };
            }
          }
        } catch (error) {
          if (!(error instanceof RelayError && error.code === 'configuration_unsupported')) throw error;
        }
      }
      if (!page && state.earlier !== null && !controller.signal.aborted) {
        page = before !== undefined && reading ? await adjacentPage(reading, before, fetchPage) : await seekTurn(turn, state.earlier, fetchPage);
      }
      if (controller.signal.aborted) return;
      if (!page) return setFailed(t('turnUnavailable'));
      const visible = visibleConversationRows(rowsOf(page.items), isWorkOpen);
      if (before === undefined && !page.target) {
        const anchors = visibleAnchors(turnsOf(page.items), page.items, new Set(visible.map(row => row.id)));
        if (![...anchors.values()].includes(turn)) return setFailed(t('turnUnavailable'));
      }
      destination.current = before === undefined ? turn : 'top';
      setReading(page);
    } catch (error) {
      if (!controller.signal.aborted) setFailed(word(error, 'read'));
    } finally {
      if (!controller.signal.aborted) setSeeking(null);
    }
  }
  // Only save an authorized, visible visit. An abandoned preview cannot refresh its own TTL.
  useLayoutEffect(() => {
    const element = scroll.scroller.current;
    latestVisit.current = !element || !cacheScope || !id || !hasSnapshot || unavailable || staging || reading ? null : () => {
      const position = captureReading(element);
      const kept = recentMessages(state.items);
      const anchor = position && kept.find(row => row.id === position.anchor);
      if (anchor && position) anchor.readingOffset = position.offset;
      savePreview(cacheScope, kept, id);
      const records = liveRows.filter(row => row.kind !== 'failed');
      saveHot(cacheScope, { rows: records, expanded: [...expanded], position } satisfies SessionVisit, id);
    };
  }, [cacheScope, id, hasSnapshot, unavailable, staging, reading, scroll.scroller, state.items, liveRows, expanded]);
  useLayoutEffect(() => () => latestVisit.current?.(), []);

  const restore = scroll.restore;
  useLayoutEffect(() => {
    if (!staging || !preview?.length) return;
    const anchor = preview.find(row => row.readingOffset !== undefined);
    resume.current = visit?.value.position ?? (anchor ? { anchor: anchor.id, offset: anchor.readingOffset! } : null);
    if (!restore(resume.current)) restore(null);
    const viewport = scroll.scroller.current;
    if (!viewport) return;
    const remember = () => { resume.current = captureReading(viewport); };
    viewport.addEventListener('scroll', remember);
    return () => viewport.removeEventListener('scroll', remember);
  }, [preview, staging, restore, visit, scroll.scroller]);
  const refreshConversation = scroll.refresh;
  const jump = scroll.scrollToTurn;
  const tail = scroll.tail;
  useLayoutEffect(() => {
    if (staging) return;
    const position = resume.current;
    resume.current = undefined;
    if (position && !reading && destination.current === null) {
      if (!restore(position)) tail();
      return;
    }
    const target = destination.current;
    destination.current = null;
    if (target === 'latest') tail();
    else if (target === 'top') scroll.scroller.current?.scrollTo({ top: 0 });
    else if (target !== null && !jump(target, false)) setFailed(t('turnUnavailable'));
    else if (!reading) refreshConversation(state.earlier);
  }, [reading, state.items, state.earlier, state.pending?.id, staging, refreshConversation, restore, jump, tail, scroll.scroller, t]);

  async function act(run: () => Promise<void>) {
    setBusy(true);
    setFailed(null);
    try {
      await run();
      return true;
    } catch (error) {
      setFailed(word(error, 'write'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const [reveal, setReveal] = useState({ path: '', revision: 0 });
  const navigate = useNavigate();
  const byId = !options.cwd && workspace;
  const chosen = { cwd: byId ? undefined : directory ?? undefined, workspaceId: byId ? byId.id : undefined, agentPreset: options.agentPreset, teamId: team.id };
  const references: ReferenceScope = {
    relay, computerId, sessionId: id, sessions, teamId: team.id, teamName: team.name, workspace: JSON.stringify(chosen),
    target: async () => {
      if (id) return id;
      if (!config || (!directory && !workspace)) throw new RelayError('no_directory');
      return (await files.target(chosen)).id;
    },
  };
  const previewReference = useReferencePreview();
  async function openReference(item: ReferenceCandidate) {
    if (item.kind === 'file' && openFile) return openFile({ path: item.id });
    if (item.kind === 'directory' && openFile) {
      setReveal(old => ({ path: item.id, revision: old.revision + 1 }));
      return changeSidebar(s => openTab(s, { kind: 'files' }));
    }
    if (item.kind === 'session' && sessions?.some(s => s.id === item.id)) return started(encodeURIComponent(item.id));
    if (item.kind === 'knowledge' || item.kind === 'artifact') {
      try {
        const binding = await readReferenceTeam(references, id);
        const page = item.kind === 'knowledge' ? 'knowledge' : 'artifacts';
        const path = `/teams/${encodeURIComponent(binding.team)}/${page}/${encodeURIComponent(item.id)}`;
        if (!previewReference(path)) return navigate(path);
        return;
      } catch { /* Do not try a different team. */ }
    }
    toast.error(t('references.failed'));
  }
  async function checkTeam(message: string, session: string) {
    if (!parseReferences(message).some(ref => ref.kind === 'knowledge' || ref.kind === 'artifact')) return;
    const binding = await readReferenceTeam(references, session);
    if (!binding.fixed || (!id && binding.team !== team.id)) throw new RelayError('unavailable');
  }
  async function start(text?: string) {
    if (text !== undefined) setSent(text || files.files.map((file) => file.name).join(', '));
    const ok = await act(async () => {
      if (!config) throw new RelayError('unavailable');
      if (!directory && !workspace) throw new RelayError('no_directory');
      if (!options.agentPreset && (manualPreset || defaultBlocked)) throw new RelayError('preset_unavailable');
      if ((defaultModelHidden && !options.model) || (options.model && !config.models.some(m => m.provider === options.model!.provider && m.id === options.model!.model))) throw new RelayError('model_unavailable');
      // References and uploads share the same provisional session, including a retry after a failed upload.
      const created = await files.target(chosen);
      if (options.model) await relay.selectModel(computerId, created.id, options.model);
      if (options.permission) await relay.selectPermission(computerId, created.id, options.permission);
      // Started from this team's page, the session works for this team even outside its workspace (ADR 0109).
      await bindSessionTeam(relay, computerId, created.id, team.id);
      // The session exists from here: it is followed and in the address, and a failed send is retried in it.
      if (text) await checkTeam(text, created.id);
      setId(created.id);
      started(created.id, byId ? byId.path : directory!, !!original && !question);
      // A skill needs the new session's team and model before its first, explicit submission.
      if (text === undefined) return;
      if (files.files.length) await files.send(created.id, text);
      else await relay.prompt(computerId, created.id, text);
    });
    if (!ok) setSent('');
    return ok;
  }

  const current = id ? config?.current : null;
  const preset = current ? config?.presets.find((item) => item.id === current.agentPreset) : undefined;
  const presetName = preset ? presetDisplayName(preset, (id) => t(`settings.agentPresets.${id}`)) : current?.agentPreset ?? t('settings.noPreset');
  const folder = current && teamFolderLabel(config ?? undefined, team, current.cwd, registry?.items.find(item => item.path === current.cwd)?.title, name => t('settings.historyWorkspace', { name }));
  const directoryTitle = folder?.name ?? (current ? directoryDisplayTitle({ path: current.cwd, name: directoryName(current.cwd) || current.cwd }, sessions, t('settings.defaultWorkspace')) : '');

  const [picker, setPicker] = useState<'model' | 'permission' | 'rename' | null>(null);
  const session = sessions?.find(s => s.id === id && s.marks);
  const latest = [...(reading ? changesByTurn(state.items) : changedTurns)].at(-1);
  const settingsEnabled = !running && !state.pending;

  // Only a paginated snapshot needs a separate, hidden column for opening measurements.
  const measuring = staging && hasSnapshot && state.earlier !== null;
  const showPreview = staging && !hasSnapshot;

  function renderMessages(passive: boolean) {
    const messages = passive ? visibleConversationRows(preview ?? [], isWorkOpen) : shownRows;
    const summaryOnly = passive && !visit;
    return turnTails(messages, endedTurns, changedTurns).map((entry) => {
      if (entry.kind === 'tail') return <TurnFiles key={`tail-${entry.turn}`} turn={entry.turn} delivered={entry.delivered} changes={entry.changes} source={passive ? undefined : changes} openFile={passive ? undefined : openFile} />;
      const row = entry.row;
      return row.kind === 'user' ? (
        <div key={row.id} data-reading-id={row.id} data-turn-anchor={turnAnchors.get(row.id)} className="session-user-row group/message ml-auto flex flex-col items-end gap-1.5">
          {!!row.attachments?.length && <SessionAttachments passive={passive} client={relay} computerId={computerId} sessionId={id} files={row.attachments} />}
          {!passive && row.reminders?.map((reminder) => (
            <ReminderNote key={`${reminder.scheduleId}-${reminder.occurrenceAt}`} occurrenceAt={reminder.occurrenceAt} task={taskList?.find((task) => task.id === reminder.scheduleId)} base={tasks} />
          ))}
          {(row.text || row.teamwork || row.teamworkSkill) && <p className="max-w-full rounded-2xl bg-secondary px-4 py-2.5 whitespace-pre-wrap [overflow-wrap:anywhere]">
            {(row.teamwork || row.teamworkSkill) && <span className="mb-1.5 flex min-w-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap">
              <span className="shrink-0 text-muted-foreground">/teamwork</span>
              {row.teamwork && <>
                <TeamIcon team={{ ...row.teamwork, icon: row.teamwork.icon ?? null }} className="size-4 rounded" />
                <bdi className="truncate" title={row.teamwork.name}>{row.teamwork.name}</bdi>
              </>}
            </span>}
            <ReferenceMessage text={row.text} open={passive ? undefined : openReference} />
          </p>}
          <MessageActions passive={passive} text={row.text} createdAt={row.createdAt} />
        </div>
      ) : row.kind === 'artifact' ? (
        <ArtifactCard key={row.id} artifact={row.artifact} onOpen={passive ? undefined : () => openArtifact(row.artifact)} />
      ) : row.kind === 'assistant' ? (
        <div key={row.id} data-reading-id={row.id} data-turn-anchor={turnAnchors.get(row.id)} className="group/message min-w-0">
          <SessionMarkdown teamId={team.id} passive={passive} text={row.text} streaming={!passive && row.streaming} openFile={passive || row.streaming ? undefined : openFile} />
          {row.interrupted && <p className="mt-1 text-xs text-muted-foreground">{t('replyStopped')}</p>}
          <MessageActions passive={passive} text={row.text} createdAt={row.createdAt} onLoop={!handoff?.spaceId && !row.streaming && row.text.trim() ? () => startLoop(handoff?.subject, row.text) : undefined} />
        </div>
      ) : row.kind === 'failed' ? (
        <div key={row.id} role="alert" className="flex items-start gap-3 rounded-md border border-destructive/40 px-3 py-2 text-destructive">
          <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row.noModel ? t('noModel') : t('turnFailed', { message: row.message })}</p>
          <Button type="button" size="sm" variant="ghost" disabled={busy || running} onClick={() => { scroll.tail(true); void act(() => relay.prompt(computerId, id, '', undefined, 'queue')); }}>{t('retryGeneration')}</Button>
        </div>
      ) : row.kind === 'work' ? (
        <div key={row.id} data-reading-id={row.id} data-turn-anchor={turnAnchors.get(row.id)}><WorkToggle seconds={row.durationSeconds} open={isWorkOpen(row.id)} onToggle={summaryOnly ? undefined : () => setDisclosure(row.id, !isWorkOpen(row.id))} /></div>
      ) : row.kind === 'steps' ? (
        <div key={row.id} data-reading-id={row.id} data-turn-anchor={turnAnchors.get(row.id)}><SessionSteps row={row} passive={passive} disabled={summaryOnly}
          expanded={expanded.get(row.id)} onExpandedChange={open => setDisclosure(row.id, open)} active={!passive && live && row === rows.at(-1)} openFile={passive ? undefined : openFile} /></div>
      ) : null;
    });
  }

  const composerNode = (
        <div className={cn('flex flex-col gap-1', hero ? 'session-content mx-auto my-auto w-full pb-[10vh]' : 'session-composer session-content z-20 mx-auto shrink-0 pt-2 pb-4')}>
          {hero && notice}
          {hero && (
            <section className="flex flex-col items-center gap-3 pb-8 text-center md:pb-10">
              <HeroIcon className="size-10 text-muted-foreground" aria-hidden />
              <h2 className="text-2xl font-semibold tracking-tight">{name}</h2>
              <p className="text-sm text-muted-foreground">{t('heroSubtitle')}</p>
          </section>
        )}
        {!id && config && (
          <StartSettings onPreset={setManualPreset} config={config} disabled={sent !== ''} value={options} workspace={workspace} registry={registry} sessions={sessions} onChange={(next) => {
            // Another folder or preset is another session: files sent to the old one are sent again.
            if (next.cwd !== options.cwd || next.teamId !== options.teamId || next.agentPreset !== options.agentPreset) files.retarget();
            setOptions(next);
          }} />
        )}
        {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
        {picker === 'rename' && session && <RenameSessionDialog computerId={computerId} session={session} onClose={() => setPicker(null)} />}
        <TodoPanel todos={state.todos} />
        {id && <GoalDock computerId={computerId} sessionId={id} goal={state.goal} activation={state.goalActivation} client={relay} />}
        {id && <QueuedMessages queue={state.queue ?? []} running={running} disabled={busy || !!preview || !!state.closed}
          update={(itemId, action) => act(() => relay.updateQueue(computerId, id, itemId, action))} />}
        <Composer
          key={original ? questionKey : team.id}
          history={liveRows}
          earlier={state.earlier}
          loadHistory={() => act(() => scroll.older(state.earlier, readEarlier))}
          references={references}
          slash={{
            relay, computerId, sessionId: id, config, running: !settingsEnabled || !!state.closed,
            prepare: () => start(),
            actions: {
              model: settingsEnabled && config?.models.length && (!id || current) ? () => setPicker('model') : undefined,
              permission: settingsEnabled && config?.permissions && (!id || config.permissions.current !== null) ? () => setPicker('permission') : undefined,
              new: id ? () => started('') : undefined,
              rename: session ? () => setPicker('rename') : undefined,
              files: config?.files && id ? () => changeSidebar(s => openTab(s, { kind: 'files' })) : undefined,
              changes: changes && latest ? () => changes.open(latest[1], latest[0], 0) : undefined,
              stop: running ? () => void act(() => relay.cancel(computerId, id)) : undefined,
            },
          }}
          busy={busy || !!preview || (!id && sent !== '')}
          rows={hero ? 3 : 2}
          question={question}
          toggleCitation={toggleCitation}
          draftKey={original ? `${sessionKey}:ask:${team.id}:${handoff?.me}:${questionKey}` : sessionKey}
          initialPrompt={original?.initial}
          placeholder={t(id ? 'promptPlaceholder' : 'firstPlaceholder')}
          files={files}
          stop={running ? { run: () => void act(() => relay.cancel(computerId, id)), disabled: busy } : undefined}
          tools={config && (
            <PermissionSettings
              open={picker === 'permission'} onOpenChange={open => setPicker(open ? 'permission' : null)}
              computerId={computerId}
              sessionId={id}
              config={config}
              setConfig={setConfig}
              disabled={busy || running || !!state.pending || (!id && sent !== '')}
              value={options.permission}
              onChange={(preset) => setOptions({ ...options, permission: preset })}
            />
          )}
          send={(message, mode) => {
            backToLive('latest');
            if (!id) return start(question ? [question.context, questions('guard'), message].filter(Boolean).join('\n\n') : message);
            return act(async () => {
              await checkTeam(message, id);
              if (files.files.length) await files.send(id, message, mode);
              else await relay.prompt(computerId, id, message, undefined, mode);
            });
          }}
        >
          {config && (
            <ModelSettings
              open={picker === 'model'} onOpenChange={open => setPicker(open ? 'model' : null)}
              computerId={computerId}
              sessionId={id}
              config={config}
              setConfig={setConfig}
              disabled={busy || running || !!state.pending || (!id && sent !== '')}
              value={options}
              defaultHidden={defaultModelHidden}
              currentModelName={id ? rawConfig?.models.find(item => item.provider === current?.model?.provider && item.id === current?.model?.model)?.name : undefined}
              onChange={setOptions}
            />
          )}
        </Composer>
      </div>
  );

  // One width container for the conversation and the composer below it, so `.session-content` resolves to the same
  // width in both and the docks line up with the text.
  return (
    <div className={cn('@container flex h-dvh min-w-0 flex-1 flex-col', hero ? 'overflow-y-auto' : 'overflow-hidden')}
      onWheelCapture={stop} onPointerDownCapture={stop} onKeyDownCapture={stop}>
      {!hero && (
        <header className="flex h-[76px] shrink-0 flex-col justify-center gap-1 border-b-[0.5px] border-border bg-background px-5 md:px-7">
          <div className="flex h-[30px] shrink-0 items-center gap-3">
            <h2 title={id ? title : t('newTitle')} className="min-w-0 shrink truncate text-base font-medium">{id ? title : t('newTitle')}</h2>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {id && tasks && <SessionTasks computerId={computerId} tasks={taskList} items={state.items} sessionId={id} base={tasks} />}
              {id && !sidebar.open && <SidebarOpenButton onOpen={() => changeSidebar((s) => setOpen(s, true))} />}
            </div>
          </div>
          {current && (
            <p className="flex h-4 min-w-0 items-center gap-1.5 text-xs text-muted-foreground" title={current.cwd}>
              {folder?.primary ? <TeamIcon team={team} className="size-3.5 shrink-0" /> : <Folder className="size-3.5 shrink-0" aria-hidden />}
              <span className="max-w-40 truncate">{directoryTitle}</span>
              <span aria-hidden>·</span>
              <span className="max-w-40 truncate">{presetName}</span>
            </p>
          )}
        </header>
      )}
      <div ref={scroll.frame} className={cn('relative flex min-h-0 flex-col', hero ? 'flex-none' : 'flex-1')}>
        <div ref={scroll.scroller} onScroll={scroll.onScroll} className="session-conversation-scroll absolute inset-0 overflow-y-auto">
          {staging && (preview?.length
            ? <p role="status" className="sticky top-0 z-10 mx-auto h-0 w-fit text-xs text-muted-foreground"><span className="rounded bg-background px-2">{t('cachedPreview')}</span></p>
            : <Loader role="status" className="mx-auto mt-5 size-4 animate-spin text-muted-foreground" />)}
          {measuring && <div className="session-content mx-auto flex min-w-0 flex-col gap-5 py-5">
            {notice}
            <div className="session-chat-flow flex flex-col text-sm">{renderMessages(true)}</div>
          </div>}
          <section ref={content} inert={measuring} className={cn('session-content mx-auto flex min-w-0 flex-col gap-5 py-5', measuring && 'invisible absolute inset-x-0 top-0')}>
            {!hero && !measuring && notice}
            {reading?.earlier != null && <Button type="button" variant="ghost" size="sm" className="self-center" disabled={seeking !== null}
              onClick={() => void navigateTurn(turns[0]?.turn ?? 1, reading.earlier!)}>{t('earlier')}</Button>}
            {!hero && !reading && state.earlier !== null && (
              <Button type="button" variant="ghost" size="sm" className="self-center" disabled={busy || scroll.loadingOlder} onClick={() => void act(() => scroll.older(state.earlier, readEarlier))}>
                {scroll.loadingOlder && <Loader className="size-3.5 motion-safe:animate-spin" aria-hidden />}
                {scroll.loadingOlder ? t('loadingEarlier') : t('earlier')}
              </Button>
            )}
            {!hero && (
              <div className="session-chat-flow flex flex-col text-sm">
            {rows.length === 0 && sent && (
              <p className="ml-auto max-w-[85%] rounded-2xl bg-secondary px-4 py-2.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{sent}</p>
            )}
            {renderMessages(showPreview)}
            {reading && <Button type="button" variant="ghost" size="sm" className="self-center" disabled={seeking !== null}
              onClick={() => reading.hasLater === false || state.earlier === null || reading.before >= state.earlier ? backToLive(liveTurns[0]?.turn ?? 'latest')
                : void navigateTurn(turns.at(-1)?.turn ?? 1, Math.min(state.earlier, reading.before + 40))}>{t('newerMessages')}</Button>}
            {((live && (!rows.length || rows.at(-1)?.kind === 'user')) || (!reading && !rows.length && sent && !failed)) && (
              <p role="status" className="session-shimmer w-fit text-sm text-muted-foreground">{t('activity.analyzing')}</p>
            )}
            {state.pending?.kind === 'question' && (
              <div className={cardStyle}>
                {(state.pending.header || state.pending.progress) && <p className="text-sm text-muted-foreground">{[state.pending.header, state.pending.progress && `${state.pending.progress.current}/${state.pending.progress.total}`].filter(Boolean).join(' · ')}</p>}
                {state.pending.subject && <p className="font-semibold">{state.pending.subject}</p>}
                <p id="session-question" className="font-medium">{state.pending.question}</p>
                {reviewContent}
                {!review && state.pending.detail && <div className="max-h-[45dvh] overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere]">{state.pending.detail}</div>}
                {!state.pending.intent ? <form key={state.pending.id} className="flex flex-col gap-2" onSubmit={(event) => {
                  event.preventDefault();
                  if (busy) return;
                  const data = new FormData(event.currentTarget);
                  const custom = String(data.get('answer') ?? '').trim();
                  const selected = data.getAll('choice').map(String);
                  if (!selected.length && !custom) { setFailed(t('answerRequired')); return; }
                  void act(() => relay.answer(computerId, id, state.pending!.id, { kind: 'question', selected, ...(custom && { custom }) }));
                }}>
                  <fieldset disabled={busy} aria-labelledby="session-question" className="flex flex-col gap-1">
                    {state.pending.options.map(option => <label key={option.id} className="flex cursor-pointer items-start gap-2 rounded-md border p-2">
                      <input className="mt-1" type={state.pending?.kind === 'question' && state.pending.multiSelect ? 'checkbox' : 'radio'} name="choice" value={option.id} />
                      <span>{option.label}{option.description && <small className="block text-muted-foreground">{option.description}</small>}</span>
                    </label>)}
                  </fieldset>
                  <label className="flex flex-col gap-1 text-sm">{t(!state.pending.options.length ? 'writeAnswer' : state.pending.multiSelect ? 'extraAnswer' : 'otherAnswer')}
                    <textarea name="answer" disabled={busy} className="w-full rounded-md border bg-background p-2" />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" type="submit" disabled={busy}>{t('submitAnswer')}</Button>
                    <Button size="sm" type="button" variant="ghost" disabled={busy} onClick={() => void act(() => relay.answer(computerId, id, state.pending!.id, { kind: 'question', selected: [] }))}>{t('skipQuestion')}</Button>
                  </div>
                </form> : <div className="flex flex-wrap gap-2">
                  {state.pending.options.map((option) => (
                    <Button key={option.id} size="sm" variant={review && option.action === 'approve' ? 'default' : 'outline'} disabled={busy} onClick={() => void act(() => relay.answer(computerId, id, state.pending!.id, { kind: 'question', selected: [option.id] }))}>
                      <span className="whitespace-normal text-start">{review && option.action === 'reject' ? t('reviewCancel') : option.label}{option.description && <small className="block font-normal">{option.description}</small>}</span>
                    </Button>
                  ))}
                </div>}
              </div>
            )}
            {state.pending?.kind === 'approval' && (
              <div className={cardStyle}>
                <p className="font-medium">{review ? 'Teamwork' : state.pending.title}</p>
                {reviewContent}
                {!review && state.pending.detail && <pre className="overflow-x-auto text-xs whitespace-pre-wrap">{state.pending.detail}</pre>}
                <ApprovalActions callId={state.pending.callId} key={JSON.stringify([computerId, id, state.pending.id, state.pending.callId])} computerId={computerId} sessionId={id} busy={busy}
                  onAnswer={(approve, fullAccessOffer) => void act(async () => {
                    await relay.answer(computerId, id, state.pending!.id, { kind: 'approval', approve, fullAccessOffer });
                    if (fullAccessOffer) setConfig(read => read?.permissions ? { ...read, permissions: { ...read.permissions, current: fullAccessOffer.preset } } : read);
                  })} />
              </div>
            )}
            {state.closed && <p role="alert" className="text-destructive">{word(new RelayError(state.closed, undefined, state.closedRetryable), 'read')}</p>}
          </div>
        )}
        {id && (
          <SessionSidebar
            state={sidebar}
            change={changeSidebar}
            canBrowse={!!config?.files}
            body={({ tab, pane, reload, onReload }) => {
              if (tab.kind === 'artifact') {
                return (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <ArtifactViewer key={`${tab.artifact.artifactId}-${tab.artifact.version}`} teamId={tab.artifact.teamId} artifactId={tab.artifact.artifactId} version={tab.artifact.version} />
                  </div>
                );
              }
              if (tab.kind === 'files') {
                return <FilesPage key={reveal.revision} directory={reveal.path} client={relay} computerId={computerId} sessionId={id} root={current?.cwd} word={error => word(error, 'read')} reload={reload} onReload={onReload}
                  onOpen={(path) => changeSidebar((s) => openTab(s, { kind: 'file', path }, { pane: pane.id }))} />;
              }
              if (tab.kind === 'changes') {
                return <ChangesReview client={relay} computerId={computerId} sessionId={id} root={current?.cwd} word={error => word(error, 'read')} seq={tab.seq} index={tab.index}
                  onOpenFile={(path) => changeSidebar((s) => openTab(s, { kind: 'file', path }, { pane: pane.id }))} />;
              }
              if (tab.kind === 'file') {
                return <FileView client={relay} computerId={computerId} sessionId={id} root={current?.cwd} path={tab.path} line={tab.line} word={error => word(error, 'read')} reload={reload} onReload={onReload}
                  onOpen={(path) => changeSidebar((s) => openTab(s, { kind: 'file', path }, { replace: true, pane: pane.id }))} />;
              }
              return null;
            }}
          />
        )}

          </section>
        </div>
        {seeking !== null && <span role="status" className="absolute top-2 left-1/2 flex items-center gap-2 rounded-lg bg-background p-2 text-sm shadow"><Loader className="size-4 animate-spin" />{t('turnJump', { turn: seeking })}</span>}
        {!hero && (reading || !scroll.following) && (
          <button type="button" aria-label={state.pending ? undefined : t('backToBottom')} title={t('backToBottom')} onClick={() => backToLive('latest')} className="session-to-bottom" data-pending={state.pending ? '' : undefined}>
            <ArrowDown aria-hidden />{state.pending && t(state.pending.kind === 'approval' ? 'pendingApproval' : 'pendingAnswer')}
          </button>
        )}
        {!hero && !staging && <TurnRail total={total} turns={reading ? [...liveTurns, ...turns] : turns} activeTurn={scroll.activeTurn}
          summaries={index.entries} onPreview={index.total ? index.resolve : undefined} onNavigate={turn => void navigateTurn(turn)} />}
      </div>
      {composerNode}
    </div>
  );
}

const modelKey = (model: ModelSelection | null | undefined) => (model ? JSON.stringify([model.provider, model.model]) : '');

/** A chip on the composer: a `Select` without its outline, as DSH draws the controls in its input bar. */
const chip = 'h-7 max-w-56 gap-1 border-transparent bg-transparent px-1.5 text-xs shadow-none hover:bg-accent';

type FullAccessOffer = NonNullable<SessionConfiguration['permissions']>['fullAccessOffer'];

function ApprovalActions({ computerId, sessionId, callId, busy, onAnswer }: {
  callId?: string;
  computerId: string; sessionId: string; busy: boolean; onAnswer: (approve: boolean, offer?: FullAccessOffer) => void;
}) {
  const t = useTranslations('team.dsh');
  const relay = useSessionClient();
  const [offer, setOffer] = useState<FullAccessOffer>();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!callId) return;
    let live = true;
    relay.configuration(computerId, sessionId).then(config => {
      const offered = config.permissions?.fullAccessOffer;
      if (live) setOffer(config.current?.sessionId === sessionId && offered?.callId === callId ? offered : undefined);
    }, () => { if (live) setOffer(undefined); });
    return () => { live = false; };
  }, [relay, computerId, sessionId, callId]);
  return <>
    {offer && <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" checked={checked} disabled={busy} onChange={event => setChecked(event.target.checked)} />
      <span>{t('fullAccessSession')}<span className="block text-xs text-muted-foreground">{t('fullAccessWarning')}</span></span>
    </label>}
    <div className="flex gap-2">
      <Button size="sm" disabled={busy} onClick={() => onAnswer(true, checked ? offer : undefined)}>{t(checked && offer ? 'allowAndSwitch' : 'allow')}</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => onAnswer(false)}>{t('deny')}</Button>
    </div>
  </>;
}

/** Never apply configuration from another computer or session, including late responses. */
type ConfigUpdate = (update: (previous: SessionConfiguration | null) => SessionConfiguration | null) => void;
type PageConfiguration = readonly [SessionConfiguration | null, ConfigUpdate, boolean, WorkspaceScope | null];
export const PageConfigurationContext = createContext<{ computerId:string; sessionId:string; value:PageConfiguration } | null>(null);

export function useConfiguration(computerId: string, sessionId: string, enabled: boolean, refresh = 0, earlyScope = false): PageConfiguration {
  const relay = useSessionClient();
  const inherited = useContext(PageConfigurationContext);
  const shared = inherited?.computerId === computerId && inherited.sessionId === sessionId ? inherited.value : null;
  const key = JSON.stringify([computerId, sessionId, refresh]);
  const [state, setState] = useState<{ key:string; data:SessionConfiguration | null; scope:WorkspaceScope | null; failed:boolean }>();
  const provided = !!shared;
  useEffect(() => {
    if (provided || !enabled || !computerId) return;
    let live = true;
    const scopeReady = (scope:WorkspaceScope) => { if (live) setState(previous => previous?.key === key ? {...previous, scope} : {key,data:null,scope,failed:false}); };
    const args = [computerId, sessionId || undefined] as const;
    const pending = earlyScope ? relay.configuration(...args, scopeReady) : relay.configuration(...args);
    pending.then(data => { if (live) setState({ key, data, scope:data, failed:false }); }, () => {
      if (live) setState(previous => ({key,data:null,scope:previous?.key === key ? previous.scope : null,failed:true}));
    });
    return () => { live = false; };
  }, [provided, relay, computerId, sessionId, enabled, key, earlyScope]);
  const setData:ConfigUpdate = update => setState(previous => previous?.key === key ? {...previous,data:update(previous.data)} : previous);
  return shared ?? [state?.key === key ? state.data : null, setData, state?.key === key && state.failed, state?.key === key ? state.scope : null];
}

const TEAM_PROVIDER_PREFIX = 'teamwork-platform-';
const teamProvider = (teamId: string) => `${TEAM_PROVIDER_PREFIX}${teamId}`;

function visibleProvider(provider: string, teamId: string) {
  return !provider.startsWith(TEAM_PROVIDER_PREFIX) || provider === teamProvider(teamId);
}

function teamConfiguration(config: SessionConfiguration, teamId: string): SessionConfiguration {
  const own = config.teamDirectories[teamId];
  return { ...config, teamDirectories: own ? { [teamId]: own } : {},
    directories: config.directories.filter(d => !otherWorkspaceTeams(d.path, config, teamId).length),
    models: config.models.filter(m => visibleProvider(m.provider, teamId)),
  };
}

/**
 * Above a new session's composer: the folder it starts in (this team's default workspace on the
 * computer unless another is picked) and its preset, both fixed once it starts.
 */
function shortWorkspacePath(path: string) {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  const separator = path.includes('\\') ? '\\' : '/';
  return parts.length > 2 ? ['…', ...parts.slice(-2)].join(separator) : path;
}

function StartSettings({ config, disabled, value, onChange, onPreset, workspace, registry, sessions }: { onPreset: (id: string) => void; config: SessionConfiguration; disabled: boolean; value: SessionOptions; onChange: (value: SessionOptions) => void; workspace?: { path: string; title: string }; registry: WorkspaceProjection | null; sessions?: readonly SessionSummary[] | null }) {
  const { team } = useTeam();
  const t = useTranslations('team.dsh.settings');
  const word = useRelayError();
  const cwd = value.cwd ?? workspace?.path ?? defaultDirectory(config.directories, config.teamDirectories, team.id) ?? '';
  const primary = config.teamDirectories[team.id] ?? config.dedicatedDirectories?.[team.id];
  const options = [...new Map(config.directories.map(item => [item.path, item])).values()]
    .sort((a, b) => Number(b.path === primary) - Number(a.path === primary))
    .map(item => {
      const path = item.path;
      const linked = workspace?.path === path ? workspace : undefined;
      const title = config.dedicatedDirectories?.[team.id] === path ? registry?.items.find(w => w.path === path)?.title : undefined;
      const folder = teamFolderLabel(config, team, path, title, name => t('historyWorkspace', { name }));
      return {
        value: path,
        label: folder?.name ?? (linked ? workspaceDisplayTitle(linked.title, t('defaultWorkspace')) : directoryDisplayTitle(item, sessions, t('defaultWorkspace'))),
        title: path,
        detail: linked || folder ? undefined : shortWorkspacePath(path),
        icon: folder?.primary ? <TeamIcon team={team} className="size-4" /> : <Folder className="size-4 text-muted-foreground" aria-hidden />,
      };
    });
  const fallback = config.presets.find((item) => item.isDefault && !item.blocked);
  const fallbackName = fallback ? presetDisplayName(fallback, (id) => t(`agentPresets.${id}`)) : undefined;
  // DSH's default first, then every preset it offers; one its computer cannot run yet is shown, with why, and cannot
  // be chosen.
  const presets = [
    ...(fallback ? [{ value: '', label: [t('desktopDefault'), fallbackName].filter(Boolean).join(' · ') }] : []),
    ...config.presets.filter((item) => item !== fallback).map((item) => {
      const name = presetDisplayName(item, (id) => t(`agentPresets.${id}`));
      return {
        value: item.id,
        label: [name, item.blocked && word(new RelayError(item.blocked as RelayErrorCode), 'read')].filter(Boolean).join(' · '),
        disabled: !!item.blocked,
      };
    }),
  ];
  return (
    // The preset wraps under the folder when both do not fit, and a name longer than the row is cut short.
    <div className="flex flex-wrap items-center gap-0.5">
      {config.directories.length > 0 && (
        <Select label={t('workspace')} menuClassName="max-w-[min(22rem,calc(100vw-1rem))]" value={cwd} disabled={disabled} className={cn(chip, 'max-w-full font-medium', cwd === primary && '[&_.lucide-chevron-down]:hidden')}
          options={options}
          change={(path) => onChange({ ...value, cwd: path === workspace?.path ? undefined : path })} />
      )}
      <Select label={t('preset')} value={value.agentPreset ?? ''} options={presets} disabled={disabled} className={cn(chip, 'max-w-full font-medium')}
        change={onPreset} />
    </div>
  );
}

/** DSH's own permission presets, worded as its picker words them; any other keeps the name DSH gives it. */
const PRESET_WORDS: Record<string, string> = { 'read-only': 'readOnly', 'workspace-write': 'workspaceWrite', 'danger-full-access': 'fullAccess' };

/**
 * The session's permission preset, at the composer's foot beside the paperclip, as in DSH's own input bar. A new
 * session's is chosen before its first message (`value`); an existing session switches while idle. A risky preset
 * (one that leaves the workspace's sandbox or skips approval) is confirmed once.
 */
function PermissionSettings({ computerId, sessionId, config, setConfig, disabled, value, onChange, open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  computerId: string;
  sessionId: string;
  config: SessionConfiguration;
  setConfig: (update: (read: SessionConfiguration | null) => SessionConfiguration | null) => void;
  disabled: boolean;
  value: string | undefined;
  onChange: (preset: string) => void;
}) {
  const t = useTranslations('team.dsh.permission');
  const word = useRelayError();
  const relay = useSessionClient();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const permissions = config.permissions;
  if (!permissions || (sessionId && permissions.current === null)) return null;
  const current = sessionId ? permissions.current! : (value ?? permissions.defaultPreset);
  const nameOf = (option: { id: string; name: string }) => (PRESET_WORDS[option.id] ? t(`preset.${PRESET_WORDS[option.id]}`) : option.name);
  const icon = (risky: boolean) => { const Icon = risky ? ShieldAlert : ShieldCheck; return <Icon className="size-4 text-muted-foreground" aria-hidden />; };
  const options: { value: string; label: string; disabled?: boolean; icon: ReactNode }[] = permissions.options.map((option) => ({
    value: option.id,
    label: nameOf(option),
    icon: icon(option.risky),
  }));
  // Settings that match no preset (set by hand on the desktop) show as such, and are left by picking one.
  if (!options.some((option) => option.value === current)) options.unshift({ value: current, label: t('custom'), disabled: true, icon: icon(true) });

  async function choose(id: string) {
    const option = permissions!.options.find((item) => item.id === id);
    if (!option || id === current) return;
    if (option.risky && !(await confirmAction(t('confirm', { name: nameOf(option) }), { destructive: true }))) return;
    if (!sessionId) return onChange(id);
    setSaving(true);
    setFailed(null);
    try {
      const now = await relay.selectPermission(computerId, sessionId, id);
      setConfig((read) => (read?.permissions ? { ...read, permissions: { ...read.permissions, current: now } } : read));
    } catch (error) {
      setFailed(word(error, 'write'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Select open={open} onOpenChange={onOpenChange} label={t('label')} value={current} options={options} disabled={disabled || saving} className={cn(chip, 'max-w-48')} change={(id) => void choose(id)} />
      {failed && <span role="alert" className="text-xs text-destructive">{failed}</span>}
    </>
  );
}

/**
 * The model and its reasoning effort, at the composer's foot beside Send, as in DSH's own input bar. A new session's
 * are chosen before its first message (`value`, given back through `onChange`); an existing session changes its model
 * while it is idle, for that session alone (`teamwork/selectModel`).
 */
function ModelSettings({ computerId, sessionId, config, setConfig, disabled, value, defaultHidden, currentModelName, onChange, open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentModelName?: string;
  defaultHidden: boolean;
  computerId: string;
  sessionId: string;
  config: SessionConfiguration;
  setConfig: (update: (read: SessionConfiguration | null) => SessionConfiguration | null) => void;
  disabled: boolean;
  value: SessionOptions;
  onChange: (value: SessionOptions) => void;
}) {
  const t = useTranslations('team.dsh.settings');
  const word = useRelayError();
  const relay = useSessionClient();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const tc = useTranslations('common');
  const [edit, setEdit] = useState<ModelSelection | null>();

  if (sessionId && !config.current) return null;
  if (!config.models.length && !config.current?.model) return <span role="status" className="text-xs text-muted-foreground">{t('noModels')}{config.modelFailures.length > 0 && ` ${t('modelFailures', { names: config.modelFailures.join(', ') })}`}</span>;
  const chosen = sessionId ? config.current?.model : value.model;
  const model = config.models.find((item) => item.provider === chosen?.provider && item.id === chosen?.model);
  const draft = edit === undefined ? chosen : edit;
  const efforts = config.models.find((item) => item.provider === draft?.provider && item.id === draft?.model)?.reasoning?.efforts ?? [];
  const changed = modelKey(draft) !== modelKey(chosen) || draft?.reasoningEffort !== chosen?.reasoningEffort;
  const groups = new Map<string, SessionConfiguration['models']>();
  for (const item of config.models) {
    const group = groups.get(item.provider);
    if (group) group.push(item);
    else groups.set(item.provider, [item]);
  }
  const option = 'relative flex items-center gap-2 rounded-md py-1.5 pr-8 pl-2.5 text-sm outline-none data-[disabled]:text-muted-foreground data-[highlighted]:bg-accent';
  const heading = 'px-2.5 py-1 text-xs font-medium text-muted-foreground';
  // DSH names efforts in English; the ones every adapter shares are worded in the console's language.
  const effortName = (effort: { id: string; name: string }) => (t.has(`efforts.${effort.id}`) ? t(`efforts.${effort.id}`) : effort.name);
  const chosenEffort = model?.reasoning?.efforts.find((effort) => effort.id === chosen?.reasoningEffort);
  const indicator = <DropdownMenu.ItemIndicator className="absolute top-1/2 right-2 -translate-y-1/2"><Check className="size-4" aria-hidden /></DropdownMenu.ItemIndicator>;

  async function choose(next: ModelSelection | undefined) {
    if (!sessionId) return onChange({ ...value, model: next });
    if (!next) return;
    setSaving(true);
    setFailed(null);
    try {
      const selected = await relay.selectModel(computerId, sessionId, next);
      setConfig((read) => (read?.current ? { ...read, current: { ...read.current, model: selected } } : read));
    } catch (error) {
      setFailed(word(error, 'write'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {failed && <span role="alert" className="text-xs text-destructive">{failed}</span>}
      <DropdownMenu.Root open={open} onOpenChange={(next) => {
        if (!next) setEdit(undefined);
        onOpenChange(next);
      }}>
        <DropdownMenu.Trigger asChild>
          <Button type="button" variant="outline" aria-label={t('model')} disabled={disabled || saving} className={cn(chip, 'min-w-0 font-normal')}>
            {chosen && <ProviderMark hints={[chosen.model, model?.name, model?.providerName, chosen.provider]} name={model?.name ?? chosen.model} />}
            <span className="truncate">{model?.name ?? currentModelName ?? chosen?.model ?? t(sessionId || defaultHidden ? 'model' : 'followPreset')}</span>
            {chosenEffort && <span className="shrink-0 text-muted-foreground">· {effortName(chosenEffort)}</span>}
            <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={5} className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-64 max-w-(--radix-dropdown-menu-content-available-width) overflow-y-auto rounded-lg border bg-card p-1 text-card-foreground shadow-lg">
            <DropdownMenu.RadioGroup aria-label={t('model')} value={modelKey(draft)}>
              {!sessionId && !defaultHidden && (
                <DropdownMenu.RadioItem value="" className={option} disabled={disabled || saving} onSelect={(event) => { event.preventDefault(); setEdit(null); }}>
                  {t('followPreset')}
                  {indicator}
                </DropdownMenu.RadioItem>
              )}
              {!!config.modelFailures.length && <p className="px-2.5 py-1 text-xs text-destructive">{t('modelFailures', { names: config.modelFailures.join(', ') })}</p>}
              {[...groups].map(([provider, items]) => (
                <DropdownMenu.Group key={provider} aria-label={items[0].providerName} className="mt-1 border-t pt-1 first:mt-0 first:border-t-0 first:pt-0">
                  <DropdownMenu.Label className={heading}>{items[0].providerName}</DropdownMenu.Label>
                  {items.map((item) => {
                    const selection = { provider, model: item.id };
                    return (
                      <DropdownMenu.RadioItem key={item.id} value={modelKey(selection)} textValue={item.name} className={option} disabled={disabled || saving}
                        onSelect={(event) => {
                          event.preventDefault();
                          const effort = draft?.reasoningEffort;
                          setEdit(effort && item.reasoning?.efforts.some(({ id }) => id === effort)
                            ? { ...selection, reasoningEffort: effort } : selection);
                        }}>
                        <ProviderMark hints={[item.id, item.name, item.providerName, provider]} name={item.name} />
                        <span className="min-w-0 break-words">
                          {item.name}
                          {modelDetail(item) && <span className="block text-xs text-muted-foreground">{modelDetail(item)}</span>}
                        </span>
                        {indicator}
                      </DropdownMenu.RadioItem>
                    );
                  })}
                </DropdownMenu.Group>
              ))}
            </DropdownMenu.RadioGroup>
            {!config.models.length && <p className={heading}>{word(new RelayError('model_unavailable'), 'read')}</p>}
            <div className="sticky bottom-0 border-t bg-card pt-1">
              {draft && efforts.length > 0 && (
                <DropdownMenu.RadioGroup aria-label={t('effort')} value={draft.reasoningEffort ?? ''} onValueChange={(effort) => setEdit({
                  provider: draft.provider, model: draft.model, ...(effort ? { reasoningEffort: effort } : {}),
                })}>
                  <DropdownMenu.Label className={heading}>{t('effort')}</DropdownMenu.Label>
                  <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
                    {[{ id: '', name: t('effortDefaultShort') }, ...efforts].map((effort) => (
                      <DropdownMenu.RadioItem key={effort.id} value={effort.id} disabled={disabled || saving}
                        onSelect={(event) => event.preventDefault()} title={effort.id ? undefined : t('effortDefault')}
                        className="grow rounded-md px-2 py-1 text-center text-xs outline-none data-[highlighted]:ring-1 data-[state=checked]:bg-background data-[state=checked]:font-semibold">
                        {effort.id ? effortName(effort) : effort.name}
                      </DropdownMenu.RadioItem>
                    ))}
                  </div>
                </DropdownMenu.RadioGroup>
              )}
              <DropdownMenu.Item disabled={disabled || saving} onSelect={() => { if (changed) void choose(draft ?? undefined); }}
                className="mt-1 rounded-md bg-primary py-1.5 text-center text-sm text-primary-foreground outline-none data-[highlighted]:bg-primary/90">
                {tc('confirm')}
              </DropdownMenu.Item>
            </div>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  );
}

async function compressAttachment(file: File, limit: number): Promise<File> {
  if (limit <= 0) throw new RelayError('image_too_large');
  if (file.size <= limit) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new RelayError('upload_failed');
    for (const edge of [1600, 1200, 900, 640, 480, 320]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8));
      if (blob && blob.size <= limit) {
        const extension = blob.type === 'image/webp' ? '.webp' : '.png';
        return new File([blob], file.name.replace(/\.[^.]+$/, '') + extension, { type: blob.type });
      }
    }
    throw new RelayError('image_too_large');
  } finally {
    bitmap.close();
  }
}

type Files = ReturnType<typeof useFiles>;

/**
 * What the composer needs of a message's files: a session's `useFiles`, or another page's own (an edition's
 * assistant). `limits` null offers no paperclip, and its `add` takes nothing.
 */
export type ComposerFiles = Pick<Files, 'files' | 'limits' | 'progress' | 'failed' | 'add' | 'remove' | 'preview'>;

/**
 * A message's files in this browser (docs/tech/relay.md, "File attachments"): chosen with the browser's picker and
 * kept as the page's own `File`s, checked against the computer's limits, and sent at Send: their bytes in
 * acknowledged chunks, then one prompt with their receipts (`attachments` of the relay client, which the phone app
 * uses too). A computer whose plugin cannot take files offers none.
 */
function useFiles(computerId: string, config: SessionConfiguration | null, configUnavailable: boolean) {
  const t = useTranslations('team.dsh.files');
  const word = useRelayError();
  const relay = useSessionClient();
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [fallback, setFallback] = useState<UploadLimits | null>(null);
  const limits = configUnavailable ? fallback : config?.uploads ?? null;
  const [progress, setProgress] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const pickedLimits = useRef<UploadLimits | null>(null);
  const blobs = useRef(new Map<string, File>());
  const draft = useRef(newFileDraft());

  useEffect(() => {
    let live = true;
    if (!configUnavailable) return;
    relay.uploadCapabilities(computerId).then((read) => { if (live) setFallback(read); }, () => { if (live) setFallback(null); });
    return () => { live = false; };
  }, [relay, computerId, configUnavailable]);

  function choose(next: PickedFile[]) {
    draft.current.files = next;
    setFiles(next);
  }
  async function add(list: FileList | null) {
    if (!list?.length || !limits) return;
    const selected = Array.from(list);
    setFailed(null);
    setProgress(t('preparing'));
    try {
      if (files.length + selected.length > limits.maxFiles) throw new RelayError('file_too_large');
      const remaining = (limits.maxMessageImageBytes ?? 0) - files.filter((file) => imageMediaType(file.name)).reduce((sum, file) => sum + file.bytes, 0);
      const count = selected.filter((file) => imageMediaType(file.name)).length;
      if (count && !limits.maxImageBytes) throw new RelayError('upload_unsupported');
      const perImage = Math.min(limits.maxImageBytes ?? 0, Math.floor(remaining / Math.max(1, count)));
      const prepared: File[] = [];
      for (const file of selected) {
        prepared.push(imageMediaType(file.name) ? await compressAttachment(file, perImage) : file);
      }
      const picked = prepared.map((file) => {
        const id = crypto.randomUUID();
        return { id, name: file.name, bytes: file.size, uri: id };
      });
      validateFiles([...files, ...picked], limits);
      pickedLimits.current = limits;
      picked.forEach((file, index) => blobs.current.set(file.id, prepared[index]));
      choose([...files, ...picked]);
    } catch (error) {
      setFailed(word(error, 'read'));
    } finally {
      setProgress(null);
    }
  }
  async function read(file: PickedFile, offset: number, length: number) {
    const blob = blobs.current.get(file.uri);
    if (!blob) throw new RelayError('upload_expired');
    return new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer());
  }

  function remove(id: string) {
    blobs.current.delete(id);
    draft.current.uploaded.delete(id);
    choose(files.filter((file) => file.id !== id));
  }

  const retarget = useCallback(() => {
    draft.current.creating = undefined;
    draft.current.target = undefined;
    draft.current.uploaded.clear();
  }, []);

  return {
    files, limits, progress, failed, add, remove, retarget,
    preview: (file: PickedFile) => imageMediaType(file.name) ? blobs.current.get(file.id) : undefined,
    /** A new session's own: made once, with the files' folder and preset, and kept for a retry. */
    target: (options: SessionOptions) => {
      draft.current.options = options;
      return ensureFileTarget(relay, computerId, draft.current);
    },
    async send(sessionId: string, text: string, mode: PromptMode = 'queue') {
      setFailed(null);
      const signal = new AbortController().signal;
      try {
        await uploadFiles({
          relay, computerId, sessionId, draft: draft.current, limits:config || configUnavailable ? limits : pickedLimits.current, signal,
          read,
          progress: (name, sent, total) => setProgress(t('progress', { name, percent: total ? Math.floor((sent / total) * 100) : 100 })),
        });
        await deliverFiles({ relay, computerId, sessionId, text, draft: draft.current, signal, mode, requestId: () => crypto.randomUUID() });
        blobs.current.clear();
        draft.current = newFileDraft();
        setFiles([]);
      } finally {
        setProgress(null);
      }
    },
  };
}

function AttachButton({ files, disabled }: { files: ComposerFiles; disabled: boolean }) {
  const t = useTranslations('team.dsh.files');
  const input = useRef<HTMLInputElement>(null);
  if (!files.limits) return null;
  return (
    <>
      <input ref={input} type="file" multiple hidden accept={files.limits.extensions.map((extension) => `.${extension}`).join(',')}
        onChange={(event) => { void files.add(event.target.files); event.target.value = ''; }} />
      <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={t('add')} title={t('add')} disabled={disabled || files.progress !== null} onClick={() => input.current?.click()}>
        <Paperclip className="size-4" aria-hidden />
      </Button>
    </>
  );
}

function AttachmentThumbnail({ file }: { file?: File }) {
  const attach = useCallback((element: HTMLImageElement | null) => {
    if (!element || !file) return;
    const address = URL.createObjectURL(file);
    element.src = address;
    return () => URL.revokeObjectURL(address);
  }, [file]);
  if (file) return <img ref={attach} alt="" className="size-8 rounded object-cover" />;
  return <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
}

function FileCards({ files, disabled }: { files: ComposerFiles; disabled: boolean }) {
  const t = useTranslations('team.dsh.files');
  if (!files.files.length && !files.failed && !files.progress) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {files.files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.files.map((file) => (
            <li key={file.id} className="flex max-w-60 items-center gap-2 rounded-md border bg-background px-2 py-1 text-xs">
              <AttachmentThumbnail file={files.preview(file)} />
              <span className="truncate" title={file.name}>{file.name}</span>
              <span className="shrink-0 text-muted-foreground">{fileSize(file.bytes)}</span>
              <button type="button" className="shrink-0 rounded-sm text-muted-foreground hover:text-foreground disabled:opacity-50" aria-label={t('remove', { name: file.name })}
                disabled={disabled || files.progress !== null} onClick={() => files.remove(file.id)}>
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.progress && <p role="status" className="text-xs text-muted-foreground">{files.progress}</p>}
      {files.failed && <p role="alert" className="text-xs text-destructive">{files.failed}</p>}
    </div>
  );
}

export function prefillNewSession(computerId: string, text: string, mode: 'append' | 'replace' = 'append') {
  const key = `dsh-teamwork:composer:${computerId}.new:`;
  const draft = sessionStorage.getItem(key) ?? localStorage.getItem(key);
  sessionStorage.setItem(key, mode === 'append' && draft && draft !== text ? `${draft}\n\n${text}` : text);
  localStorage.removeItem(key);
}

/** Native-shaped queue dock: compact next-turn rows, inline editing, and a count header only for multiple rows. */
export function QueuedMessages({ queue, running, disabled, update }: {
  queue: QueuedPrompt[];
  running: boolean;
  disabled: boolean;
  update: (itemId: string, action: Parameters<RelayClient['updateQueue']>[3]) => Promise<boolean>;
}) {
  const t = useTranslations('team.dsh.queue');
  const [editing, setEditing] = useState<QueuedPrompt | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const inFlight = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const dock = queueDockState(queue, collapsed, !!editing || saving);
  const pending = editing && dock.items.some(item => item.id === editing.id);
  useEffect(() => { if (!dock.count) setCollapsed(true); }, [dock.count]);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
  }, [editing?.id, text]);
  async function change(itemId: string, action: Parameters<RelayClient['updateQueue']>[3]) {
    if (inFlight.current || disabled) return false;
    inFlight.current = true;
    setSaving(true);
    setFailure(false);
    try {
      const ok = await update(itemId, action);
      setFailure(!ok);
      return ok;
    } finally { inFlight.current = false; setSaving(false); }
  }
  async function save() {
    if (editing && pending && text.trim() && await change(editing.id, { kind: 'edit', content: [{ type: 'text', text }] })) setEditing(null);
  }
  const actionClass = 'grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45 disabled:hover:bg-transparent';
  const editRow = <>
    <Textarea ref={area} autoFocus aria-label={t('edit')} value={text} readOnly={saving} rows={1}
      className="max-h-30 min-h-7 min-w-0 flex-1 resize-none rounded-sm border-0 bg-transparent px-0 py-1 text-[13px] leading-5 shadow-none focus-visible:ring-0"
      onChange={event => setText(event.target.value)} onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape' && !saving) { event.preventDefault(); setEditing(null); }
        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void save(); }
      }} />
    <div className="flex shrink-0 items-center gap-2">
      <button type="button" className={actionClass} aria-label={t('save')} title={t('save')} disabled={disabled || saving || !pending || !text.trim()} onClick={() => void save()}><Check className="size-3.5" aria-hidden /></button>
      <button type="button" className={actionClass} aria-label={t('cancel')} title={t('cancel')} disabled={saving} onClick={() => setEditing(null)}><X className="size-3.5" aria-hidden /></button>
    </div>
  </>;
  if (!dock.count && !editing) return null;
  return <section aria-label={t('title')} data-queue-dock="" className="w-full shrink-0 overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm">
    {dock.showHeader && <button type="button" aria-controls={listId} aria-expanded={dock.expanded} disabled={!!editing || saving}
      className="flex min-h-9 w-full items-center gap-2.5 rounded-md px-3 text-left text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      onClick={() => setCollapsed(value => !value)}>
      <MessageCircleMore className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">{t('count', { count: dock.count })}</span>
      {dock.expanded ? <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden /> : <ChevronUp className="size-3.5 text-muted-foreground" aria-hidden />}
    </button>}
    <ul id={listId} hidden={!dock.visible} className="max-h-45 overflow-y-auto">
      {dock.items.map(item => <li key={item.id} className="flex min-h-9 items-center gap-2.5 rounded-md py-1 pr-[5px] pl-3 [&+li]:border-t-[0.5px]">
        {dock.count === 1 && <MessageCircleMore className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
        {editing?.id === item.id ? editRow : <>
          <span className="min-w-0 flex-1 truncate text-[13px] leading-5" title={item.text}>{item.text.replace(/\s+/g, ' ').trim()}</span>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className={actionClass} aria-label={t('edit')} title={t(item.editable ? 'edit' : 'editUnsupported')} disabled={disabled || saving || !item.editable} onClick={() => { setEditing(item); setText(item.text); setFailure(false); }}><SquarePen className="size-3.5" aria-hidden /></button>
            <button type="button" className={actionClass} aria-label={t('withdraw')} title={t('withdraw')} disabled={disabled || saving} onClick={() => void change(item.id, { kind: 'remove' })}><Trash2 className="size-3.5" aria-hidden /></button>
            <button type="button" className={actionClass} aria-label={t('steer')} title={t(running ? 'steer' : 'steerUnavailable')} disabled={disabled || saving || !running} onClick={() => void change(item.id, { kind: 'steer' })}><ArrowUp className="size-3.5" aria-hidden /></button>
          </div>
        </>}
      </li>)}
    </ul>
    {editing && !pending && <div className="px-3 pb-2"><p role="status" className="pb-1 text-xs text-muted-foreground">{t('consumed')}</p><div className="flex items-center gap-2.5">{editRow}</div></div>}
    {failure && <p role="alert" className="px-3 pb-2 text-xs text-destructive">{t('operationFailed')}</p>}
  </section>;
}

export function Composer({ history, earlier, loadHistory, references, referenceSource, busy, rows, draftKey, question, toggleCitation, initialPrompt, placeholder, send, files, stop, tools, children, slash, commands, cardClassName, delivery: offerDelivery = true }: {
  history?: PromptRows;
  earlier?: number | null;
  loadHistory?: () => Promise<unknown>;
  references?: ReferenceScope;
  referenceSource?: ReferenceSource;
  slash?: SlashOptions;
  /** A page's own commands in place of a session's (`slash`). */
  commands?: ComposerCommands;
  /** Classes over the card's own, for a page whose composer is not a session's. */
  cardClassName?: string;
  busy: boolean;
  rows: number;
  /** The Session whose plain-text draft survives navigation and reload. */
  draftKey?: string;
  question?: Question;
  toggleCitation?: () => void;
  initialPrompt?: string;
  placeholder: string;
  send: (text: string, mode: PromptMode) => Promise<boolean>;
  files: ComposerFiles;
  stop?: { run: () => void; disabled: boolean };
  /** Whether a message written while `stop` is offered chooses between queueing and steering; without it, it queues. */
  delivery?: boolean;
  /** Beside the paperclip on the left: the permission preset. */
  tools?: ReactNode;
  children?: ReactNode;
}) {
  const t = useTranslations('team.dsh');
  const q = useTranslations('questions');
  const draftName = draftKey ? `dsh-teamwork:composer:${draftKey}` : null;
  const draftTeam = references?.teamId;
  const [text, setText] = useState(() => {
    if (!draftName) return '';
    const saved = sessionStorage.getItem(draftName) ?? localStorage.getItem(draftName) ?? '';
    const owner = sessionStorage.getItem(`${draftName}:team`);
    const draft = owner && owner !== draftTeam ? withoutTeamReferences(saved) : saved;
    if (question) return draft || initialPrompt || '';
    return initialPrompt && !draft.endsWith(initialPrompt) ? [draft, initialPrompt].filter(Boolean).join('\n\n') : draft;
  });
  const previousDraft = useRef(draftName);
  const recall = useRef<PromptCursor | null>(null);
  const looking = useRef<number | null>(null);
  const resumeRecall = useRef<(page: number) => void>(() => {});
  useEffect(() => { recall.current = null; looking.current = null; }, [draftName]);
  useEffect(() => {
    looking.current = null;
    const current = recall.current;
    if (current && current.prompts[current.index] !== text) recall.current = null;
  }, [text]);
  const [delivery, setDelivery] = useState<PromptMode>('queue');
  const area = useRef<HTMLTextAreaElement>(null);
  const lastEscape = useRef(0);
  useEffect(() => {
    // A locally created session adopts its new-session draft; an ordinary session switch remounts SessionView.
    if (previousDraft.current && previousDraft.current !== draftName) {
      sessionStorage.removeItem(previousDraft.current);
      sessionStorage.removeItem(`${previousDraft.current}:team`);
    }
    previousDraft.current = draftName;
    if (!draftName || recall.current) return;
    // Keep an unsent edit in this tab across reloads without clearing a sibling tab's draft.
    if (text) sessionStorage.setItem(draftName, text); else sessionStorage.removeItem(draftName);
    if (draftTeam && text !== withoutTeamReferences(text)) sessionStorage.setItem(`${draftName}:team`, draftTeam);
    else sessionStorage.removeItem(`${draftName}:team`);
    localStorage.removeItem(draftName);
  }, [draftName, draftTeam, text]);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = 'auto';
    const height = Math.min(element.scrollHeight, 336);
    element.style.height = `${height}px`;
    element.style.overflowY = element.scrollHeight > 336 ? 'auto' : 'hidden';
  }, [text, rows]);
  useEffect(() => {
    if (typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches) area.current?.focus();
  }, [draftName]);
  const sessionPalette = useSlash(commands || question ? undefined : slash, text, setText, area, busy || files.progress !== null, files.files.length > 0);
  const ownPalette = useCommands(question ? undefined : commands, text, setText, area, busy || files.progress !== null);
  const palette = commands ? ownPalette : sessionPalette;
  function browse(key: 'ArrowUp' | 'ArrowDown', field: HTMLTextAreaElement) {
    if (!history) return false;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const next = recallPrompt(history, recall.current, text, key, { start, end });
    if (next === undefined) return false;
    if (next === null) {
      if (earlier == null || !loadHistory) return false;
      if (looking.current !== earlier) {
        looking.current = earlier;
        void loadHistory().then(() => requestAnimationFrame(() => resumeRecall.current(earlier)));
      }
      return true;
    }
    looking.current = null;
    recall.current = next.cursor;
    palette.edit(next.text);
    palette.dismiss();
    requestAnimationFrame(() => field.setSelectionRange(field.value.length, field.value.length));
    return true;
  }
  useLayoutEffect(() => {
    resumeRecall.current = page => {
      if (looking.current !== page) return;
      looking.current = null;
      if (page !== earlier && area.current) browse('ArrowUp', area.current);
    };
  });
  const body = palette.inline ? text.replace(/^\/teamwork\s?/, '') : text;
  const refs = useReferences(palette.special && !palette.inline ? undefined : references, body, (value) => {
    const prefix = text === '/teamwork' && /^[-\s/\\]/.test(value) ? '/teamwork' : '/teamwork ';
    palette.edit(palette.inline ? prefix + value : value);
  }, area, busy || palette.pending, question?.source ? undefined : referenceSource);
  const privateQuestion = !!(question?.source && commands);
  const tooLong = privateQuestion && [...text.trim()].length > 500;
  const hasContent = text.trim() !== '' || (!question && files.files.length > 0);
  const stopAction = !hasContent ? stop : undefined;
  const choosesDelivery = !!stop && offerDelivery && !palette.special;
  const actionLabel = stopAction ? t('stop') : choosesDelivery ? t(delivery === 'queue' ? 'queueMessage' : 'steerMessage') : t('send');
  const can = !tooLong && !refs.over && !refs.pending && !busy && files.progress === null && hasContent && !palette.pending;
  const submit = async () => {
    if (!can) return;
    if (palette.special) return palette.submit();
    if (await send(text.trim(), choosesDelivery ? delivery : 'queue')) palette.edit('');
  };
  return (
    <form
      // Native ConversationRoot allows the card 32px beyond its text column: one 16px step per side on desktop. A
      // narrower column, as with the session's sidebar open, keeps the card at the text's width, with the tasks and goal.
      className="relative @min-[1024px]:-mx-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      onDragOver={(event) => {
        if (!privateQuestion && !busy && event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!privateQuestion && !busy && event.dataTransfer.files.length) {
          event.preventDefault();
          void files.add(event.dataTransfer.files);
        }
      }}
    >
      <div className={cn('flex flex-col gap-1.5 rounded-2xl border bg-card px-2 pt-2 pb-1.5 shadow-sm focus-within:ring-2 focus-within:ring-ring', cardClassName)}>
        {tooLong && <p role="alert" className="text-sm text-destructive">{q('limit')}</p>}
        {toggleCitation && <QuestionCitation question={question} toggle={toggleCitation} disabled={busy || files.progress !== null}
          fill={text.trim() ? undefined : value => { palette.edit(value); area.current?.focus(); }} />}
        <FileCards files={files} disabled={busy || files.progress !== null} />
        {palette.panel}
        {refs.panel}
        {palette.inline && <div className="flex min-w-0 items-center gap-2 pl-1">
          <span className="text-sm font-medium">/teamwork</span>
          {palette.teamControl}
        </div>}
        <div className="relative min-w-0">
          {refs.overlay}
          <Textarea
            ref={area}
            value={refs.value}
            rows={rows}
            readOnly={busy || palette.pending || refs.pending}
            {...palette.aria}
            {...refs.field}
            aria-description={palette.hint}
            aria-label={question ? q(question.kind) : placeholder}
            placeholder={palette.hint ?? (question ? q(question.kind) : placeholder)}
            className={cn('min-h-0 resize-none border-0 p-1 text-base shadow-none focus-visible:ring-0 md:text-sm', refs.overlay && 'text-transparent caret-foreground')}
            onChange={event => refs.change(event.target.value, event.target.selectionStart)}
            onPaste={(event) => {
              if (!privateQuestion && !busy && event.clipboardData.files.length) {
                event.preventDefault();
                void files.add(event.clipboardData.files);
              }
            }}
            onKeyDown={(event) => {
              if (palette.inline && !body && event.key === 'Backspace' && !event.nativeEvent.isComposing && !palette.pending) {
                event.preventDefault();
                palette.edit('');
                return;
              }
              if (refs.keyDown(event) || palette.keyDown(event)) return;
              if (history && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.currentTarget.readOnly
                && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                if (browse(event.key, event.currentTarget)) event.preventDefault();
                return;
              }
              if (event.key === 'Escape' && stop && !event.nativeEvent.isComposing) {
                const now = Date.now();
                if (now - lastEscape.current < 500) {
                  event.preventDefault();
                  lastEscape.current = 0;
                  stop.run();
                } else lastEscape.current = now;
                return;
              }
              lastEscape.current = 0;
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void submit();
              }
            }}
          />
        </div>
        <div className="flex items-center gap-0.5">
          {!privateQuestion && <AttachButton files={files} disabled={busy} />}
          {refs.button}
          {tools}
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-0.5">
            {children}
            {choosesDelivery && hasContent && (
              <Select label={t('deliveryMode')} value={delivery} change={(mode) => setDelivery(mode as PromptMode)}
                options={[{ value: 'queue', label: t('queueMessage') }, { value: 'steer', label: t('steerMessage') }]}
                className="h-7 w-auto max-w-32 gap-1 border-transparent bg-transparent px-1.5 text-xs shadow-none hover:bg-accent" />
            )}
            <Button type={stopAction ? 'button' : 'submit'} size="icon" variant="default"
              className={stopAction ? 'size-9 rounded-full disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100' : 'size-7 rounded-full'}
              aria-label={actionLabel} title={stopAction ? t('stopEsc') : actionLabel}
              disabled={stopAction ? stopAction.disabled : !can} onClick={stopAction?.run}>
              {stopAction ? <span className="size-2.5 rounded-[2px] bg-current" aria-hidden /> : <ArrowUp aria-hidden />}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

/**
 * The DSH asks for this member's PIN: set a first one, typed twice, or give it. Only the DSH checks it. Drawn as the
 * phone app's PIN lock is: a lock on its tile and four rings, the fourth digit sending it. `enterHint` words the ask
 * for a PIN where a page's computer has its own (an edition's cloud computer, whose PIN is the server's).
 */
export function PinGate({ computerId, state, lockedHint, enterHint }: { computerId: string; state: PinState | undefined; lockedHint: string; enterHint?: string }) {
  const t = useTranslations('team.dsh.pin');
  const relay = useSessionClient();
  const [value, setValue] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'mismatch' | 'unavailable' | null>(null);
  const prompt = pinPrompt(state, first !== null);
  if (!prompt) return null;

  async function submit(pin: string) {
    if (pin.length !== 4 || busy) return;
    if (prompt === 'set') { setFirst(pin); setValue(''); return; }
    if (prompt === 'confirm' && pin !== first) { setFirst(null); setValue(''); setFailed('mismatch'); return; }
    setBusy(true);
    setFailed(null);
    try {
      if (prompt === 'confirm') await relay.setPin(computerId, pin);
      else await relay.unlock(computerId, pin);
    } catch {
      setFailed('unavailable');
    } finally {
      setBusy(false);
      setValue('');
      setFirst(null);
    }
  }

  const hint = state?.kind === 'wrong' ? t('wrong', { count: state.left }) : prompt === 'locked' ? lockedHint : prompt === 'enter' && enterHint ? enterHint : t(`${prompt}.hint`);
  return (
    <CodePrompt icon={Lock} title={t(`${prompt}.title`)} hint={<span role="status">{busy ? t(prompt === 'confirm' ? 'saving' : 'verifying') : hint}</span>}>
      {prompt !== 'locked' && (
        <>
          <CodeSlots
            // A new key for each step, so the field takes the focus again for the second PIN.
            key={prompt}
            label={t(`${prompt}.title`)}
            length={4}
            secret
            value={value}
            disabled={busy}
            onChange={(raw) => {
              const pin = raw.replace(/\D/g, '').slice(0, 4);
              setValue(pin);
              if (pin.length === 4) void submit(pin);
            }}
          />
          {failed && <p role="alert" className="text-sm text-destructive">{t(failed)}</p>}
        </>
      )}
    </CodePrompt>
  );
}


/** An artifact the agent published in this conversation: a card that opens it. */
function ArtifactCard({ artifact, onOpen }: { artifact: PublishedArtifact; onOpen?: () => void }) {
  const t = useTranslations('team.artifacts');
  const Icon = ARTIFACT_ICON;
  return (
    <button type="button" disabled={!onOpen} onClick={onOpen} className="flex max-w-md items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors hover:border-ring">
      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{artifact.title}</span>
        <span className="text-xs text-muted-foreground">{t('cardNote', { n: artifact.version })}</span>
      </span>
    </button>
  );
}
