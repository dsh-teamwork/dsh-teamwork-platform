import { Atom, ChevronDown, ChevronRight, ChevronUp, FilePenLine, FilePlus2, FileText, Globe, ListChecks, Loader, Search, SquareTerminal, Wrench, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';

import { stepLabel, toolKey, type ConversationItem, type FileDiff, type FileTarget, type Row, type ToolStatus, type TurnChanges } from '@dsh-teamwork/relay-client';
import { baseName, fileExtension, FileTypeIcon } from '@/components/file-type-icon';
import { cn } from '@/lib/utils';
import { SessionMarkdown } from './session-markdown';

type Delivered = Extract<Row, { kind: 'deliverable' }>;

/** A conversation laid out with each turn's tail: the files it changed and delivered, after its last row. */
export type TurnEntry = { kind: 'row'; row: Row } | { kind: 'tail'; turn: number; delivered: Delivered[]; changes?: number };

/** Each turn's latest `workspace/changes` sequence: DSH replaces a turn's summary with every later one. */
export function changesByTurn(items: readonly ConversationItem[]): Map<number, number> {
  const turns = new Map<number, number>();
  for (const item of items) {
    if (item.kind === 'changes' && item.seq > (turns.get(item.turn) ?? -1)) turns.set(item.turn, item.seq);
  }
  return turns;
}

function turnOf(row: Row): number | undefined {
  if (row.kind === 'steps') return row.entries[0]?.turn;
  if (row.kind === 'deliverable') return row.turn;
  if (row.kind === 'work') return Number(row.id.slice('work-'.length));
  return undefined;
}

/**
 * Gathers each turn's files at its end, as DSH's turn tail does (`ui-deliverables`): what it delivered, as one group
 * where `rowsOf` placed them, and what it changed (the sequence of DSH's summary) once the turn has `ended`; both go
 * after the turn's last row, before the next message.
 */
export function turnTails(rows: readonly Row[], ended: ReadonlySet<number>, changes: ReadonlyMap<number, number>): TurnEntry[] {
  const out: TurnEntry[] = [];
  let open: { turn: number; delivered: Delivered[] } | null = null;
  const flush = () => {
    if (!open) return;
    const seq = ended.has(open.turn) ? changes.get(open.turn) : undefined;
    if (open.delivered.length || seq !== undefined) out.push({ kind: 'tail', turn: open.turn, delivered: open.delivered, ...(seq !== undefined ? { changes: seq } : {}) });
    open = null;
  };
  for (const row of rows) {
    const turn = turnOf(row);
    if (row.kind === 'user' || (turn !== undefined && open && open.turn !== turn)) flush();
    if (turn !== undefined && !open) open = { turn, delivered: [] };
    if (row.kind === 'deliverable') {
      open!.delivered.push(row);
      continue;
    }
    out.push({ kind: 'row', row });
  }
  flush();
  return out;
}

/** Where a turn's changes come from, and where they open: the computer's record, and the sidebar's review of it. */
export interface ChangesSource {
  load(seq: number): Promise<TurnChanges>;
  diff(seq: number, index: number): Promise<FileDiff>;
  open(seq: number, turn: number, index: number): void;
}

/** DSH shows four cards and folds the rest under "All N files". */
const FOLDED = 4;

/**
 * A turn's files, drawn as DSH's: the files it changed in one card, then the files it delivered as 60px cards, two
 * to a row where there is room (one alone takes the row), each previewing its file in the sidebar.
 */
export function TurnFiles({ turn, delivered, changes, source, openFile }: {
  turn: number;
  delivered: readonly Delivered[];
  /** The sequence of DSH's summary of the turn's changes, when it made one. */
  changes?: number;
  source?: ChangesSource;
  openFile?: (file: FileTarget) => void;
}) {
  const t = useTranslations('team.dsh');
  const [all, setAll] = useState(false);
  const shown = all ? delivered : delivered.slice(0, FOLDED);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {changes !== undefined && source && <ChangedFiles turn={turn} seq={changes} source={source} />}
      {delivered.length > 0 && (
        <div className="@container flex min-w-0 flex-col gap-4">
          <div className={cn('grid min-w-0 gap-2.5', delivered.length > 1 && '@min-[621px]:grid-cols-2')}>
            {shown.map((row) => <FileCard key={row.id} path={row.file.path} description={describe(row)} openFile={openFile && (() => openFile(row.file))} />)}
          </div>
          {delivered.length > FOLDED && (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)}
              className="inline-flex items-center gap-1 self-center rounded-lg px-2.5 py-px text-xs text-muted-foreground hover:bg-accent">
              {all ? t('filesCollapse') : t('filesAll', { count: delivered.length })}
              {all ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The agent's words for a file, less a trailing aside in brackets, else its extension, as DSH words a card. */
function describe(row: Delivered): string | undefined {
  const text = row.description?.replace(/\s*[（(][^（()）]*[)）]\s*$/, '').trim();
  return text || fileExtension(row.file.path).toUpperCase() || undefined;
}

function FileCard({ path, description, openFile }: { path: string; description?: ReactNode; openFile?: () => void }) {
  const t = useTranslations('team.dsh');
  return (
    <button type="button" disabled={!openFile} onClick={openFile} title={path}
      className="group/card flex h-[60px] min-w-0 items-center gap-2.5 rounded-xl border-[0.5px] border-border bg-muted px-2.5 py-2 text-start transition-colors duration-[120ms] hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border-[0.5px] border-border bg-background/50">
        <FileTypeIcon path={path} size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13px] leading-5 font-medium">{baseName(path)}</span>
        <span className="truncate text-[10px] leading-4 text-muted-foreground">
          <span className={cn(openFile && 'group-hover/card:hidden')}>{description || t('file')}</span>
          {openFile && <span className="hidden group-hover/card:inline">{t('previewInSidebar')}</span>}
        </span>
      </span>
    </button>
  );
}

/** A file's added and deleted lines, as DSH counts them. */
export function LineCounts({ added, deleted }: { added: number; deleted: number }) {
  return (
    <span className="shrink-0 font-mono text-[11px] tabular-nums">
      <span className="text-success">+{added}</span> <span className="text-destructive">−{deleted}</span>
    </span>
  );
}

/** How long a pointer rests on a changed file before its comparison shows, as DSH waits. */
const HOVER_DELAY = 500;

/**
 * What a turn changed, from DSH's own record of it: one file as a card with its counts, or several as a card with
 * the totals and a row per file, four before a fold. Resting on a row shows its comparison; a click opens the turn's
 * review in the sidebar at that file.
 */
function ChangedFiles({ turn, seq, source }: { turn: number; seq: number; source: ChangesSource }) {
  const t = useTranslations('team.dsh');
  const [summary, setSummary] = useState<TurnChanges | null>(null);
  const [all, setAll] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    let live = true;
    // A computer that keeps no record, or a plugin too old to pass it on, leaves no card.
    source.load(seq).then((read) => { if (live) setSummary(read); }, () => {});
    return () => { live = false; };
  }, [source, seq]);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!summary || summary.files.length === 0) return null;
  const rest = (index: number | null) => {
    clearTimeout(timer.current);
    if (index === null) return setHovered(null);
    timer.current = setTimeout(() => setHovered(index), HOVER_DELAY);
  };
  if (summary.files.length === 1) {
    const file = summary.files[0]!;
    return (
      <FileCard path={file.display} openFile={() => source.open(seq, turn, 0)}
        description={<>{t('edited')} · <LineCounts added={file.added} deleted={file.deleted} /></>} />
    );
  }
  const shown = all ? summary.files : summary.files.slice(0, FOLDED);
  return (
    <div className="relative flex min-w-0 flex-col rounded-xl border-[0.5px] border-border bg-muted">
      <button type="button" onClick={() => source.open(seq, turn, 0)}
        className="group/card flex h-[60px] items-center gap-2.5 rounded-t-xl px-2.5 text-start hover:bg-secondary">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border-[0.5px] border-border bg-background/50">
          <FileTypeIcon kind="code" size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[13px] leading-5 font-medium">{t('filesChanged', { count: summary.total })}</span>
          <span className="text-[10px] leading-4 text-muted-foreground">
            <span className="group-hover/card:hidden"><LineCounts added={summary.added} deleted={summary.deleted} /></span>
            <span className="hidden group-hover/card:inline">{t('previewInSidebar')}</span>
          </span>
        </span>
      </button>
      <ul className="flex flex-col border-t-[0.5px] border-border py-1">
        {shown.map((file, index) => (
          <li key={file.path} className="relative" onMouseEnter={() => rest(index)} onMouseLeave={() => rest(null)}>
            <button type="button" onClick={() => source.open(seq, turn, index)} title={file.display}
              className="flex w-full min-w-0 items-center gap-2 px-3 py-1.5 text-start text-xs hover:bg-secondary">
              <FileTypeIcon path={file.display} size={14} />
              <span className="min-w-0 flex-1 truncate font-mono">{file.display}</span>
              {!file.binary && !file.oversized && <LineCounts added={file.added} deleted={file.deleted} />}
            </button>
            {hovered === index && <DiffPreview seq={seq} index={index} source={source} />}
          </li>
        ))}
      </ul>
      {summary.files.length > FOLDED && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)}
          className="flex items-center justify-center gap-1 rounded-b-xl border-t-[0.5px] border-border py-1.5 text-xs text-muted-foreground hover:bg-secondary">
          {all ? t('filesCollapse') : t('filesAll', { count: summary.files.length })}
        </button>
      )}
    </div>
  );
}

/** A changed file's comparison, floating under its row: 48px narrower than the card, 420px tall at most. */
function DiffPreview({ seq, index, source }: { seq: number; index: number; source: ChangesSource }) {
  const [diff, setDiff] = useState<FileDiff | null>(null);
  useEffect(() => {
    let live = true;
    source.diff(seq, index).then((read) => { if (live) setDiff(read); }, () => {});
    return () => { live = false; };
  }, [source, seq, index]);
  if (!diff) return null;
  return (
    <div className="absolute inset-x-6 top-full z-30 max-h-[420px] overflow-auto rounded-lg border-[0.5px] border-border bg-card shadow-lg">
      <DiffLines diff={diff} />
    </div>
  );
}

/**
 * DSH's comparison of one file as lines: each hunk under its header, added lines on a green ground and deleted ones on
 * a red one, with the old and new line numbers beside them.
 */
export function DiffLines({ diff }: { diff: FileDiff }) {
  const t = useTranslations('team.dsh');
  if (diff.kind !== 'text') return <p className="px-3 py-2 text-xs text-muted-foreground">{t(diff.kind === 'binary' ? 'diffBinary' : 'diffOversized')}</p>;
  if (diff.hunks.length === 0) return <p className="px-3 py-2 text-xs text-muted-foreground">{t('diffSame')}</p>;
  return (
    <div className="w-max min-w-full py-1 font-mono text-[11px] leading-[1.6]">
      {diff.hunks.map((hunk, h) => {
        let old = hunk.oldStart;
        let next = hunk.newStart;
        return (
          <div key={h}>
            <div className="bg-secondary/60 px-3 text-muted-foreground">@@ −{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@</div>
            {hunk.lines.map((line, i) => {
              const mark = line[0];
              const left = mark === '+' ? '' : old++;
              const right = mark === '-' ? '' : next++;
              return (
                <div key={i} className={cn('flex', mark === '+' && 'bg-success/12', mark === '-' && 'bg-destructive/12')}>
                  <span aria-hidden className="w-10 shrink-0 pr-2 text-right text-muted-foreground/60 select-none">{left}</span>
                  <span aria-hidden className="w-10 shrink-0 pr-2 text-right text-muted-foreground/60 select-none">{right}</span>
                  <span className="pr-3 whitespace-pre">{line}</span>
                </div>
              );
            })}
          </div>
        );
      })}
      {(diff.truncated || diff.coarse) && <p className="px-3 py-1 font-sans text-muted-foreground">{t(diff.truncated ? 'diffTruncated' : 'diffCoarse')}</p>}
    </div>
  );
}

export function WorkToggle({ seconds, open, onToggle }: { seconds?: number; open: boolean; onToggle(): void }) {
  const t = useTranslations('team.dsh');
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ChevronRight aria-hidden className={cn('size-4', open && 'rotate-90')} />
      {seconds === undefined ? t('workCompleted') : t('workDuration', {
        hours: Math.floor(seconds / 3600), minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60,
      })}
    </button>
  );
}

/** Each kind of tool's icon in a step's row, by its `toolKey`; any other tool is a wrench. */
const STEP_ICON: Record<string, LucideIcon> = {
  'tools.command': SquareTerminal,
  'tools.read': FileText,
  'tools.write': FilePlus2,
  'tools.edit': FilePenLine,
  'tools.search': Search,
  'tools.web': Globe,
  'tools.plan': ListChecks,
};

/** A text's first line without Markdown marks, for a row that shows one line of it. */
function firstLine(text: string): string {
  return (text.split('\n').find((line) => line.trim()) ?? '').replace(/[*_`#>]+/g, '').trim();
}

/** Keep clock ticks out of the transcript and screen reader announcements. */
export function RunningStatus({ start, divider }: { start?: number; divider: boolean }) {
  const t = useTranslations('team.dsh');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (start === undefined) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [start]);
  const seconds = Math.max(1, Math.floor((now - (start ?? now)) / 1000));
  return (
    <div className={cn('flex h-8 items-center gap-1.5 pt-1 text-xs leading-[22px] text-blue-600 select-none dark:text-blue-400', divider && 'border-t-[0.5px] border-border/60')}>
      <span className="sr-only" role="status">{t('thinking')}</span>
      <svg aria-hidden viewBox="0 0 16 16" className="session-whale size-3.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 14q.1-3 1.5-5.5Q7 7 5 6 2 4 3 1.5c2 1.4 5 .6 6 3.6 2-1 4 1 6 .5-1.2 2.7-3.1 3-5.5 3Q8 8.5 9 14" />
      </svg>
      <span aria-hidden className="session-shimmer tabular-nums">{start === undefined ? t('thinking') : t('thinkingFor', {
        hours: Math.floor(seconds / 3600), minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60,
      })}</span>
    </div>
  );
}

type Steps = Extract<Row, { kind: 'steps' }>;

/** A running turn may be between tools even when all entries have settled. */
function processTitle(row: Steps, active: boolean, t: ReturnType<typeof useTranslations>) {
  const counts = new Map<string, number>();
  let running: string | undefined;
  for (const entry of row.entries) {
    if (entry.kind !== 'tool') continue;
    const key = toolKey(entry.name) ?? (entry.name === 'apply_patch' ? 'tools.edit' : 'tools.other');
    if (active && entry.status === 'running') running = key;
    if (entry.status === 'done') counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const ranked = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
  if (running) return { Icon: STEP_ICON[running] ?? Wrench, title: t(`activity.${running}`) };
  if (!ranked.length) return { Icon: Atom, title: t(active ? 'activity.analyzing' : 'activity.thought') };
  const labels = ranked.slice(0, 3).map((key, index) => {
    const label = t(`activity.done.${key}`);
    return index ? label.charAt(0).toLowerCase() + label.slice(1) : label;
  });
  const summary = labels.join(t('activity.separator')) + (ranked.length > 3 ? t('activity.more') : '');
  return { Icon: active ? Atom : STEP_ICON[ranked[0]!] ?? Wrench, title: active ? t('activity.next', { summary }) : summary };
}

export function SessionSteps({ row, active = false, openFile }: { row: Steps; active?: boolean; openFile?: (file: FileTarget) => void }) {
  const t = useTranslations('team.dsh');
  const [expanded, setExpanded] = useState<boolean>();
  const problem = row.entries.find(entry => entry.status !== 'done' && entry.status !== 'running');
  const open = expanded ?? !!problem;
  const steps = (
    <ul className="flex min-w-0 flex-col text-sm text-muted-foreground">
      {row.entries.map((entry) => <StepRow key={entry.id} entry={entry} openFile={openFile} />)}
    </ul>
  );
  // A completed turn already has its own disclosure.
  if (row.workId) return steps;
  const { Icon, title } = processTitle(row, active, t);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setExpanded(!open)}
        className="group flex max-w-full cursor-pointer items-center gap-1.5 rounded py-1 text-start text-sm text-pretty text-muted-foreground/85 hover:text-foreground">
        <Icon aria-hidden className={cn('size-4 shrink-0 group-hover:hidden group-focus-visible:hidden', open && 'hidden')} />
        <ChevronDown aria-hidden className={cn('size-4 shrink-0', open ? 'rotate-180' : 'hidden group-hover:block group-focus-visible:block')} />
        <span className={cn('min-w-0', active && 'session-shimmer')}>{title}</span>
        {problem && <StepStatus status={problem.status} />}
      </button>
      {open && <div className="ms-2 border-s ps-4">{steps}</div>}
    </>
  );
}

function StepStatus({ status, exitCode }: { status: ToolStatus; exitCode?: number }) {
  const t = useTranslations('team.dsh');
  if (status === 'running') return <Loader className="size-3.5 shrink-0 animate-spin" aria-label={t('running')} />;
  return (
    <span className={cn('shrink-0', status !== 'stopped' && 'text-destructive')}>
      {[t(status === 'done' ? 'stepDone' : status), exitCode !== undefined && exitCode !== 0 && t('exitCode', { code: exitCode })].filter(Boolean).join(' · ')}
    </span>
  );
}

function StepRow({ entry, openFile }: { entry: Extract<Row, { kind: 'steps' }>['entries'][number]; openFile?: (file: FileTarget) => void }) {
  const t = useTranslations('team.dsh');
  const line = 'flex min-w-0 items-center gap-2 rounded-md py-1';
  if (entry.kind === 'reasoning') {
    return (
      <li>
        <details className="group/step">
          <summary className={cn(line, 'cursor-pointer list-none hover:text-foreground [&::-webkit-details-marker]:hidden')}>
            <Atom className="size-4 shrink-0" aria-hidden />
            <span className="shrink-0">{t('step.thinking')}</span>
            <span aria-hidden>·</span>
            <span className="min-w-0 truncate">{firstLine(entry.text)}</span>
          </summary>
          <div className="mb-2 ml-6 border-s-2 ps-3 text-xs"><SessionMarkdown text={entry.text} passive /></div>
        </details>
      </li>
    );
  }
  const key = toolKey(entry.name);
  const Icon = STEP_ICON[key ?? ''] ?? Wrench;
  const { file, detail } = entry;
  const target = file?.line ? `${file.path}:${file.line}` : file?.path;
  const said = entry.description || target || firstLine(entry.summary);
  // What the step acted on, shown open when the row's own line does not already say it.
  const command = entry.summary && entry.summary !== said && entry.summary !== file?.path ? entry.summary : '';
  const head = (
    <>
      {entry.status === 'running' ? <Loader className="size-4 shrink-0 animate-spin" aria-hidden /> : <Icon className="size-4 shrink-0" aria-hidden />}
      <span className="max-w-[50%] truncate">{stepLabel(entry.name, label => t(`step.${label}`))}</span>
      {said && <><span aria-hidden>·</span><span className="min-w-0 truncate">{said}</span></>}
      {entry.status !== 'done' && entry.status !== 'running' && <StepStatus status={entry.status} exitCode={detail?.exitCode} />}
    </>
  );
  if (!command && !file && !detail?.output) return <li className={line}>{head}</li>;
  return (
    <li>
      <details className="group/step">
        <summary className={cn(line, 'cursor-pointer list-none hover:text-foreground [&::-webkit-details-marker]:hidden')}>{head}</summary>
        <div className="mb-2 ml-6 flex min-w-0 flex-col gap-1.5 text-xs [overflow-wrap:anywhere]">
          {command && <pre className="whitespace-pre-wrap rounded bg-muted px-2 py-1.5 font-mono text-foreground">{command}</pre>}
          {file && openFile && (
            <button type="button" className="w-fit max-w-full cursor-pointer text-start font-mono underline decoration-dotted underline-offset-2 hover:text-foreground" onClick={() => openFile(file)}>
              {target}
            </button>
          )}
          {detail?.output && (
            <>
              <pre className="max-h-52 overflow-auto rounded bg-muted p-2 text-foreground">{detail.output}</pre>
              {detail.truncated && <p>{t('stepOutputTruncated')}</p>}
            </>
          )}
        </div>
      </details>
    </li>
  );
}
