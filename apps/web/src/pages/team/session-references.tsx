/** Session composer references. Discovery is independent per group; only the stored/sent text has the full tokens. */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { AtSign, BookOpen, FileText, Folder, MessagesSquare, PanelsTopLeft } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { artifactReferenceCandidates, bindSessionTeam, insertReference, parseReferences, recentSessionReferences, referenceMatches, referenceTrigger, RelayError, teamReference, referenceTeam, referenceEditor, sessionReferenceLimitExceeded, MAX_SESSION_REFERENCES,
  teamReferenceResults, type ReferenceCandidate, type ReferenceTrigger, type SessionSummary } from '@dsh-teamwork/relay-client';
import { api, type Schemas } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { SessionClient } from './dsh-session';

const icons = { file: FileText, directory: Folder, session: MessagesSquare, knowledge: BookOpen, artifact: PanelsTopLeft };
const groups = ['files', 'sessions', 'knowledge', 'artifacts'] as const;
type Group = typeof groups[number];
type Result = ReferenceCandidate[] | 'unsupported' | 'failed';
type Results = Partial<Record<Group, Result>>;
type ReferenceMark = { id: string; kind: string; start: number; end: number; token: string };
type Editor = ReturnType<typeof referenceEditor>;
export type ReferencePickerProps = {
  id: string; body: string; trigger: ReferenceTrigger;
  insert(value: { text: string; cursor: number }): void;
  keys: RefObject<((key: string) => void) | null>;
};
/** Non-computer conversations supply discovery and their own token grammar. */
export type ReferenceSource = {
  trigger: typeof referenceTrigger;
  editor(text: string, activeStart?: number): Omit<Editor, 'marks'> & { marks: (Omit<Editor['marks'][number], 'ref'> & { ref: ReferenceMark })[] };
  chip(mark: ReferenceMark, label: string): ReactNode;
  open(mark: ReferenceMark): void;
  picker(props: ReferencePickerProps): ReactNode;
  label: string;
};
export type ReferenceScope = {
  relay: SessionClient; computerId: string; sessionId: string; teamId: string; teamName: string;
  sessions?: readonly SessionSummary[] | null; target: () => Promise<string>; workspace: string;
};
const asset = (item: ReferenceCandidate) => item.kind === 'artifact' || item.kind === 'knowledge';

/** Never fall back on a failed team read: an existing session may belong to a different team. */
export async function readReferenceTeam({ relay, computerId, teamId }: Pick<ReferenceScope, 'relay' | 'computerId' | 'teamId'>, id: string) {
  const ctx = await relay.skillContext(computerId, id);
  const team = referenceTeam(ctx, teamId)?.id;
  if (!team) throw new RelayError('unavailable');
  return { team, fixed: ctx.fixed };
}

function useCandidates(scope: ReferenceScope | undefined, trigger: ReferenceTrigger | null) {
  const { relay, computerId, sessionId, teamId, workspace } = scope ?? {};
  const target = useRef(scope?.target);
  useLayoutEffect(() => { target.current = scope?.target; });
  const query = trigger?.query;
  const open = query !== undefined;
  const visible = scope?.sessions?.some(row => row.id === sessionId);
  const location = useMemo(() => ({ relay, computerId, sessionId, teamId, workspace, visible }), [relay, computerId, sessionId, teamId, workspace, visible]);
  // Recheck membership on every opening, not on every character. Never cache a draft's target across openings.
  const picker = useMemo(() => ({ location, open, requests: {} as { id?: Promise<string>; binding?: ReturnType<typeof readReferenceTeam> } }), [location, open]);
  const key = useMemo(() => ({ picker, query }), [picker, query]);
  const [state, set] = useState<{ key: typeof key; results: Results }>();
  const [cache, save] = useState<{ location: typeof location; files?: ReferenceCandidate[]; root?: ReferenceCandidate[]; team?: string; fixed?: boolean; knowledge?: ReferenceCandidate[]; artifacts?: ReferenceCandidate[] }>();
  const recent = cache?.location === location ? cache : undefined;
  const knownTeam = recent?.fixed && sessionId ? recent.team : undefined;
  const known = useRef(knownTeam);
  useLayoutEffect(() => { known.current = knownTeam; });
  useEffect(() => {
    if (!relay || !computerId || !teamId || query === undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      const write = (group: Group, value: Result) => {
        if (signal.aborted) return;
        set(prev => ({ key, results: { ...(prev?.key === key && prev.results), [group]: value } }));
        if (group !== 'sessions') save(prev => {
          const items = Array.isArray(value) ? value : undefined;
          return { ...(prev?.location === location && prev), location, [group]: items,
            ...(group === 'files' && (!query || !items) && { root: items }) };
        });
      };
      const run = (group: Group, load: Promise<ReferenceCandidate[]>) => void load.then(
        items => write(group, items),
        error => write(group, error instanceof RelayError && error.code === 'configuration_unsupported' ? 'unsupported' : 'failed'),
      );
      const { requests } = picker;
      const id = requests.id ??= target.current!();
      run('files', id.then(s => relay.fileReferences(computerId, s, query, signal)));
      run('sessions', id.then(s => relay.sessionReferences(computerId, s, query, signal)));
      const binding = requests.binding ??= id.then(s => readReferenceTeam({ relay, computerId, teamId }, s));
      const previous = known.current;
      void binding.then(value => {
        if (!signal.aborted) save(prev => ({ ...(prev?.location === location && prev), location, ...value,
          ...(prev?.team !== value.team && { knowledge: undefined, artifacts: undefined }) }));
      }, () => {
        if (signal.aborted) return;
        requests.binding = undefined; requests.id = undefined;
        save(prev => prev?.location === location ? { location, files: prev.files, root: prev.root } : prev);
      });
      const source = binding.then(value => value.team);
      const loadAssets = (load: (path: string) => Promise<ReferenceCandidate[]>) =>
        teamReferenceResults(previous, source, signal, team => load(`teams/${encodeURIComponent(team)}`));
      run('knowledge', loadAssets(async path => {
        if (!query.trim()) {
          const { changes } = await api<{ changes: Schemas['KnowledgeChange'][] }>(`${path}/knowledge/changes`, { signal });
          return [...new Map(changes.map(d => [d.documentId, teamReference('knowledge', d.documentId, d.title)])).values()];
        }
        const { results } = await api<{ results: Schemas['KnowledgeFound'][] }>(`${path}/knowledge/search?q=${encodeURIComponent(query)}`, { signal });
        return [...new Map(results.map(d => [d.id, teamReference('knowledge', d.id, d.title)])).values()];
      }));
      run('artifacts', loadAssets(path => artifactReferenceCandidates(query,
        (list, before) => api<Schemas['ArtifactList']>(`${path}/artifacts?list=${list}${before ? `&before=${encodeURIComponent(before)}` : ''}`, { signal }),
        () => !signal.aborted)));
    }, query ? 160 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [relay, computerId, sessionId, teamId, query, key, picker, location]);
  const results: Results = { ...(state?.key === key ? state.results : {}) };
  if (query !== undefined && scope) {
    const files = query ? recent?.files : recent?.root;
    if (!results.files && files && sessionId) {
      const matches = referenceMatches(files, query);
      if (matches.length) results.files = matches;
    }
    if (!results.sessions) {
      const matches = recentSessionReferences(scope.sessions ?? [], scope.sessionId, query);
      if (matches.length) results.sessions = matches;
    }
    if (knownTeam) for (const group of ['knowledge', 'artifacts'] as const) {
      const items = recent?.[group];
      if (!results[group] && items) {
        const matches = referenceMatches(items, query);
        if (matches.length) results[group] = matches;
      }
    }
  }
  if (Array.isArray(results.sessions)) {
    const visible = new Set(scope?.sessions?.map(s => s.id));
    results.sessions = results.sessions.filter(s => visible.has(s.id) && s.id !== sessionId);
  }
  return { results, binding: recent };
}

export function useReferences(scope: ReferenceScope | undefined, body: string, edit: (value: string) => void,
  area: RefObject<HTMLTextAreaElement | null>, disabled: boolean, source?: ReferenceSource) {
  const t = useTranslations('team.dsh.references');
  const id = useId();
  const [cursor, setCursor] = useState<number | null>(null);
  const [highlight, setHighlight] = useState<ReferenceCandidate>();
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const locate = useRef<number | null>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const enabled = !!scope || !!source;
  const keys = useRef<((key: string) => void) | null>(null);
  const editing = enabled && cursor !== null ? (source?.trigger ?? referenceTrigger)(body, cursor) : null;
  const over = !!scope && sessionReferenceLimitExceeded(body);
  const trigger = !disabled && !dismissed && !over ? editing : null;
  const { results, binding } = useCandidates(scope, trigger);
  const matches = groups.flatMap(g => Array.isArray(results[g]) ? results[g] : []);
  // A late file group can shift every session's index while the user is choosing one.
  const selected = matches.length ? Math.max(0, matches.findIndex(item => item.kind === highlight?.kind && item.id === highlight.id)) : -1;
  const view = useMemo(() => source ? source.editor(body, editing?.start) : enabled ? referenceEditor(body, editing?.start, '\uFF20') : null, [source, enabled, body, editing?.start]);
  const scroll = () => {
    if (mirror.current && area.current) {
      mirror.current.scrollTop = area.current.scrollTop;
      mirror.current.style.width = `${area.current.clientWidth}px`;
    }
  };
  useLayoutEffect(() => {
    if (locate.current !== null && area.current && view) {
      const pos = view.display(locate.current);
      locate.current = null;
      area.current.setSelectionRange(pos, pos);
    }
    scroll();
  });
  const query = trigger?.query;
  useEffect(() => {
    if (query !== undefined && selected >= 0) document.getElementById(`${id}-${selected}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [selected, id, query]);
  const revision = JSON.stringify([scope?.computerId, scope?.sessionId, scope?.teamId, scope?.workspace, body, cursor, disabled]);
  const current = useRef<string | null>(revision);
  useLayoutEffect(() => { current.current = revision; return () => { current.current = null; }; }, [revision]);
  function update(value: { text: string; cursor: number }, complete = false) {
    setNotice(''); setDismissed(false); setHighlight(undefined); setCursor(complete ? null : value.cursor);
    locate.current = value.cursor;
    edit(value.text);
  }
  async function pick(item: ReferenceCandidate) {
    if (!scope || !trigger || pending) return;
    if (item.kind === 'session' && sessionReferenceLimitExceeded(body, item)) {
      setNotice(t('limit', { count: MAX_SESSION_REFERENCES })); return;
    }
    if (asset(item) && !binding?.fixed && scope.sessionId) {
      if (binding?.team !== scope.teamId) { setNotice(t('failed')); return; }
      if (!window.confirm(t('bind', { team: scope.teamName }))) return;
      setPending(true);
      try {
        await bindSessionTeam(scope.relay, scope.computerId, scope.sessionId, scope.teamId);
        const bound = await readReferenceTeam(scope, scope.sessionId);
        if (!bound.fixed || bound.team !== scope.teamId) throw new RelayError('unavailable');
      } catch { setNotice(t('failed')); return; }
      finally { setPending(false); }
      if (current.current !== revision) return;
    }
    area.current?.focus();
    update(insertReference(body, trigger, item), item.kind !== 'directory');
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!view || event.nativeEvent.isComposing || event.keyCode === 229 || disabled) return false;
    const field = event.currentTarget;
    if (trigger && !event.shiftKey && ['ArrowDown', 'ArrowUp', 'Tab', 'Enter', 'Escape'].includes(event.key)) {
      event.preventDefault();
      if (event.key === 'Escape') { setDismissed(true); setNotice(''); }
      else if (source) keys.current?.(event.key);
      else if (matches.length && !pending) {
        if (event.key === 'Tab' || event.key === 'Enter') void pick(matches[selected]);
        else setHighlight(matches[(selected + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length]);
      }
      return true;
    }
    if (field.selectionStart === field.selectionEnd && !event.shiftKey) {
      const back = event.key === 'ArrowLeft' || event.key === 'Backspace';
      const forward = event.key === 'ArrowRight' || event.key === 'Delete';
      const mark = view.marks.find(m => back ? m.to === field.selectionStart : forward && m.from === field.selectionStart);
      if (mark) {
        event.preventDefault();
        if (event.key.startsWith('Arrow')) {
          const pos = back ? mark.from : mark.to;
          field.setSelectionRange(pos, pos); setCursor(null);
        } else update({ text: body.slice(0, mark.ref.start) + body.slice(mark.ref.end), cursor: mark.ref.start });
        return true;
      }
    }
    return false;
  }
  const overlay: ReactNode[] = [];
  if (view?.marks.length) {
    for (const { from, label, before, ref } of view.marks) {
      if (source) {
        overlay.push(before, <span key={from}>{source.chip(ref, label)}</span>);
        continue;
      }
      const Icon = icons[ref.kind as ReferenceCandidate['kind']];
      overlay.push(before, <span key={from} className="rounded bg-accent text-accent-foreground"><span className="relative text-transparent">{label[0]}<Icon className="absolute inset-0 m-auto size-[0.9em] text-accent-foreground" /></span>{label.slice(1)}</span>);
    }
    overlay.push(view.after);
  }
  return {
    value: view?.value ?? body,
    change(value: string, caret: number) {
      if (!view) return edit(value);
      const next = view.edit(value, caret);
      update(next, view.marks.some(m => m.ref.end === next.cursor && next.text.startsWith(m.ref.token, m.ref.start)));
    },
    keyDown, pending, over,
    button: source && view && <button type="button" title={source.label} aria-label={source.label} disabled={disabled}
      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
      onMouseDown={event => event.preventDefault()} onClick={() => {
        const input = area.current;
        if (!input) return;
        input.focus();
        const start = view.raw(input.selectionStart), end = view.raw(input.selectionEnd, true);
        const prefix = body.slice(0, start) + (start && !/\s/u.test(body[start - 1]) ? ' @' : '@');
        update({ text: prefix + body.slice(end), cursor: prefix.length });
      }}><AtSign className="size-4" aria-hidden /></button>,
    field: view ? {
      onScroll: scroll,
      onKeyUp: (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const field = event.currentTarget;
        const pos = field.selectionStart;
        const inChip = view.marks.some(m => m.from < pos && m.to >= pos);
        setCursor(inChip || pos !== field.selectionEnd ? null : view.raw(pos));
      },
      onBlur: () => setDismissed(true),
      onClick: () => {
        const field = area.current;
        if (!field || field.selectionStart !== field.selectionEnd) return;
        const pos = field.selectionStart;
        const mark = view.marks.find(m => m.from < pos && m.to >= pos);
        if (mark) { field.setSelectionRange(mark.to, mark.to); setCursor(null); source?.open(mark.ref); }
        else { setDismissed(false); setCursor(view.raw(pos)); }
      },
      onCopy: (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const f = event.currentTarget;
        if (f.selectionStart === f.selectionEnd) return;
        event.preventDefault();
        event.clipboardData.setData('text/plain', body.slice(view.raw(f.selectionStart), view.raw(f.selectionEnd, true)));
      },
      ...(trigger && { 'aria-controls': id, 'aria-autocomplete': 'list' as const, 'aria-activedescendant': selected >= 0 ? `${id}-${selected}` : undefined }),
    } : {},
    overlay: !!overlay.length && <div ref={mirror} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden p-1 text-base whitespace-pre-wrap [overflow-wrap:break-word] md:text-sm">{overlay}</div>,
    panel: source ? trigger && source.picker({ id, trigger, keys, body, insert: next => { area.current?.focus(); update(next, true); } }) : over ? <p role="alert" className="px-1 text-xs text-destructive">{t('limit', { count: MAX_SESSION_REFERENCES })}</p> : trigger && <div id={id} role="listbox" aria-label={t('label')} className="absolute inset-x-0 bottom-full z-40 mb-1 max-h-[min(36dvh,20rem)] overflow-y-auto rounded-xl border bg-card p-1 text-card-foreground shadow-lg" onMouseDown={e => e.preventDefault()}>
      {groups.map(group => {
        const items = results[group];
        if (!items || (Array.isArray(items) && !items.length)) return null;
        return <div key={group} role="group" aria-label={t(group)}>
          <div className="px-2 py-1 text-xs font-medium text-muted-foreground">{t(group)}</div>
          {typeof items === 'string' ? <p role="status" className="px-2 pb-2 text-sm text-muted-foreground">{t(items)}</p> : items.map(item => {
            const i = matches.indexOf(item), Icon = icons[item.kind];
            return <button key={item.id} id={`${id}-${i}`} tabIndex={-1} role="option" aria-selected={i === selected} type="button" disabled={pending}
              className={cn('flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-accent', selected === i && 'bg-accent')}
              onClick={() => void pick(item)}><Icon aria-hidden className="size-4 shrink-0" /><span className="truncate">{item.label}</span>
              {item.detail && <span className="ml-auto truncate text-xs text-muted-foreground">{item.detail}</span>}</button>;
          })}
        </div>;
      })}
      {notice && <p role="alert" className="p-2 text-sm text-destructive">{notice}</p>}
      {!matches.length && !groups.some(g => typeof results[g] === 'string') && <p role="status" className="p-2 text-sm text-muted-foreground">{t(groups.some(g => !results[g]) ? 'loading' : 'empty')}</p>}
    </div>,
  };
}

export function ReferenceMessage({ text, open }: { text: string; open?: (item: ReferenceCandidate) => void }) {
  const result: ReactNode[] = [];
  let offset = 0;
  for (const ref of parseReferences(text)) {
    const Icon = icons[ref.kind];
    result.push(text.slice(offset, ref.start), <button type="button" key={ref.start} title={ref.detail ?? ref.label} disabled={!open}
      className="inline-flex max-w-full items-center gap-1 rounded-md bg-background px-1.5 align-middle text-sm font-medium hover:underline disabled:no-underline"
      onClick={() => open?.(ref)}><Icon className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{ref.label}</span></button>);
    offset = ref.end;
  }
  return <>{result}{text.slice(offset)}</>;
}
