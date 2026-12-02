/**
 * One knowledge document (`/teams/{teamId}/knowledge/{documentId}`): shown
 * read-only by the editor, a chosen version with `?version=`, its history with
 * `?history`, and a version against the one before it with `?compare=`.
 *
 * Edit opens the same text in the editor. An editor's save is a new version
 * on the version being edited; a reader's is a proposal for an editor to
 * decide. The first save of a document the editor would rewrite records that
 * normalisation as its own version first (`@dsh-teamwork/shared/knowledge-format`,
 * `planSave`). A save on a version that is no longer current keeps what the
 * person typed, reads the current version and offers the difference before
 * they save again on top of it; nothing they typed is dropped, and leaving
 * the page with unsaved changes asks first.
 *
 * While editing, Attach, a paste or a drop uploads a file to the document
 * and puts `![[name]]` (an image) or `[[name]]` at the cursor. Every version,
 * the current one or an old one, draws its embeds from the document's
 * attachments, listed under the text with which ones it names.
 *
 * Its properties are a row under the title, its summary set apart first, and
 * a form while editing that rewrites the front matter the save carries; the
 * documents linking to it are listed at its foot. A proposal still pending on
 * it is announced above the text, leading to it. `@` mentions a member and the
 * block menu embeds an artifact (./embed-artifact.tsx). Beside the text, its
 * headings make an outline to jump through, or comments open there instead
 * (./comments.tsx), marking the words each thread quotes.
 */

import { ArrowLeft, ChevronRight, Copy, FolderInput, GitPullRequestArrow, History, Link2, MessageSquare, Pencil, Trash2, Type } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { KnowledgeDiff } from '@/components/knowledge-diff';
import type { MemberResolver } from '@/components/knowledge-blocks';
import type { Quote } from '@/components/knowledge-comments';
import { KnowledgeEditor, type AttachmentResolver, type KnowledgeEditorHandle } from '@/components/knowledge-editor';
import { Field } from '@/components/team/field';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api, ApiError, type Schemas, type Team } from '@/lib/api';
import { ARTIFACT_EMBED, attachmentUrl, headingSlug, isAttachmentName, isImageName, parseWikiTarget, planSave, splitFrontMatter, toggleTask } from '@dsh-teamwork/shared/knowledge-format';
import { readProperties, writeProperties } from '@dsh-teamwork/shared/knowledge-properties';
import { findDocument, folderPaths, resolveWikiLink, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

import { AttachButton, AttachmentList, shownInline, useAttach, useFileSize, type Attachment } from './attachments';
import { CommentsPanel, QuoteButton, threadsOf, type Comment } from './comments';
import { ArtifactPicker, useArtifactCards } from './embed-artifact';
import { CompareView, HistoryList, SourceBadge } from './history';
import { PropertiesForm, PropertiesRow } from './properties';
import { ActionMenu, NameDialog, personName } from './shared';

type Doc = Schemas['KnowledgeDocument'];

/** A document open in the editor. */
interface Editing {
  /** The version the save goes on top of. */
  base: number;
  /** That version's text. */
  stored: string;
  frontMatter: string;
  /** What the editor opened with: the stored body, or after a conflict still the person's own text. */
  body: string;
  /** The stored text as the editor would save it with no edit, once it has loaded; unset after a conflict, when the body is no longer the stored one. */
  normalised?: string;
  /** A save was refused on a stale version: the current one, and whether the person chose to save on top of it. */
  conflict?: { current: Doc; mine: string; rebased: boolean };
}

export function DocumentView({ team, me, tree, documentId, pending, onTreeChanged }: {
  team: Team;
  /** The reader's user id, whose mentions are marked. */
  me: string;
  tree: KnowledgeTree;
  documentId: string;
  /** The proposals on this document still pending that the reader sees: to decide, or their own. */
  pending: Schemas['KnowledgeProposal'][];
  onTreeChanged: () => Promise<unknown>;
}) {
  const t = useTranslations('team.knowledge.document');
  const format = useFormatter();
  const word = useTeamError();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const version = Number(params.get('version')) || 0;
  const compare = Number(params.get('compare')) || 0;
  const showHistory = params.has('history');
  const teamPath = `teams/${encodeURIComponent(team.id)}/knowledge`;
  const path = `${teamPath}/documents/${encodeURIComponent(documentId)}`;
  const page = `/teams/${team.id}/knowledge`;
  const { data: doc, error, reload } = useApi<Doc>(version ? `${path}?version=${version}` : path);
  const editor = useRef<KnowledgeEditorHandle>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<'note' | 'rename' | 'move' | null>(null);
  const [showConflict, setShowConflict] = useState(false);
  const [busy, setBusy] = useState(false);

  const where = findDocument(tree, documentId);
  const spaceId = where?.space.id ?? doc?.spaceId ?? '';
  const resolve = useCallback(
    (raw: string) => {
      const link = resolveWikiLink(tree, raw, { spaceId, documentId });
      return link ? `${page}/${link.documentId}${link.anchor ? `#${link.anchor}` : ''}` : null;
    },
    [tree, spaceId, documentId, page],
  );
  const { body, properties, outline } = useMemo(() => {
    const split = splitFrontMatter(doc?.text ?? '');
    return { body: split.body, properties: readProperties(split.frontMatter), outline: headingsOf(split.body) };
  }, [doc]);

  // The document's files: what it was read with, and what this page uploaded since. A ref as well, so a link
  // inserted right after its upload already draws the file.
  const [added, setAdded] = useState<Attachment[]>([]);
  const files = useMemo(() => {
    const byName = new Map<string, Attachment>();
    for (const a of [...(doc?.attachments ?? []), ...added]) byName.set(a.name, a);
    return byName;
  }, [doc, added]);
  const known = useRef(files);
  known.current = files;
  const size = useFileSize();
  const attachment = useCallback<AttachmentResolver>(
    (name) => {
      const file = known.current.get(name);
      return file ? { href: attachmentUrl(team.id, documentId, name), inline: shownInline(file.contentType), size: size(file.size) } : null;
    },
    // `size` words in the reader's language, which does not change while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [team.id, documentId],
  );
  const [linked, setLinked] = useState<string[]>([]);
  const artifact = useArtifactCards(team.id, linked, () => editor.current?.redraw());
  const [pickingArtifact, setPickingArtifact] = useState(false);
  const members = useMemo(() => team.members.map((m) => ({ id: m.userId, name: m.name || m.email || m.userId, detail: m.name ? m.email ?? m.userId : undefined })), [team.members]);
  const member = useCallback<MemberResolver>(
    (id) => {
      const found = team.members.find((m) => m.userId === id);
      return found ? { name: found.name || found.email || found.userId, me: id === me } : null;
    },
    [team.members, me],
  );

  // Comments: open beside the text or not, the thread in view, the words selected and those a new thread is on.
  const [commentsOpen, setCommentsOpen] = useState(false);
  const comments = useApi<{ comments: Comment[] }>(`${path}/comments`);
  const threads = useMemo(() => threadsOf(comments.data?.comments ?? []), [comments.data]);
  const marks = useMemo(() => threads.filter((th) => !th.head.resolvedAt && th.head.quote).map((th) => ({ id: th.head.id, quote: th.head.quote })), [threads]);
  const [placed, setPlaced] = useState<ReadonlySet<string>>(new Set());
  const [activeComment, setActiveComment] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [draft, setDraft] = useState<Quote | null>(null);
  const openCount = threads.filter((th) => !th.head.resolvedAt).length;
  const { attach, busy: attaching, dialog: attachDialog } = useAttach({
    teamId: team.id,
    documentId,
    known: () => [...known.current.keys()],
    onAttached: (file) => {
      known.current = new Map(known.current).set(file.name, file);
      setAdded((list) => [...list.filter((a) => a.name !== file.name), file]);
      editor.current?.insert(file.name, isImageName(file.name));
      editor.current?.redraw();
    },
  });
  const current = doc && doc.version === doc.currentVersion;

  const edit = useCallback((d: Doc) => {
    const { frontMatter, body } = splitFrontMatter(d.text);
    setEditing({ base: d.version, stored: d.text, frontMatter, body });
    setParams({}, { replace: true });
  }, [setParams]);

  // Reading, an editor ticks a task's box and the document saves it as its next version at once, as Notion does.
  async function tick(index: number) {
    if (!doc) return;
    const { frontMatter, body: text } = splitFrontMatter(doc.text);
    const toggled = toggleTask(text, index);
    if (!toggled) return;
    setBusy(true);
    try {
      await api<Doc>(`${path}/versions`, { body: { baseVersion: doc.version, text: frontMatter + toggled.text, note: t(toggled.done ? 'taskDone' : 'taskUndone', { item: toggled.item }) } });
      await Promise.all([reload(), onTreeChanged()]);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'knowledge_stale') {
        toast.message(t('taskStale'));
        await reload();
      } else {
        toast.error(word(error));
      }
    } finally {
      setBusy(false);
    }
  }

  // E edits the version on screen, as long as nothing else has the keys.
  useEffect(() => {
    if (!doc || editing || !current || compare || showHistory) return;
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key.toLowerCase() !== 'e' || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      event.preventDefault();
      edit(doc);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [doc, editing, current, compare, showHistory, edit]);

  const anchors = useHeadingAnchor();

  // A document just made opens ready to write in.
  const startEdit = (location.state as { edit?: boolean } | null)?.edit === true;
  useEffect(() => {
    if (startEdit && doc && !editing && doc.canEdit && doc.version === doc.currentVersion) {
      edit(doc);
      void navigate(location.pathname, { replace: true, state: null });
    }
  }, [startEdit, doc, editing, edit, navigate, location.pathname]);

  const mine = () => (editing ? editing.frontMatter + (editor.current?.markdown() ?? editing.body) : '');
  const dirty = () => {
    if (!editing) return false;
    const text = mine();
    return text !== editing.stored && text !== editing.normalised;
  };
  // Leaving with unsaved changes asks first, inside the console and out of it.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname && dirty());
  // Asked once per blocked move: the effect runs again while the dialog is open.
  const askingToLeave = useRef(false);
  useEffect(() => {
    if (blocker.state !== 'blocked' || askingToLeave.current) return;
    askingToLeave.current = true;
    void confirmAction(t('leaveConfirm'), { destructive: true }).then((yes) => {
      askingToLeave.current = false;
      if (yes) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker, t]);
  useEffect(() => {
    if (!editing) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty()) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  });

  // A citation or a `[[Document#Heading]]` link opens at its heading.
  useEffect(() => {
    if (!doc || editing || !location.hash) return;
    const id = decodeURIComponent(location.hash.slice(1));
    const timer = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 50);
    return () => clearTimeout(timer);
  }, [doc, editing, location.hash]);

  async function save(text: string) {
    if (!editing || !doc) return;
    const edited = mine();
    setSaving(true);
    try {
      if (doc.canEdit) {
        const plan = planSave(editing.stored, editing.normalised ?? editing.stored, edited, text);
        if (plan.length === 0) {
          toast.message(t('nothingChanged'));
        } else {
          let base = editing.base;
          for (const step of plan) {
            const saved = await api<Doc>(`${path}/versions`, { body: { baseVersion: base, text: step.text, note: step.note } });
            base = saved.currentVersion;
          }
          toast.success(plan.length > 1 ? t('savedFormatted', { n: base }) : t('saved', { n: base }));
        }
      } else if (edited === editing.stored) {
        toast.message(t('nothingChanged'));
      } else {
        await api(`${path}/proposals`, { body: { baseVersion: editing.base, text: edited, note: text } });
        toast.success(t('proposed'), { description: t('proposedNote') });
      }
      setEditing(null);
      setAsking(null);
      setShowConflict(false);
      setParams({}, { replace: true });
      await Promise.all([reload(), onTreeChanged()]);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'knowledge_stale') {
        setAsking(null);
        try {
          const latest = await api<Doc>(path);
          setEditing({ ...editing, conflict: { current: latest, mine: edited, rebased: false } });
          setShowConflict(false);
        } catch (again) {
          toast.error(word(again));
        }
      } else {
        toast.error(word(error));
      }
    } finally {
      setSaving(false);
    }
  }

  // Saving on top of the version that is current now: the text in the editor stays the person's.
  function rebase() {
    if (!editing?.conflict) return;
    const latest = editing.conflict.current;
    setEditing({ ...editing, base: latest.version, stored: latest.text, normalised: undefined, conflict: { ...editing.conflict, rebased: true } });
  }

  async function cancel() {
    if (dirty() && !(await confirmAction(t('discardConfirm'), { destructive: true }))) return;
    setEditing(null);
    setShowConflict(false);
    void reload();
  }

  async function act(run: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await run();
      toast.success(success);
    } catch (error) {
      toast.error(word(error));
    } finally {
      setBusy(false);
    }
  }

  async function restore(n: number) {
    if (!(await confirmAction(t('restoreConfirm', { n })))) return;
    await act(async () => {
      await api(`${path}/versions/${n}/restore`, { method: 'POST' });
      setParams({}, { replace: true });
      await Promise.all([reload(), onTreeChanged()]);
    }, t('restored', { n }));
  }

  async function remove() {
    if (!doc || !(await confirmAction(t('deleteConfirm', { title: doc.title }), { destructive: true }))) return;
    await act(async () => {
      await api(path, { method: 'DELETE' });
      await onTreeChanged();
      void navigate(page);
    }, t('deleted', { title: doc.title }));
  }

  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return <p role="alert" className="px-5 py-6 text-sm text-muted-foreground md:px-7">{gone ? t('unavailable') : word(error)}</p>;
  }
  if (!doc) return <p className="px-5 py-6 text-sm text-muted-foreground md:px-7">{t('loading')}</p>;

  const space = where?.space;
  const folders = space ? folderPaths(space) : [];
  const folder = folders.find((f) => f.id === doc.folderId);
  const latest = doc.versions.find((v) => v.number === doc.version);
  const viewing = (next: Record<string, string>) => setParams(next);

  return (
    <article className="flex min-w-0 flex-1 flex-col">
      {/* Laid out as a DSH session's header: where the document lives and what it is now, and what to do with it,
          pinned while the text scrolls under it. */}
      <header className="sticky top-0 z-20 flex min-h-[76px] shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b-[0.5px] border-border bg-background/95 px-5 py-3 backdrop-blur md:px-7">
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          {/* The title closes the path: a document's text usually opens with it as a heading already. */}
          <h1 className="flex min-w-0 items-center gap-1 text-base">
            {space && (
              <>
                <Link to={`${page}/spaces/${space.id}`} className="shrink-0 text-muted-foreground hover:text-foreground hover:underline">{space.name}</Link>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </>
            )}
            {(folder?.path ?? []).map((name, i) => (
              <span key={i} className="flex shrink-0 items-center gap-1 text-muted-foreground">
                {name}
                <ChevronRight className="size-3.5" aria-hidden />
              </span>
            ))}
            <span className="min-w-0 truncate font-medium">{doc.title}</span>
          </h1>
          {latest && (
            <p className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{t('versionLine', { n: latest.number, name: personName(latest.author), at: format.relativeTime(new Date(latest.createdAt), new Date()) })}</span>
              <SourceBadge source={latest.source} />
            </p>
          )}
        </div>
        {editing ? (
          <div className="flex flex-wrap items-center gap-2">
            <AttachButton busy={attaching} picker={picker} onFiles={(chosen) => void attach(chosen, false)} />
            <Button variant="outline" size="sm" disabled={saving} onClick={cancel}>{t('cancel')}</Button>
            <Button size="sm" disabled={saving || (editing.conflict && !editing.conflict.rebased)} onClick={() => setAsking('note')}>
              {doc.canEdit ? t('save') : t('propose')}
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            {current && !compare && !showHistory && (
              <Button size="sm" className="mr-1" onClick={() => edit(doc)} title={t('editKey')} aria-keyshortcuts="E">
                <Pencil className="size-4" aria-hidden />
                {t('edit')}
              </Button>
            )}
            {!showHistory && !compare && (
              <Button
                size="icon"
                variant="ghost"
                className={cn('relative size-8', commentsOpen && 'bg-accent text-foreground')}
                onClick={() => setCommentsOpen(!commentsOpen)}
                aria-pressed={commentsOpen}
                aria-label={openCount > 0 ? t('commentsCount', { n: openCount }) : t('comments')}
                title={openCount > 0 ? t('commentsCount', { n: openCount }) : t('comments')}
              >
                <MessageSquare className="size-4" aria-hidden />
                {openCount > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-foreground px-1 text-[10px] leading-4 text-background">{openCount}</span>}
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className={cn('size-8', showHistory && 'bg-accent text-foreground')}
              onClick={() => viewing(showHistory ? {} : { history: '' })}
              aria-pressed={showHistory}
              aria-label={t('history')}
              title={t('history')}
            >
              <History className="size-4" aria-hidden />
            </Button>
            <ActionMenu
              label={t('more')}
              items={[
                {
                  label: t('copyLink'),
                  icon: <Copy className="size-4" aria-hidden />,
                  onSelect: () => void navigator.clipboard.writeText(`${window.location.origin}${page}/${doc.id}`).then(() => toast.success(t('copied'))),
                },
                ...(doc.canEdit
                  ? [
                      { label: t('rename'), icon: <Type className="size-4" aria-hidden />, onSelect: () => setAsking('rename') },
                      { label: t('move'), icon: <FolderInput className="size-4" aria-hidden />, onSelect: () => setAsking('move') },
                      { label: t('delete'), icon: <Trash2 className="size-4" aria-hidden />, onSelect: () => void remove(), destructive: true },
                    ]
                  : []),
              ]}
            />
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-4 px-4 pt-6 pb-12 md:px-8">
      {!editing && !showHistory && !compare && pending.length > 0 && <PendingNotice page={page} me={me} pending={pending} />}
      {!editing && !showHistory && !compare && properties && <PropertiesRow team={team} properties={properties} />}
      {editing && !doc.canEdit && <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">{t('readerEditing')}</p>}
      {editing && (
        <PropertiesForm
          team={team}
          properties={readProperties(editing.frontMatter)}
          onChange={(next) => setEditing((e) => (e ? { ...e, frontMatter: writeProperties(e.frontMatter, next) } : e))}
        />
      )}
      {editing?.conflict && (
        <div role="alert" className="flex flex-col gap-3 rounded-lg border border-l-[3px] border-l-signal px-4 py-3 text-sm">
          <p>
            {editing.conflict.rebased
              ? t('rebased', { n: editing.conflict.current.version })
              : t('stale', { n: editing.conflict.current.version, name: personName(editing.conflict.current.versions.find((v) => v.number === editing.conflict?.current.version)?.author ?? { id: '', name: null, email: null }) })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowConflict(!showConflict)}>{showConflict ? t('hideDifference') : t('showDifference')}</Button>
            {!editing.conflict.rebased && <Button size="sm" onClick={rebase}>{t('rebase', { n: editing.conflict.current.version })}</Button>}
            <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard.writeText(mine()).then(() => toast.success(t('copiedText')))}>{t('copyMine')}</Button>
          </div>
          {showConflict && (
            <KnowledgeDiff before={editing.conflict.current.text} after={mine()} beforeLabel={t('theirs', { n: editing.conflict.current.version })} afterLabel={t('yours')} />
          )}
        </div>
      )}

      {!editing && version > 0 && version !== doc.currentVersion && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
          <span className="min-w-0 flex-1">{t('oldVersion', { n: version, current: doc.currentVersion })}</span>
          <Button size="sm" variant="outline" onClick={() => viewing({ compare: String(version) })} disabled={version < 2}>{t('compare')}</Button>
          {doc.canEdit && <Button size="sm" variant="outline" disabled={busy} onClick={() => void restore(version)}>{t('restore')}</Button>}
          <Link to={`${page}/${doc.id}`} className="text-sm underline underline-offset-4">{t('toCurrent')}</Link>
        </div>
      )}

      {!editing && (showHistory || compare > 0) ? (
        <div className="flex flex-col gap-4">
          {compare > 0 && (
            <button type="button" onClick={() => viewing({ history: '' })} className="flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" aria-hidden />
              {t('backToHistory')}
            </button>
          )}
          {compare > 0 ? (
            <CompareView path={path} n={compare} />
          ) : (
            <HistoryList doc={doc} busy={busy} onView={(n) => viewing(n === doc.currentVersion ? {} : { version: String(n) })} onCompare={(n) => viewing({ compare: String(n) })} onRestore={(n) => void restore(n)} />
          )}
        </div>
      ) : (
        <div className={cn('grid min-w-0 gap-6', !editing && (commentsOpen || outline.length > 1) && 'xl:grid-cols-[minmax(0,1fr)_18rem]')}>
        <div className="relative min-w-0" onMouseOver={editing ? undefined : (e) => anchors.over(e.target as Element, e.currentTarget)} onMouseLeave={anchors.leave}>
        {!editing && anchors.shown && (
          <button
            type="button"
            aria-label={t('copySection')}
            title={t('copySection')}
            onClick={() => anchors.copy(`${window.location.origin}${page}/${doc.id}`)}
            className="absolute -left-7 z-10 grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            style={{ top: anchors.shown.top }}
          >
            <Link2 className="size-3.5" aria-hidden />
          </button>
        )}
        <KnowledgeEditor
          key={editing ? 'edit' : `read-${doc.version}`}
          ref={editor}
          body={editing ? editing.body : body}
          readOnly={!editing}
          resolve={resolve}
          attachment={attachment}
          onLinks={setLinked}
          onFiles={editing ? (dropped, pasted) => void attach(dropped, pasted) : undefined}
          onAttach={editing ? () => picker.current?.click() : undefined}
          artifact={artifact}
          onArtifact={editing ? () => setPickingArtifact(true) : undefined}
          members={members}
          member={member}
          comments={editing ? [] : marks}
          activeComment={commentsOpen ? activeComment : ''}
          onCommentsPlaced={(ids) => setPlaced(new Set(ids))}
          onCommentClick={(id) => {
            setCommentsOpen(true);
            setActiveComment(id);
          }}
          onQuote={editing ? undefined : setQuote}
          onTask={!editing && current && doc.canEdit && !busy ? (index) => void tick(index) : undefined}
          onNavigate={(href) => void navigate(href)}
          label={doc.title}
          onReady={(normalisedBody) => {
            // Only the stored text has a normalisation to record; after a conflict the editor holds the person's own.
            setEditing((e) => (e && !e.conflict ? { ...e, normalised: e.frontMatter + normalisedBody } : e));
          }}
          className={editing ? 'min-h-[50vh] rounded-lg border px-5 py-4' : undefined}
        />
        </div>
        {commentsOpen && !editing && (
          <CommentsPanel
            path={path}
            version={doc.version}
            comments={comments.data?.comments ?? []}
            placed={placed}
            active={activeComment}
            draft={draft}
            onActivate={setActiveComment}
            onDraftDone={() => setDraft(null)}
            onChanged={comments.reload}
            onClose={() => setCommentsOpen(false)}
          />
        )}
        {!commentsOpen && !editing && outline.length > 1 && <Outline headings={outline} key={doc.version} />}
        </div>
      )}
      {quote && !editing && (
        <QuoteButton
          quote={quote}
          onComment={() => {
            setDraft(quote);
            setCommentsOpen(true);
            setQuote(null);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}
      {pickingArtifact && (
        <ArtifactPicker
          teamId={team.id}
          onClose={() => setPickingArtifact(false)}
          onPick={(id) => {
            setPickingArtifact(false);
            editor.current?.insert(`${ARTIFACT_EMBED}${id}`, true);
          }}
        />
      )}
      {!showHistory && !compare && <DocumentAttachments teamId={team.id} documentId={documentId} files={files} linked={linked} editing={!!editing} />}
      {!editing && !showHistory && !compare && <Backlinks tree={tree} page={page} links={doc.backlinks} />}
      {attachDialog}

      {asking === 'note' && editing && (
        <SaveDialog proposal={!doc.canEdit} busy={saving} onClose={() => setAsking(null)} onSave={(text) => void save(text)} />
      )}
      {asking === 'rename' && (
        <NameDialog
          title={t('renameTitle')}
          label={t('titleLabel')}
          initial={doc.title}
          max={120}
          action={t('rename')}
          onClose={() => setAsking(null)}
          submit={async (title) => {
            await api(path, { method: 'PATCH', body: { title } });
            await Promise.all([reload(), onTreeChanged()]);
          }}
        />
      )}
      {asking === 'move' && (
        <MoveDialog
          folders={folders}
          from={doc.folderId}
          onClose={() => setAsking(null)}
          submit={async (folderId) => {
            await api(path, { method: 'PATCH', body: { folderId } });
            await Promise.all([reload(), onTreeChanged()]);
          }}
        />
      )}
      </div>
    </article>
  );
}

/**
 * A document's headings to the third level, outside fenced code, with the anchors the editor gives them: the slug of
 * the heading as it reads, so links, `[[wiki]]` links and emphasis marks give their words only.
 */
function headingsOf(body: string) {
  const out: { level: number; text: string; id: string }[] = [];
  let fenced = false;
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const heading = fenced ? null : /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const text = heading[2]
      .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~]/g, '');
    out.push({ level: heading[1].length, text, id: headingSlug(text) });
  }
  return out;
}

/**
 * The heading the pointer rests on while reading, and where to draw its link beside it: hovering a heading offers to
 * copy a link that opens the document at it, as Notion and Feishu do.
 */
function useHeadingAnchor() {
  const t = useTranslations('team.knowledge.document');
  const [shown, setShown] = useState<{ id: string; top: number } | null>(null);
  const over = (target: Element, frame: Element) => {
    const heading = target.closest('h1[id], h2[id], h3[id], h4[id]');
    if (!heading || !frame.contains(heading)) return;
    const box = heading.getBoundingClientRect();
    const top = box.top - frame.getBoundingClientRect().top + (box.height - 24) / 2;
    setShown((was) => (was?.id === heading.id && was.top === top ? was : { id: heading.id, top }));
  };
  const leave = () => setShown(null);
  const copy = (address: string) => {
    if (!shown) return;
    const link = `${address}#${encodeURIComponent(shown.id)}`;
    void navigator.clipboard.writeText(link).then(() => toast.success(t('sectionCopied')));
    window.history.replaceState(null, '', `#${encodeURIComponent(shown.id)}`);
  };
  return { shown, over, leave, copy };
}

/**
 * The document's headings beside its text, each jumping to its place, and the one being read marked as the reader
 * scrolls: the last heading above the top of the window, under the pinned header.
 */
function Outline({ headings }: { headings: { level: number; text: string; id: string }[] }) {
  const t = useTranslations('team.knowledge.document');
  const top = Math.min(...headings.map((h) => h.level));
  const [active, setActive] = useState('');
  useEffect(() => {
    let frame = 0;
    const find = () => {
      frame = 0;
      let current = '';
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top <= 120) current = h.id;
      }
      setActive(current || headings[0]?.id || '');
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(find); };
    find();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headings]);
  return (
    <nav aria-label={t('outline')} className="hidden self-start text-sm xl:sticky xl:top-[100px] xl:flex xl:flex-col xl:gap-0.5">
      <span className="pb-2 text-xs text-muted-foreground">{t('outline')}</span>
      {headings.map((h, i) => (
        <a
          key={`${h.id}-${i}`}
          href={`#${encodeURIComponent(h.id)}`}
          aria-current={h.id === active ? 'location' : undefined}
          onClick={(e) => {
            const target = document.getElementById(h.id);
            if (!target) return;
            e.preventDefault();
            target.scrollIntoView({ block: 'start', behavior: 'smooth' });
            window.history.replaceState(null, '', `#${encodeURIComponent(h.id)}`);
          }}
          className={cn(
            'truncate rounded-md border-l-2 py-1 pr-2 hover:bg-accent hover:text-foreground',
            h.id === active ? 'border-brand font-medium text-foreground' : 'border-transparent text-muted-foreground',
          )}
          style={{ paddingLeft: `${0.5 + (h.level - top) * 0.75}rem` }}
        >
          {h.text}
        </a>
      ))}
    </nav>
  );
}

/** Above the text: proposals on this document waiting for a decision, leading to the one, or to them all. */
function PendingNotice({ page, me, pending }: { page: string; me: string; pending: Schemas['KnowledgeProposal'][] }) {
  const t = useTranslations('team.knowledge.document');
  const toDecide = pending.filter((p) => p.canDecide && p.author.id !== me);
  const shown = toDecide.length > 0 ? toDecide : pending;
  const to = shown.length === 1 ? `${page}/proposals/${shown[0].id}` : `${page}/proposals`;
  return (
    <Link to={to} className="flex items-center gap-3 rounded-lg border px-4 py-3 text-sm hover:bg-accent/50">
      {toDecide.length > 0 && <span className="size-1.5 shrink-0 rounded-full bg-signal" aria-hidden />}
      <GitPullRequestArrow className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">{toDecide.length > 0 ? t('pendingToDecide', { n: toDecide.length }) : t('pendingMine', { n: shown.length })}</span>
      <span className="shrink-0 text-brand">{t('pendingOpen')}</span>
    </Link>
  );
}

/** Asks for the save's one-line note; a reader's save says it becomes a proposal. */
function SaveDialog({ proposal, busy, onClose, onSave }: { proposal: boolean; busy: boolean; onClose: () => void; onSave: (note: string) => void }) {
  const t = useTranslations('team.knowledge.document');
  const [text, setText] = useState('');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(text.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{proposal ? t('proposeTitle') : t('saveTitle')}</DialogTitle>
            <DialogDescription>{proposal ? t('proposeNote') : t('saveNote')}</DialogDescription>
          </DialogHeader>
          <Field id="knowledge-note" label={t('noteLabel')} hint={t('noteHint')}>
            <Input id="knowledge-note" value={text} maxLength={200} autoFocus onChange={(e) => setText(e.target.value)} placeholder={t('notePlaceholder')} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('cancel')}</Button>
            <Button type="submit" disabled={busy}>{proposal ? t('propose') : t('save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Moves a document to another folder of its space, or to its root. */
function MoveDialog({ folders, from, onClose, submit }: { folders: { id: string; path: string[] }[]; from: string; onClose: () => void; submit: (folderId: string) => Promise<unknown> }) {
  const t = useTranslations('team.knowledge.document');
  const word = useTeamError();
  const [to, setTo] = useState(from);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const options = [{ value: '', label: t('spaceRoot') }, ...folders.map((f) => ({ value: f.id, label: f.path.join(' / ') }))];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('moveTitle')}</DialogTitle>
          <DialogDescription>{t('moveNote')}</DialogDescription>
        </DialogHeader>
        <Select label={t('moveTo')} value={to} options={options} change={setTo} className="w-full" />
        {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('cancel')}</Button>
          <Button
            disabled={busy || to === from}
            onClick={() => {
              setBusy(true);
              setFailed(null);
              submit(to).then(onClose, (error: unknown) => setFailed(word(error))).finally(() => setBusy(false));
            }}
          >
            {t('move')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The document's files under its text, and the names the text gives that no file has; which ones the text names is read as it is edited. */
function DocumentAttachments({ teamId, documentId, files, linked, editing }: { teamId: string; documentId: string; files: Map<string, Attachment>; linked: string[]; editing: boolean }) {
  const t = useTranslations('team.knowledge.attachments');
  const named = new Set(linked.map((raw) => parseWikiTarget(raw).title).filter(isAttachmentName));
  const rows = [
    ...[...files.values()].map((file) => ({ name: file.name, file, tag: named.has(file.name) ? t('named') : t('unnamed') })),
    ...[...named].filter((name) => !files.has(name)).map((name) => ({ name })),
  ];
  return (
    <AttachmentList teamId={teamId} documentId={documentId} title={t('title')} rows={rows}>
      {editing && <p className="text-xs text-muted-foreground">{t('editingNote')}</p>}
    </AttachmentList>
  );
}

/** The documents linking here, each with its space, or nothing when none does. */
function Backlinks({ tree, page, links }: { tree: KnowledgeTree; page: string; links: Doc['backlinks'] }) {
  const t = useTranslations('team.knowledge.document');
  if (links.length === 0) return null;
  const spaces = new Map(tree.spaces.map((s) => [s.id, s.name]));
  return (
    <section className="flex flex-col gap-2 border-t pt-4">
      <h2 className="text-sm font-medium">{t('backlinks', { n: links.length })}</h2>
      <ul className="flex flex-col gap-1 text-sm">
        {links.map((link) => (
          <li key={link.id}>
            <Link to={`${page}/${link.id}`} className="underline-offset-4 hover:underline">{link.title}</Link>
            <span className="text-muted-foreground"> · {spaces.get(link.spaceId) ?? ''}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
