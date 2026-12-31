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
 * headings make an outline, or the reader can open related loops and ask privately.
 */

import { note, useDocumentVersion } from './notes-api';
import { Archive, ArrowLeft, AtSign, ChevronRight, Copy, FolderInput, GitPullRequestArrow, Link2, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { readPassage } from '../page-passage';
import { usePageAsk, useStartArtifactLoop, type DocumentSubject } from '../page-handoff';
import { PAGE_COLUMN } from '@/components/page';
import { ArchivedBadge, ArchivedNotice } from '@/components/archive';
import { confirmAction } from '@/components/confirm';
import { coverLook, headingsOf, KnowledgeDiff, KnowledgeEditor, PageTop, PropertiesForm, PropertiesRow, type AttachmentResolver, type KnowledgeEditorHandle, type Linkable, type MemberResolver, type Quote } from '@dsh-teamwork/knowledge-ui';
import { Field } from '@/components/team/field';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { forgetDraft, keepDraft, readDraft } from '@/lib/knowledge-drafts';
import { api, ApiError, type Schemas, type Team } from '@/lib/api';
import { ARTIFACT_EMBED, attachmentUrl, headingSlug, isAttachmentName, isImageName, parseWikiTarget, planSave, splitFrontMatter, splitLeadingTitle } from '@dsh-teamwork/shared/knowledge-format';
import { NO_PROPERTIES, readProperties, writeProperties, type Properties } from '@dsh-teamwork/shared/knowledge-properties';
import { findDocument, folderPaths, resolveWikiLink, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { cn, personName } from '@/lib/utils';

import { useDocumentMention } from '../layout';
import { AttachmentPicker, AttachmentList, shownInline, useAttach, useFileSize, type Attachment } from './attachments';
import { Actions, DocumentBody, DocumentRail, usePageLoops, type Rail } from './collaboration';
import { ArtifactPicker, PREVIEW, useArtifactCards } from './embed-artifact';
import { useLinkPreview } from './link-preview';
import { CompareView, HistoryList } from './history';
import { ActionMenu } from './shared';

type Doc = Schemas['KnowledgeDocument'];

/** How long after a keystroke the draft is written, and how long the text rests before it is saved as a version. */
const DRAFT_AFTER = 800;
const SAVE_AFTER = 60_000;
/** The keys that save at once, as this platform writes them. */
const SAVE_KEYS = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘S' : 'Ctrl+S';
/** How often a tab holding an unsaved change keeps its draft fresh; well inside the drafts' LIVE_FOR. */
const DRAFT_BEAT = 30_000;

/** A document open in the editor. */
interface Editing {
  /** The version the save goes on top of. */
  base: number;
  /** That version's text. */
  stored: string;
  frontMatter: string;
  /** An opening `# Title` that only repeats the title, kept aside while the page shows the title itself. */
  lead: string;
  /** What the editor opened with: the stored body, or after a conflict still the person's own text. */
  body: string;
  /** The title the editor opened under, its label for the whole session so renaming does not rebuild it. */
  label: string;
  /** Opened from this browser's draft rather than the stored text. */
  restored?: boolean;
  /** The stored text as the editor would save it with no edit, once it has loaded; unset after a conflict, when the body is no longer the stored one. */
  normalised?: string;
  /** A save was refused on a stale version: the current one, and whether the person chose to save on top of it. */
  conflict?: { current: Doc; mine: string; rebased: boolean };
}

export function DocumentView({ privateNotes = false, team, me, tree, documentId, pending, mention, onTreeChanged }: {
  privateNotes?: boolean;
  team: Team;
  /** The reader's user id, whose mentions are marked. */
  me: string;
  tree: KnowledgeTree;
  documentId: string;
  /** The proposals on this document still pending that the reader sees: to decide, or their own. */
  pending: Schemas['KnowledgeProposal'][];
  /** The current user's mention in this document, if any. */
  mention?: Schemas['KnowledgeFound'];
  onTreeChanged: () => Promise<unknown>;
}) {
  const historyWords = useTranslations('team.knowledge.history');
  const archiveWords = useTranslations('team.knowledge.deleted');
  const t = useTranslations('team.knowledge.document');
  const format = useFormatter();
  const word = useTeamError();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const version = Number(params.get('version')) || 0;
  const comparison = Number(params.get('compare'));
  const compare = Number.isSafeInteger(comparison) && comparison > 1 ? comparison : 0;
  const teamPath = `teams/${encodeURIComponent(team.id)}/knowledge`;
  const path = `${teamPath}/documents/${encodeURIComponent(documentId)}`;
  const page = `/teams/${team.id}/knowledge${privateNotes ? '/my-notes' : ''}`;
  const privateBase = privateNotes ? teamPath : undefined;
  const { data: doc, error, reload } = useDocumentVersion(path, version, privateBase, documentId);
  const editor = useRef<KnowledgeEditorHandle>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<'note' | 'move' | null>(null);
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
  // What a `[[` may link to: every other document the reader reads, named by where it is.
  const documents = useMemo<Linkable[]>(() => tree.spaces.flatMap((space) => {
    const folders = folderPaths(space);
    return space.documents
      .filter((d) => d.id !== documentId)
      .map((d) => ({ id: d.id, title: d.title, detail: [space.name, ...(folders.find((f) => f.id === d.folderId)?.path ?? [])].join(' / ') }));
  }), [tree, documentId]);
  // A document's headings for `[[Title#`, read once each; the empty title is this one's.
  const headingsRead = useRef(new Map<string, Promise<string[]>>());
  const headingsOfTitle = useCallback((title: string) => {
    const link = title ? resolveWikiLink(tree, title, { spaceId, documentId }) : { documentId };
    if (!link) return Promise.resolve([]);
    const known = headingsRead.current.get(link.documentId);
    if (known) return known;
    const read = (privateNotes ? note<Doc>(teamPath, { action: 'read', documentId: link.documentId }) : api<Doc>(`${teamPath}/documents/${encodeURIComponent(link.documentId)}`)).then((d) => headingsOf(splitLeadingTitle(splitFrontMatter(d.text).body, d.title).rest).map((h) => h.text));
    headingsRead.current.set(link.documentId, read);
    read.catch(() => headingsRead.current.delete(link.documentId));
    return read;
  }, [tree, spaceId, documentId, teamPath, privateNotes]);
  // A pasted address of this team's document or artifact becomes a link to it, in the line or as a card.
  const linkFor = useCallback((address: string) => {
    let url: URL;
    try {
      url = new URL(address);
    } catch {
      return null;
    }
    if (url.origin !== window.location.origin) return null;
    const artifactId = new RegExp(`^/teams/${team.id}/artifacts/([^/]+)$`).exec(url.pathname)?.[1];
    if (!privateNotes && artifactId) return { target: `${ARTIFACT_EMBED}${decodeURIComponent(artifactId)}`, embed: true };
    const id = new RegExp(`^${page}/([^/]+)$`).exec(url.pathname)?.[1];
    const found = id ? findDocument(tree, decodeURIComponent(id)) : null;
    if (!found) return null;
    const anchor = decodeURIComponent(url.hash.slice(1));
    return { target: anchor ? `${found.document.title}#${anchor}` : found.document.title, embed: false };
  }, [team.id, tree, page, privateNotes]);
  // A card over a link to another document while the pointer rests on it.
  const preview = useLinkPreview(team.id, tree, (raw) => {
    if (privateNotes || raw.startsWith(ARTIFACT_EMBED) || isAttachmentName(parseWikiTarget(raw).title)) return null;
    const link = resolveWikiLink(tree, raw, { spaceId, documentId });
    return link && link.documentId !== documentId ? link.documentId : null;
  });
  const { body, properties, outline } = useMemo(() => {
    const split = splitFrontMatter(doc?.text ?? '');
    const { rest } = splitLeadingTitle(split.body, doc?.title ?? '');
    return { body: rest, properties: readProperties(split.frontMatter), outline: headingsOf(rest) };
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
  const artifact = useArtifactCards(team.id, privateNotes ? [] : linked, () => editor.current?.redraw());
  const [pickingArtifact, setPickingArtifact] = useState(false);
  const members = useMemo(() => team.members.map((m) => ({ id: m.userId, name: m.name || m.handle, detail: `@${m.handle}` })), [team.members]);
  const member = useCallback<MemberResolver>(
    (id) => {
      const found = team.members.find((m) => m.userId === id);
      return found ? { name: found.name || found.handle, handle: found.handle, me: id === me } : null;
    },
    [team.members, me],
  );

  const selected = privateNotes ? null : params.get('loop');
  const [rail, setRail] = useState<Rail | null>(selected ? 'related' : params.has('history') || compare > 0 ? 'details' : null);
  const [placed, setPlaced] = useState(true);
  const [quote, setQuote] = useState<Quote | null>(null);
  const questions = useTranslations('questions');
  const { ask, label: askLabel } = usePageAsk(team.id, doc?.title ?? '');
  const startLoop = useStartArtifactLoop(team.id);
  const list = usePageLoops(team.id, documentId, selected, !privateNotes && rail === 'related', 'document');
  const cited = selected ? list.subject : privateNotes ? undefined : readPassage(location.state, { teamId: team.id, me, type: 'document', id: documentId, version });
  const collaboration = useTranslations('team.knowledge.collaboration');
  const { attach, dialog: attachDialog } = useAttach({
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
  // An image uploaded as the cover is attached to the document like any other, and named as its cover.
  const coverUpload = useAttach({
    teamId: team.id,
    documentId,
    known: () => [...known.current.keys()],
    onAttached: (file) => {
      known.current = new Map(known.current).set(file.name, file);
      setAdded((list) => [...list.filter((a) => a.name !== file.name), file]);
      setProperty({ cover: file.name });
    },
  });
  const current = doc && doc.version === doc.currentVersion;

  // Opens the text in the editor: from this browser's draft of it when one is left, else as stored. A draft written on
  // an older version opens as a conflict, so the person sees what changed before saving theirs on top.
  const open = useCallback((d: Doc) => {
    const parts = (text: string) => {
      const { frontMatter, body: all } = splitFrontMatter(text);
      const { lead, rest } = splitLeadingTitle(all, d.title);
      return { frontMatter, lead, body: rest };
    };
    const found = d.canEdit && !privateNotes ? readDraft(d.id) : null;
    // A draft taken over from a tab left behind becomes this tab's own.
    if (found) {
      forgetDraft(d.id, found.key);
      if (found.draft.text !== d.text) keepDraft(d.id, found.draft);
    }
    const draft = found?.draft;
    if (draft && draft.text !== d.text) {
      const mine = parts(draft.text);
      setEditing(draft.base === d.version
        ? { base: d.version, stored: d.text, ...mine, label: d.title, restored: true }
        : { base: draft.base, stored: d.text, ...mine, label: d.title, restored: true, conflict: { current: d, mine: draft.text, rebased: false } });
      return;
    }
    setEditing({ base: d.version, stored: d.text, ...parts(d.text), label: d.title });
  }, [privateNotes]);
  const edit = useCallback((d: Doc) => {
    open(d);
    setParams({}, { replace: true });
  }, [open, setParams]);

  // An editor reads the current version already open to change, as in Notion and Feishu; a reader asks to edit.
  const inPlace = !version && !selected && !!doc && doc.canEdit && !!current && !compare;
  useEffect(() => {
    if (inPlace && !editing && doc) open(doc);
  }, [inPlace, editing, doc, open]);

  // A reader's E asks to edit the version on screen, as long as nothing else has the keys.
  useEffect(() => {
    if (!doc || doc.archived || doc.canEdit || editing || !current || compare) return;
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key.toLowerCase() !== 'e' || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      event.preventDefault();
      edit(doc);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [doc, editing, current, compare, edit]);

  const anchors = useHeadingAnchor();

  // The whole text on screen, read through the ref so a timer set in an earlier render sees the latest properties.
  const mine = () => {
    const e = editingNow.current;
    return e ? e.frontMatter + e.lead + (editor.current?.markdown() ?? e.body) : '';
  };
  const dirty = () => {
    const e = editingNow.current;
    if (!e) return false;
    const text = mine();
    return text !== e.stored && text !== e.normalised;
  };
  // Leaving with unsaved changes asks first, inside the console and out of it.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search) && dirty());
  // Leaving, an editor's change is saved first; a reader's unsent proposal is asked about. Once per blocked move: the
  // effect runs again while the save or the question is open.
  const askingToLeave = useRef(false);
  useEffect(() => {
    if (blocker.state !== 'blocked' || askingToLeave.current) return;
    askingToLeave.current = true;
    const leaving = doc?.canEdit ? commit() : confirmAction(t('leaveConfirm'), { destructive: true });
    void leaving.then((go) => {
      askingToLeave.current = false;
      if (go) blocker.proceed();
      else blocker.reset();
    });
  });
  useEffect(() => {
    if (!editing) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty()) return;
      // An editor's text is kept as a draft and saved when the page opens again; a reader is asked.
      if (doc?.canEdit && !privateNotes) writeDraft();
      else event.preventDefault();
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

  // An editor's change: a draft in this browser a moment after each keystroke, and a version once the text rests for a
  // minute, the tab is hidden, the page is left or Ctrl+S asks. Read through refs, as timers outlive renders.
  const [status, setStatus] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const editingNow = useRef(editing);
  editingNow.current = editing;
  const committing = useRef<Promise<boolean> | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drafting = useRef<ReturnType<typeof setTimeout>>(undefined);
  function writeDraft() {
    const e = editingNow.current;
    if (!e || !doc?.canEdit) return;
    const text = mine();
    if (text === e.stored || text === e.normalised) {
      // Not a change after all (typed and undone, or the editor redrawing itself): nothing to keep or to save.
      forgetDraft(documentId);
      if (!committing.current) setStatus('saved');
    } else {
      // Private text never persists in this browser's shared draft store.
      if (!privateNotes) keepDraft(documentId, { base: e.base, text });
    }
  }
  function changed() {
    if (!doc?.canEdit) return;
    setStatus('dirty');
    clearTimeout(drafting.current);
    drafting.current = setTimeout(writeDraft, DRAFT_AFTER);
    clearTimeout(idle.current);
    idle.current = setTimeout(() => void commit(), SAVE_AFTER);
  }
  // Resolves whether the text on screen is now a version: false while a conflict waits on the person, or on an error.
  function commit(): Promise<boolean> {
    if (committing.current) return committing.current.then(() => commit());
    const run = async () => {
      const e = editingNow.current;
      clearTimeout(idle.current);
      if (!e || !doc?.canEdit) return true;
      if (e.conflict && !e.conflict.rebased) return false;
      const edited = mine();
      if (edited === e.stored || edited === e.normalised) {
        forgetDraft(documentId);
        setStatus('saved');
        return true;
      }
      setStatus('saving');
      try {
        const plan = planSave(e.stored, e.normalised ?? e.stored, edited, t('autoNote'));
        let base = e.base;
        for (const step of plan) base = (privateNotes
          ? await note<Doc>(teamPath, { action: 'update', documentId, baseVersion: base, text: step.text, note: step.note })
          : await api<Doc>(`${path}/versions`, { body: { baseVersion: base, text: step.text, note: step.note } })).currentVersion;
        const saved = { base, stored: edited, normalised: edited, conflict: undefined, restored: false };
        setEditing((now) => (now ? { ...now, ...saved } : now));
        if (editingNow.current) editingNow.current = { ...editingNow.current, ...saved };
        forgetDraft(documentId);
        setStatus(mine() === edited ? 'saved' : 'dirty');
        void reload();
        void onTreeChanged();
        return true;
      } catch (error) {
        setStatus('dirty');
        if (error instanceof ApiError && error.code === 'knowledge_stale') {
          try {
            const latest = privateNotes ? await note<Doc>(teamPath, { action: 'read', documentId }) : await api<Doc>(path);
            setEditing((now) => (now ? { ...now, conflict: { current: latest, mine: edited, rebased: false } } : now));
            setShowConflict(false);
          } catch (again) {
            toast.error(word(again));
          }
        } else {
          toast.error(word(error));
        }
        return false;
      }
    };
    committing.current = run().finally(() => {
      committing.current = null;
    });
    return committing.current;
  }
  // Hiding the tab saves, and Ctrl+S saves at once.
  useEffect(() => {
    if (!editing || !doc?.canEdit) return;
    const hidden = () => {
      if (document.visibilityState === 'hidden') void commit();
    };
    const keys = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 's' || !(event.metaKey || event.ctrlKey) || event.altKey) return;
      event.preventDefault();
      void commit();
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('keydown', keys);
    };
  });
  useEffect(() => () => {
    clearTimeout(idle.current);
    clearTimeout(drafting.current);
  }, []);
  // While this tab holds a change it has not saved (a conflict waiting on the person, say), it keeps its draft fresh,
  // so another tab never takes it for one a closed tab left behind (lib/knowledge-drafts.ts, LIVE_FOR).
  useEffect(() => {
    if (!editing || !doc?.canEdit) return;
    const beat = setInterval(() => {
      if (dirty()) writeDraft();
    }, DRAFT_BEAT);
    return () => clearInterval(beat);
  });

  // Properties changed in place: the front matter the next version carries.
  function setProperty(change: Partial<Properties>) {
    const e = editingNow.current;
    if (!e) return;
    const now = readProperties(e.frontMatter);
    if (!now) return;
    const frontMatter = writeProperties(e.frontMatter, { ...now, ...change });
    editingNow.current = { ...e, frontMatter };
    setEditing((was) => (was ? { ...was, frontMatter } : was));
    changed();
  }

  // Gives up this tab's change after a conflict: its draft goes, and the page opens the current version.
  async function discardMine() {
    if (!(await confirmAction(t('discardMineConfirm'), { destructive: true }))) return;
    forgetDraft(documentId);
    clearTimeout(idle.current);
    clearTimeout(drafting.current);
    await reload();
    setStatus('saved');
    setShowConflict(false);
    setEditing(null);
  }

  // The title, renamed where it stands. A hidden opening heading that repeated it is renamed with it, as part of the
  // next version.
  async function rename(title: string) {
    const next = title.trim();
    if (!doc || !next || next === doc.title) return;
    try {
      if (privateNotes) await note(teamPath, { action: 'rename', documentId, title: next });
      else await api(path, { method: 'PATCH', body: { title: next } });
      if (editingNow.current?.lead) {
        const lead = editingNow.current.lead.replace(/^(\s*#[ \t]+).*/, `$1${next}`);
        setEditing((now) => (now ? { ...now, lead } : now));
        editingNow.current = { ...editingNow.current, lead };
        changed();
      }
      await Promise.all([reload(), onTreeChanged()]);
    } catch (error) {
      toast.error(word(error));
    }
  }

  // A reader's change, sent as a proposal with their note; an editor's is saved by `commit` instead.
  async function propose(text: string) {
    if (!editing || !doc) return;
    const edited = mine();
    setSaving(true);
    try {
      if (edited === editing.stored) {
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
          const latest = privateNotes ? await note<Doc>(teamPath, { action: 'read', documentId }) : await api<Doc>(path);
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
    const next = { ...editing, base: latest.version, stored: latest.text, normalised: undefined, conflict: { ...editing.conflict, rebased: true } };
    setEditing(next);
    if (doc?.canEdit) {
      editingNow.current = next;
      void commit();
    }
  }

  async function cancel() {
    if (dirty() && !(await confirmAction(t('discardConfirm'), { destructive: true }))) return;
    setEditing(null);
    setShowConflict(false);
    void reload();
  }

  async function act(run: () => Promise<unknown>, success: string, undo?: () => Promise<unknown>) {
    setBusy(true);
    try {
      await run();
      toast.success(success, undo ? { action: { label: t('undo'), onClick: () => void undo().catch(error => toast.error(word(error))) } } : undefined);
    } catch (error) {
      toast.error(word(error));
    } finally {
      setBusy(false);
    }
  }

  async function restore(n: number) {
    if (!doc || !(await confirmAction(t('restoreConfirm', { n })))) return;
    if (editingNow.current && (!(await commit()) || dirty())) return;
    await act(async () => {
      if (privateNotes) await note(teamPath, { action: 'restore', documentId, version: n, baseVersion: doc.currentVersion });
      else await api(`${path}/versions/${n}/restore`, { method: 'POST' });
      await Promise.all([reload(), onTreeChanged()]);
      setEditing(null);
      setParams({ history: '' }, { replace: true });
    }, t('restored', { n }));
  }

  async function remove(archive = false) {
    if (privateNotes && dirty() && !(await commit())) return;
    if (!doc || !archive && !(await confirmAction(t('deleteConfirm', { title: doc.title }), { destructive: true, action: t('delete') }))) return;
    await act(async () => {
      if (privateNotes) await note(teamPath, { action: 'archive', documentId });
      else await api(`${path}/${archive ? 'archive' : 'permanent'}${archive ? '' : '?revision=' + encodeURIComponent(doc.revision)}`, { method: archive ? 'POST' : 'DELETE' });
      await onTreeChanged();
      void navigate(page);
    }, t(archive ? 'archived' : 'deleted', { title: doc.title }), archive ? async () => {
      if (privateNotes) await note(teamPath, { action: 'unarchive', documentId });
      else await api(`${teamPath}/deleted/${encodeURIComponent(doc.id)}/restore`, { method: 'POST' });
      await onTreeChanged();
    } : undefined);
  }

  // An archived document whose folder is gone goes back where its editor chooses, in the archive's list.
  async function restoreArchived() {
    if (!doc) return;
    const home = tree.spaces.find((s) => s.id === doc.spaceId);
    if (doc.folderId && !home?.folders.some((f) => f.id === doc.folderId)) {
      void navigate(`${page}/deleted#knowledge-deleted-${doc.id}`);
      return;
    }
    await act(async () => {
      if (privateNotes) await note(teamPath, { action: 'unarchive', documentId });
      else await api(`${teamPath}/deleted/${encodeURIComponent(doc.id)}/restore`, { method: 'POST' });
      await Promise.all([reload(), onTreeChanged()]);
    }, archiveWords('restored', { title: doc.title }));
  }

  async function deleteArchived() {
    if (!doc || !(await confirmAction(archiveWords('purgeConfirm', { title: doc.title }), { destructive: true, action: archiveWords('purge') }))) return;
    await act(async () => {
      await api(`${teamPath}/deleted/${encodeURIComponent(doc.id)}?revision=${encodeURIComponent(doc.revision)}`, { method: 'DELETE' });
      await onTreeChanged();
      void navigate(page);
    }, archiveWords('purged', { title: doc.title }));
  }

  const latest = doc?.versions.find((v) => v.number === doc.version);
  const reading = current && !error && !compare && !doc.archived && (!editing || editing.base === doc.version);
  const article = useDocumentMention(documentId, !privateNotes && reading ? latest?.createdAt : undefined);
  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return <p role="alert" className="px-5 py-6 text-sm text-muted-foreground md:px-7">{gone ? t('unavailable') : word(error)}</p>;
  }
  if (!doc) return <p className="px-5 py-6 text-sm text-muted-foreground md:px-7">{t('loading')}</p>;

  const space = where?.space;
  const folders = space ? folderPaths(space) : [];
  const folder = folders.find((f) => f.id === doc.folderId);
  const viewing = (next: Record<string, string>) => setParams(next);
  const compareVersion = (n?: number) => {
    const next = new URLSearchParams(params);
    if (n) next.set('compare', String(n));
    else next.delete('compare');
    setParams(next);
  };
  // The page's icon and cover, as the text on screen has them, and what an editor changes them with.
  const top = (editing ? readProperties(editing.frontMatter) : properties) ?? NO_PROPERTIES;
  const ours = !!editing && doc.canEdit;
  const source: DocumentSubject = { type: 'document', id: doc.id, version: doc.version };
  const collaborate = (type: 'ask' | 'loop' | 'explain' | 'example', selection?: Quote | null) => {
    if (editing && (status !== 'saved' || editing.base !== doc.version || dirty())) return toast.error(collaboration('save'));
    if (selection === null) return toast.error(collaboration('lost'));
    if (selection && selection.quote.length > 500) return toast.error(collaboration('shorten'));
    const subject = selection ? { ...source, quote: selection.quote, anchor: selection.anchor } : source;
    window.getSelection()?.removeAllRanges();
    setQuote(null);
    if (type === 'loop') return startLoop(subject);
    ask(subject, type === 'ask' ? undefined : questions(`${type}Prompt`));
  };
  const look = coverLook(top.cover, (name) => (files.has(name) && isImageName(name) ? attachmentUrl(team.id, documentId, name) : null));
  const coverEdit = { cover: top.cover, onCover: (cover: string) => setProperty({ cover }), onUpload: (file: File) => void coverUpload.attach([file], false), uploading: coverUpload.busy };

  return (
    // A width container, so a cover spans the whole page while the title stays in the column (page-top.tsx).
    <article ref={article} className="@container flex min-w-0 flex-1 flex-col [--shell-top:65px] md:[--shell-top:0px]">
      <AttachmentPicker picker={picker} onFiles={(chosen) => void attach(chosen, false)} />
      <header ref={measureHeader} className="sticky top-[var(--shell-top)] z-20 flex items-center gap-1 border-b bg-background/95 px-2 py-2.5 whitespace-nowrap backdrop-blur @lg:gap-2 @lg:px-4">
        {space && (
          <>
            <Link to={privateNotes ? page : `${page}/spaces/${space.id}`} title={space.name} aria-label={space.name} className="flex max-w-1/5 shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
              <ArrowLeft className="size-4 shrink-0" aria-hidden />
              <span className="hidden truncate @2xl:block">{space.name}</span>
            </Link>
            <span className="hidden h-5 w-px shrink-0 bg-border @2xl:block" aria-hidden />
          </>
        )}
        <h1 className="flex min-w-0 flex-1 items-center gap-1 px-1 text-base">
          {!!folder?.path.length && (
            <span className="hidden max-w-1/3 shrink-0 items-center gap-1 text-muted-foreground @3xl:flex">
              <span className="truncate">{folder.path.join(' › ')}</span>
              <ChevronRight className="size-3.5" aria-hidden />
            </span>
          )}
          <span title={doc.title} className="truncate font-semibold">{doc.title}</span>{doc.archived && <ArchivedBadge />}
        </h1>
        {editing && !doc.canEdit ? (
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" disabled={saving} onClick={cancel}>{t('cancel')}</Button>
            <Button size="sm" disabled={saving || (editing.conflict && !editing.conflict.rebased)} onClick={() => setAsking('note')}>
              {t('propose')}
            </Button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1 @max-lg:[&>button]:px-2">
            {editing && (
              <>
                {status === 'dirty' && !(editing.conflict && !editing.conflict.rebased) ? (
                  // Unsaved: the status is the way to save now rather than wait for the text to rest, and shows the keys that do it.
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mr-1"
                    onClick={() => void commit()}
                    title={t('saveNow', { keys: SAVE_KEYS })}
                    aria-keyshortcuts="Control+S Meta+S"
                  >
                    {t('save')}
                    <kbd className="hidden rounded border border-foreground/25 px-1 font-sans text-[11px] leading-4 text-muted-foreground @lg:inline" aria-hidden>{SAVE_KEYS}</kbd>
                  </Button>
                ) : (
                  <span role="status" className={cn('mr-1 text-xs text-muted-foreground', status === 'saved' && '@max-lg:sr-only')}>
                    {editing.conflict && !editing.conflict.rebased ? t('statusConflict') : t(status === 'saving' ? 'statusSaving' : 'statusSaved')}
                  </span>
                )}
              </>
            )}
            {!doc.archived && !editing && current && (
              <Button size="sm" className="mr-1" onClick={() => edit(doc)} title={t('editKey')} aria-keyshortcuts="E">
                <Pencil className="size-4" aria-hidden />
                {t('edit')}
              </Button>
            )}
              {privateNotes && <Button size="sm" variant="ghost" onClick={() => setRail(rail ? null : 'details')}>{historyWords('title')}</Button>}
              {!privateNotes && <Actions label={askLabel} archived={doc.archived} act={collaborate} open={!!rail} toggle={() => setRail(rail ? null : 'details')} />}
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
                      { label: t('move'), icon: <FolderInput className="size-4" aria-hidden />, onSelect: () => setAsking('move') },
                      { label: t('archive'), icon: <Archive className="size-4" aria-hidden />, onSelect: () => void remove(true) },
                      ...(privateNotes ? [] : [{ label: t('delete'), icon: <Trash2 className="size-4" aria-hidden />, onSelect: () => void remove(), destructive: true }]),
                    ]
                  : []),
              ]}
            />
          </div>
        )}
      </header>

      <div className="flex min-w-0 flex-1 flex-col @3xl:flex-row">
      <div className="@container min-w-0 flex-1">
      {/* Keep the editor and its undo stack mounted; only the content column changes. */}
      <div className={cn(PAGE_COLUMN, 'gap-4')}>
      {compare > 0 && (
        <div className="flex flex-col gap-4">
          <button type="button" onClick={() => compareVersion()} className="flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            {t('backToDocument')}
          </button>
          <CompareView privateBase={privateBase} documentId={documentId} path={path} n={compare} />
        </div>
      )}
      <div className={compare ? 'hidden' : 'contents'}>
        <PageTop
          icon={top.icon}
          editable={ours && !privateNotes}
          look={look}
          onIcon={(icon) => setProperty({ icon })}
          {...coverEdit}
        >
          <TitleField title={doc.title} editable={ours} onRename={(title) => void rename(title)} />
        </PageTop>
      {/* PageTop's cover extends into the column's top padding; keep notices below it. */}
      {doc.archived && <ArchivedNotice busy={busy}
        onRestore={doc.canRestore ? () => void restoreArchived() : undefined}
        onDelete={doc.canRestore ? () => void deleteArchived() : undefined} />}
      {pending.length > 0 && <PendingNotice page={page} me={me} pending={pending} />}
      {mention && <MentionNotice mention={mention} />}
      {!editing && properties && <PropertiesRow members={team.members} properties={properties} />}
      {editing && !doc.canEdit && <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">{t('readerEditing')}</p>}
      {editing && (
        <PropertiesForm
          members={privateNotes ? [] : team.members}
          properties={readProperties(editing.frontMatter)}
          onChange={(next) => setProperty(next)}
        />
      )}
      {editing?.conflict && (
        <div role="alert" className="flex flex-col gap-2 border-l-2 border-signal py-0.5 pl-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <p className="mr-2 min-w-0 text-muted-foreground">
            {editing.conflict.rebased
              ? t('rebased', { n: editing.conflict.current.version })
              : t('stale', { n: editing.conflict.current.version, name: personName(editing.conflict.current.versions.find((v) => v.number === editing.conflict?.current.version)?.author ?? { id: '', name: null, handle: '', image: null }) })}
          </p>
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setShowConflict(!showConflict)}>{showConflict ? t('hideDifference') : t('showDifference')}</Button>
            {!editing.conflict.rebased && <Button size="sm" variant="ghost" className="h-7 px-2 text-foreground" onClick={rebase}>{t('rebase', { n: editing.conflict.current.version })}</Button>}
            {doc.canEdit && !editing.conflict.rebased && <Button size="sm" variant="danger" className="h-7 px-2" onClick={() => void discardMine()}>{t('discardMine')}</Button>}
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => void navigator.clipboard.writeText(mine()).then(() => toast.success(t('copiedText')))}>{t('copyMine')}</Button>
          </div>
          {showConflict && (
            <KnowledgeDiff before={editing.conflict.current.text} after={mine()} beforeLabel={t('theirs', { n: editing.conflict.current.version })} afterLabel={t('yours')} />
          )}
        </div>
      )}

      {!editing && version > 0 && version !== doc.currentVersion && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
          <span className="min-w-0 flex-auto basis-56">{t('oldVersion', { n: version, current: doc.currentVersion })}</span>
          {version >= 2 && <Button size="sm" variant="ghost" onClick={() => compareVersion(version)}>{t('compare')}</Button>}
          {doc.canEdit && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void restore(version)}>{t('restore')}</Button>}
          <Link to={`${page}/${doc.id}`} className="text-sm underline underline-offset-4">{t('toCurrent')}</Link>
        </div>
      )}

        <DocumentBody rail={rail} headings={outline} version={doc.version}>
        {/* Reading, a heading offers a link to itself; editing, the block handle's menu does instead. */}
        <div
          className="relative min-w-0"
          onMouseOver={(e) => {
            preview.over(e.target as Element);
            if (!editing) anchors.over(e.target as Element, e.currentTarget);
          }}
          onMouseOut={(e) => {
            if ((e.target as Element).closest('a[data-wikilink]')) preview.out();
          }}
          onMouseLeave={() => {
            anchors.leave();
            preview.out();
          }}
        >
        {preview.card}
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
          onFiles={!privateNotes && editing ? (dropped, pasted) => void attach(dropped, pasted) : undefined}
          onAttach={!privateNotes && editing ? () => picker.current?.click() : undefined}
          artifact={artifact}
          onArtifact={!privateNotes && editing ? () => setPickingArtifact(true) : undefined}
          members={privateNotes ? [] : members}
          member={member}
          sourceOffset={doc.text.length - body.length}
          savedBody={body}
          passage={cited?.version === doc.version && cited.anchor && cited.quote ? { anchor: cited.anchor, quote: cited.quote } : undefined}
          onPlaced={setPlaced}
          onQuote={privateNotes || editing ? undefined : setQuote}
          selectionActions={!privateNotes && ours ? ({ selection }) => <Actions label={askLabel} compact act={type => collaborate(type, selection())} /> : undefined}
          onChange={editing && doc.canEdit ? changed : undefined}
          documents={documents}
          headings={headingsOfTitle}
          linkFor={linkFor}
          onCopyHeading={(id) => void navigator.clipboard.writeText(`${window.location.origin}${page}/${doc.id}#${encodeURIComponent(id)}`).then(() => toast.success(t('sectionCopied')))}
          onNavigate={(href) => void navigate(href)}
          label={editing ? editing.label : doc.title}
          onReady={(normalisedBody) => {
            // Only the stored text has a normalisation to record; after a conflict the editor holds the person's own.
            setEditing((e) => (e && !e.conflict && !e.restored ? { ...e, normalised: e.frontMatter + e.lead + normalisedBody } : e));
            // A draft restored from this browser is the person's unsaved change: it is saved like one.
            if (editingNow.current?.restored && !editingNow.current.conflict) changed();
          }}
          className={editing ? 'min-h-[40vh]' : undefined}
        />
        </div>
        </DocumentBody>
      {!compare && quote && !editing && !doc.archived && <Actions label={askLabel} selected={quote} act={type => collaborate(type, quote)} />}
      {pickingArtifact && (
        <ArtifactPicker
          teamId={team.id}
          onClose={() => setPickingArtifact(false)}
          onPick={(id, as) => {
            setPickingArtifact(false);
            editor.current?.insert(`${ARTIFACT_EMBED}${id}${as === 'preview' ? `|${PREVIEW}` : ''}`, as !== 'link');
          }}
        />
      )}
          {!privateNotes && <DocumentAttachments teamId={team.id} documentId={documentId} files={files} linked={linked} editing={!!editing} />}
      {!editing && <Backlinks tree={tree} page={page} links={doc.backlinks} />}
      </div>
      {attachDialog}
      {coverUpload.dialog}

      {asking === 'note' && editing && (
        <SaveDialog busy={saving} onClose={() => setAsking(null)} onSave={(text) => void propose(text)} />
      )}
      {asking === 'move' && (
        <MoveDialog
          folders={folders}
          from={doc.folderId}
          onClose={() => setAsking(null)}
          submit={async (folderId) => {
            if (privateNotes) await note(teamPath, { action: 'move', documentId, folderId });
            else await api(path, { method: 'PATCH', body: { folderId } });
            await Promise.all([reload(), onTreeChanged()]);
          }}
        />
      )}
      </div>
      </div>
      {privateNotes && rail && <aside className="w-full p-4 @3xl:w-80">
        <HistoryList doc={doc} busy={busy || !!editing && status !== 'saved'}
          onView={n => viewing(n === doc.currentVersion ? { history: '' } : { version: String(n), history: '' })}
          onCompare={compareVersion} onRestore={n => void restore(n)} />
      </aside>}
      {!privateNotes && rail && <DocumentRail tab={rail} change={setRail} close={() => setRail(null)} list={list} placed={placed}
        source={source} onStart={() => collaborate('loop')} archived={doc.archived}>
        <h2 className="font-medium">{doc.title}</h2>
        {space && <Link className="hover:underline" to={`${page}/spaces/${space.id}`}>{[space.name, ...(folder?.path ?? [])].join(' / ')}</Link>}
        {latest && <>
          <span>{collaboration('updatedBy', { name: personName(latest.author) })}</span>
          <span className="text-xs text-muted-foreground">{t('versionLine', { n: latest.number, at: format.relativeTime(new Date(latest.createdAt), new Date()) })}</span>
        </>}
        {doc.versions.filter(v => v.number === 1).map(v => <span key={v.number}>{collaboration('createdBy', { name: personName(v.author) })}</span>)}
        <HistoryList doc={doc} busy={busy || !!editing && status !== 'saved'}
          onView={n => viewing(n === doc.currentVersion ? { history: '' } : { version: String(n), history: '' })}
          onCompare={compareVersion} onRestore={n => void restore(n)} />
      </DocumentRail>}
      </div>
    </article>
  );
}

/** The document's title above its text, as large as a page's: an editor renames it in place, on Enter or leaving it. */
function TitleField({ title, editable, onRename }: { title: string; editable: boolean; onRename: (title: string) => void }) {
  const t = useTranslations('team.knowledge.document');
  const [draft, setDraft] = useState(title);
  const [was, setWas] = useState(title);
  if (title !== was) {
    setWas(title);
    setDraft(title);
  }
  const heading = 'w-full text-3xl font-bold tracking-tight [overflow-wrap:anywhere]';
  if (!editable) return <h2 className={heading}>{title}</h2>;
  return (
    <input
      value={draft}
      maxLength={120}
      aria-label={t('titleLabel')}
      placeholder={t('titlePlaceholder')}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (draft.trim() ? onRename(draft) : setDraft(title))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(title);
          e.currentTarget.blur();
        }
      }}
      className={cn(heading, 'rounded-md bg-transparent outline-none placeholder:text-muted-foreground/60')}
    />
  );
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
      <span className="shrink-0 text-brand">{toDecide.length > 0 ? t('reviewChanges') : t('pendingOpen')}</span>
    </Link>
  );
}

/** A mention belongs to this document, so its notice and anchor live here rather than in a global sidebar entry. */
function MentionNotice({ mention }: { mention: Schemas['KnowledgeFound'] }) {
  const t = useTranslations('team.knowledge.document');
  return (
    <div className="flex items-center gap-3 rounded-lg border px-4 py-3 text-sm">
      <AtSign className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">{t('mentionNotice')}</span>
      {mention.heading && <a href={`#${encodeURIComponent(headingSlug(mention.heading))}`} className="shrink-0 text-brand hover:underline">{t('mentionOpen')}</a>}
    </div>
  );
}

/** Asks for the save's one-line note; a reader's save says it becomes a proposal. */
function SaveDialog({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (note: string) => void }) {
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
            <DialogTitle>{t('proposeTitle')}</DialogTitle>
            <DialogDescription>{t('proposeNote')}</DialogDescription>
          </DialogHeader>
          <Field id="knowledge-note" label={t('noteLabel')} hint={t('noteHint')}>
            <Input id="knowledge-note" value={text} maxLength={200} autoFocus onChange={(e) => setText(e.target.value)} placeholder={t('notePlaceholder')} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{t('cancel')}</Button>
            <Button type="submit" disabled={busy}>{t('propose')}</Button>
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
          <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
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

// The title and actions can wrap independently of the viewport width.
function measureHeader(header: HTMLElement | null) {
  if (!header) return;
  const observer = new ResizeObserver(() => {
    header.parentElement?.style.setProperty('--body-top', `calc(var(--shell-top) + ${header.offsetHeight}px)`);
  });
  observer.observe(header);
  return () => observer.disconnect();
}
