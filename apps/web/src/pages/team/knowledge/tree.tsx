/**
 * The knowledge page's first column: the space open in the sidebar, or every
 * space the reader reads, each with its folders nested and its documents,
 * found by title; the proposals waiting on the reader; and, for an editor,
 * making and naming what is in a space, a new document from a template when a
 * space has a templates folder. Spaces themselves are listed and made from the
 * sidebar and the overview (./index.tsx).
 * The find box filters the tree by title and, a moment after typing stops,
 * lists the documents whose text holds the words; Mentions lists those that
 * name the reader; any folder opens as a table of its documents' properties.
 */

import { note } from './notes-api';
import { ChevronRight, FilePlus, FileText, Folder, FolderPlus, Lock, Pencil, Plus, Search, Settings, SlidersHorizontal, TextSearch, Trash2, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { Field } from '@/components/team/field';
import { Button } from '@/components/ui/button';
import { useTeamError } from '@/components/team/use-mutation';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api, type Schemas, type Team } from '@/lib/api';
import { useKnowledgeSearch } from '@/lib/knowledge-search';
import { PageIcon } from '@dsh-teamwork/knowledge-ui/page-icon';
import { fillTemplate, headingSlug, readableLine } from '@dsh-teamwork/shared/knowledge-format';
import { nestSpace, type FolderNode, type KnowledgeDocumentSummary, type KnowledgeSpace, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { cn, personName } from '@/lib/utils';

import { ActionMenu, NameDialog } from './shared';
import type { DocumentDots, KnowledgeSignal } from './attention';

export function DocumentSignal({ level }: { level: KnowledgeSignal | undefined }) {
  const t = useTranslations('team.knowledge');
  if (!level) return null;
  const label = t(level === 'action' ? 'attention' : level);
  return <span role="img" title={label} aria-label={label} className={cn('shrink-0 rounded-full', level === 'action' ? 'size-1.5 bg-signal' : 'size-1 bg-muted-foreground/70')} />;
}

/** A round icon button in the column's header, as DSH's column draws its own. */
const columnButton = (active: boolean) => cn(
  'relative grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
  active && 'bg-accent text-foreground',
);

/** What a name dialog is open for. */
type Naming =
  | { kind: 'folder'; space: KnowledgeSpace; parentId: string }
  | { kind: 'document'; space: KnowledgeSpace; folderId: string }
  | { kind: 'renameFolder'; folder: Schemas['KnowledgeFolder'] };

export function KnowledgeTreePanel({ privateNotes = false, team, tree, error, reload, spaceId, openId, open, attention, deleted, deletedError }: {
  privateNotes?: boolean;
  team: Team;
  tree?: KnowledgeTree;
  error?: unknown;
  reload: () => Promise<unknown>;
  /** The space open in the sidebar, whose contents alone the tree shows; empty for every space. */
  spaceId: string;
  /** The open document. */
  openId: string;
  /** Which of the lists above the tree is open, if one is. */
  open: 'proposals' | 'mentions' | 'deleted' | '';
  /** Documents with a pending proposal or a mention for the reader. */
  attention: DocumentDots;
  /** The same recently-deleted answer shown by the page beside this tree. */
  deleted?: Schemas['KnowledgeDeleted'][];
  deletedError?: unknown;
}) {
  const t = useTranslations('team.knowledge');
  const tc = useTranslations('common');
  const word = useTeamError();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [finding, setFinding] = useState(false);
  const [naming, setNaming] = useState<Naming | null>(null);
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [spaceHistory, setSpaceHistory] = useState({ spaceId, lastSpaceId: spaceId });
  if (spaceHistory.spaceId !== spaceId) {
    // Adjust state during render, rather than lag one committed render behind the route.
    setSpaceHistory({ spaceId, lastSpaceId: spaceId || spaceHistory.lastSpaceId });
  }
  const base = `teams/${encodeURIComponent(team.id)}/knowledge`;
  const page = `/teams/${team.id}/knowledge${privateNotes ? '/my-notes' : ''}`;
  const searching = query.trim() !== '';
  // What the tree already shows by its title is not listed again.
  const sharedHits = useKnowledgeSearch(base, privateNotes || open === 'deleted' ? '' : query.trim());
  const privateHits = useTextSearch(base, privateNotes, !privateNotes || open === 'deleted' ? '' : query);
  const hits = privateNotes ? privateHits ?? undefined : sharedHits;
  const found = hits?.filter(f => !f.titleMatch);

  const toggle = (id: string) => setFolded((was) => {
    const next = new Set(was);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  async function deleteFolder(folder: Schemas['KnowledgeFolder']) {
    if (!(await confirmAction(t('folderDeleteConfirm', { name: folder.name }), { destructive: true }))) return;
    try {
      if (privateNotes) await note(base, { action: 'delete_folder', folderId: folder.id });
      else await api(`${base}/folders/${encodeURIComponent(folder.id)}`, { method: 'DELETE' });
      toast.success(t('folderDeleted', { name: folder.name }));
    } catch (error) {
      toast.error(word(error));
    }
    await reload();
  }

  const documentLink = (d: KnowledgeDocumentSummary, depth: number) => (
    <Link
      key={d.id}
      to={`${page}/${d.id}`}
      aria-current={d.id === openId ? 'page' : undefined}
      className={cn('flex items-center gap-2 rounded-md py-1.5 pr-2 text-sm', d.id === openId ? 'bg-accent font-medium' : 'hover:bg-accent/50')}
      style={{ paddingLeft: `${0.5 + depth * 0.875}rem` }}
    >
      <PageIcon icon={d.icon} small fallback={<FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />} />
      <span className="min-w-0 flex-1 truncate">{d.title}</span>
      <DocumentSignal level={attention.get(d.id)} />
    </Link>
  );

  const folder = (space: KnowledgeSpace, node: FolderNode, depth: number) => {
    const open = searching || !folded.has(node.folder.id);
    return (
      <div key={node.folder.id} className="flex flex-col">
        <div className="group flex items-center gap-1 rounded-md pr-1 hover:bg-accent/50" style={{ paddingLeft: `${0.25 + depth * 0.875}rem` }}>
          <button type="button" aria-expanded={open} onClick={() => toggle(node.folder.id)} className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left text-sm">
            <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} aria-hidden />
            <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{node.folder.name}</span>
          </button>
          <ActionMenu
            label={t('folderActions', { name: node.folder.name })}
            items={[
              ...(space.canEdit
                ? [
                    { label: t('newDocument'), icon: <FilePlus className="size-4" aria-hidden />, onSelect: () => setNaming({ kind: 'document', space, folderId: node.folder.id }) },
                    { label: t('newFolder'), icon: <FolderPlus className="size-4" aria-hidden />, onSelect: () => setNaming({ kind: 'folder', space, parentId: node.folder.id }) },
                    { label: t('rename'), icon: <Pencil className="size-4" aria-hidden />, onSelect: () => setNaming({ kind: 'renameFolder', folder: node.folder }) },
                    { label: t('deleteFolder'), icon: <Trash2 className="size-4" aria-hidden />, onSelect: () => void deleteFolder(node.folder), destructive: true },
                  ]
                : []),
            ]}
          />
        </div>
        {open && (
          <>
            {node.folders.map((child) => folder(space, child, depth + 1))}
            {node.documents.map((d) => documentLink(d, depth + 1))}
          </>
        )}
      </div>
    );
  };

  const deletedView = open === 'deleted';
  const current = tree?.spaces.find((sp) => sp.id === (spaceId || (deletedView ? spaceHistory.lastSpaceId : '')));
  const nested = (tree?.spaces ?? []).map((space) => nestSpace(space, deletedView ? '' : query));
  const icons = new Map((tree?.spaces ?? []).flatMap((space) => space.documents.map((document) => [document.id, document.icon] as const)));
  // One space while one is open; every space while finding, so a title in another space is found too.
  const shown = searching ? nested.filter((n) => n.documents.length > 0 || n.folders.length > 0) : spaceId ? nested.filter((n) => n.space.id === spaceId) : nested;
  const titleQuery = query.trim().toLocaleLowerCase();
  const deletedDocuments = deleted?.filter((d) => (!current || d.spaceId === current.id) && d.title.toLocaleLowerCase().includes(titleQuery));

  return (
    <aside className="flex flex-col gap-2 border-b px-3 py-4 md:sticky md:top-0 md:h-dvh md:w-[280px] md:shrink-0 md:border-r md:border-b-0">
      {/* Laid out as DSH's session column: the space's name and access, with settings beside it; then a new document
          and the list's row. Document rows carry their own proposal and mention attention dots. */}
      <div className="flex items-start gap-1 px-1">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h1 className="truncate text-lg font-semibold tracking-tight">
            {current ? <Link to={privateNotes ? page : `${page}/spaces/${current.id}`}>{current.name}</Link> : <Link to={page}>{t('title')}</Link>}
          </h1>
          {current && (
            <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              {current.reading === 'members' ? <Lock className="size-3 shrink-0" aria-hidden /> : <Users className="size-3 shrink-0" aria-hidden />}
              <span className="truncate">{t(privateNotes ? 'notes.private' : current.reading === 'members' ? 'overview.readMembers' : 'overview.readTeam')}</span>
            </p>
          )}
        </div>
        {(current && (privateNotes || current.canManage)) && (
          <button type="button" aria-label={t('spaceSettings')} title={t('spaceSettings')} onClick={() => void navigate(`${page}/spaces/${current.id}/settings`)} className={columnButton(false)}>
            <Settings className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {current?.canEdit && (
        <Button variant="outline" className="w-full" onClick={() => setNaming({ kind: 'document', space: current, folderId: '' })}>
          <Plus className="size-4" aria-hidden />
          {t('newDocument')}
        </Button>
      )}
      <div className="flex h-9 items-center gap-1 text-muted-foreground">
        {finding ? (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" aria-hidden />
            <Input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { setQuery(''); setFinding(false); } }}
              placeholder={t('find')}
              aria-label={t('find')}
              className="h-8 rounded-lg pr-8 pl-8 text-[13px]"
            />
            <button type="button" aria-label={t('clearFind')} title={t('clearFind')} onClick={() => { setQuery(''); setFinding(false); }}
              className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded-md hover:bg-accent hover:text-foreground">
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : (
          <>
            <span className="mr-auto truncate px-1 text-sm">{t(deletedView ? 'deleted.title' : 'documents')}</span>
            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={t('find')} title={t('find')} onClick={() => setFinding(true)}>
              <Search className="size-4" aria-hidden />
            </Button>
            <ActionMenu
              label={t('viewOptions')}
              className={deletedView ? 'w-auto gap-1 bg-brand/10 px-2 text-tool-selected' : undefined}
              icon={<><SlidersHorizontal className="size-4" aria-hidden />{deletedView && <span className="text-xs">1</span>}</>}
              items={[
                { label: t('documents'), heading: t('filterBy'), icon: <FileText className="size-4" aria-hidden />, checked: !deletedView, onSelect: () => void navigate(current && !privateNotes ? `${page}/spaces/${current.id}` : page) },
                ...((tree?.spaces.some((s) => s.canEdit) ?? false) ? [{ label: t('deleted.title'), icon: <Trash2 className="size-4" aria-hidden />, checked: deletedView, onSelect: () => void navigate(`${page}/deleted`) }] : []),
                ...(current?.canEdit ? [{ label: t('newFolder'), heading: t('spaceActions', { name: current.name }), icon: <FolderPlus className="size-4" aria-hidden />, onSelect: () => setNaming({ kind: 'folder', space: current, parentId: '' }) }] : []),
              ]}
            />
          </>
        )}
      </div>
      <nav aria-label={t('title')} className="scrollbar-quiet flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {deletedView ? (
          <section aria-label={t('deleted.title')} className="flex flex-col gap-0.5">
            {deletedError ? (
              <div className="flex items-center gap-2 px-2.5 text-sm">
                <p role="alert" className="min-w-0 flex-1 text-destructive">{word(deletedError)}</p>
                <Button type="button" size="sm" variant="ghost" onClick={() => void reload()}>{tc('retry')}</Button>
              </div>
            ) : !deleted ? (
              <p className="px-2.5 text-sm text-muted-foreground">{t('loading')}</p>
            ) : deletedDocuments?.length ? (
              deletedDocuments.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/50"
                  onClick={() => document.getElementById(`knowledge-deleted-${d.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{d.title}</span>
                </button>
              ))
            ) : (
              <p className="px-2.5 text-sm text-muted-foreground">{t('deleted.none')}</p>
            )}
          </section>
        ) : (
        <>
        {error ? <p className="px-2.5 text-sm text-destructive">{word(error)}</p> : null}
        {tree && tree.spaces.length === 0 && <p className="px-2.5 text-sm text-muted-foreground">{t(tree.canCreateSpace ? 'noSpacesAdmin' : 'noSpaces')}</p>}
        {searching && hits === null && <p role="alert" className="px-2.5 text-sm text-destructive">{t('home.searchFailed')}</p>}
        {searching && tree && shown.length === 0 && found?.length === 0 && <p className="px-2.5 text-sm text-muted-foreground">{t('noMatch')}</p>}
        {shown.map((node) => (
          <section key={node.space.id} className="flex flex-col gap-0.5">
            {shown.length > 1 && <div className="flex items-center gap-1 px-1">
              <h2 className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-xs font-medium text-muted-foreground">
                <span className="truncate">{node.space.name}</span>
                {node.space.reading === 'members' && <Lock className="size-3 shrink-0" aria-label={t('restricted')} />}
              </h2>
              <ActionMenu
                label={t('spaceActions', { name: node.space.name })}
                items={[
                  ...(node.space.canEdit
                    ? [
                        { label: t('newDocument'), icon: <FilePlus className="size-4" aria-hidden />, onSelect: () => setNaming({ kind: 'document', space: node.space, folderId: '' }) },
                        { label: t('newFolder'), icon: <FolderPlus className="size-4" aria-hidden />, onSelect: () => setNaming({ kind: 'folder', space: node.space, parentId: '' }) },
                        ...(node.space.canManage ? [{ label: t('spaceSettings'), icon: <Settings className="size-4" aria-hidden />, onSelect: () => void navigate(`${page}/spaces/${node.space.id}/settings`) }] : []),
                      ]
                    : []),
                ]}
              />
            </div>}
            {node.folders.map((f) => folder(node.space, f, 0))}
            {node.documents.map((d) => documentLink(d, 0))}
            {!searching && node.folders.length === 0 && node.documents.length === 0 && (
              <p className="px-2 py-1 text-sm text-muted-foreground">{t(node.space.canEdit ? 'emptySpaceEditor' : 'emptySpace')}</p>
            )}
          </section>
        ))}
        {searching && found && found.length > 0 && (
          <section className="flex flex-col gap-0.5" aria-label={t('inText')}>
            <h2 className="flex items-center gap-1.5 px-1 py-1 text-xs font-medium text-muted-foreground">
              <TextSearch className="size-3.5" aria-hidden />
              {t('inText')}
            </h2>
            {found.map((f) => (
              <Link
                key={f.id}
                to={`${page}/${f.id}${f.heading ? `#${encodeURIComponent(headingSlug(f.heading))}` : ''}`}
                className={cn('flex items-start gap-2 rounded-md px-2 py-1.5 text-sm', f.id === openId ? 'bg-accent' : 'hover:bg-accent/50')}
              >
                <span className="pt-0.5"><PageIcon icon={icons.get(f.id) ?? ''} small fallback={<FileText className="size-4 text-muted-foreground" aria-hidden />} /></span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-medium">{f.title}</span>
                  <span className="truncate text-xs text-muted-foreground">{[f.heading, t('home.version', { n: f.version })].filter(Boolean).join(' · ')}</span>
                  {f.snippet && <span className="line-clamp-2 text-xs text-muted-foreground">{readableLine(f.snippet, (id) => {
                    const member = team.members.find((m) => m.userId === id);
                    return member ? personName(member) : null;
                  })}</span>}
                </span>
              </Link>
            ))}
          </section>
        )}
        </>
        )}
      </nav>
      {naming?.kind === 'folder' && (
        <NameDialog
          title={t('newFolderTitle', { space: naming.space.name })}
          label={t('folderName')}
          max={80}
          action={t('create')}
          onClose={() => setNaming(null)}
          submit={async (name) => {
            if (privateNotes) await note(base, { action: 'new_folder', folderId: naming.parentId, title: name });
            else await api(`${base}/folders`, { body: { spaceId: naming.space.id, parentId: naming.parentId, name } });
            await reload();
          }}
        />
      )}
      {naming?.kind === 'renameFolder' && (
        <NameDialog
          title={t('renameFolderTitle')}
          label={t('folderName')}
          initial={naming.folder.name}
          max={80}
          action={t('rename')}
          onClose={() => setNaming(null)}
          submit={async (name) => {
            if (privateNotes) await note(base, { action: 'rename_folder', folderId: naming.folder.id, title: name });
            else await api(`${base}/folders/${encodeURIComponent(naming.folder.id)}`, { method: 'PATCH', body: { name } });
            await reload();
          }}
        />
      )}
      {naming?.kind === 'document' && (
        <NewDocumentDialog privateNotes={privateNotes}
          spaces={tree?.spaces ?? []}
          space={naming.space}
          onClose={() => setNaming(null)}
          submit={async (title, template) => {
            const text = template ? fillTemplate((await api<Schemas['KnowledgeDocument']>(`${base}/documents/${encodeURIComponent(template)}`)).text, title, new Date()) : `# ${title}\n`;
            const created = privateNotes ? await note<Schemas['KnowledgeDocument']>(base, { action: 'create', folderId: naming.folderId, title, text }) : await api<Schemas['KnowledgeDocument']>(`${base}/documents`, {
              body: { spaceId: naming.space.id, folderId: naming.folderId, title, text },
            });
            await reload();
            // A new document opens ready to write in, as every document does for its editors.
            void navigate(`${page}/${created.id}`);
          }}
        />
      )}
    </aside>
  );
}

/**
 * Names a new document, and, when any space the reader sees has a templates
 * folder, which of its documents to start from: the new space's own first,
 * then the others', by space.
 */
export function NewDocumentDialog({ spaces, space, submit, onClose, privateNotes = false }: {
  privateNotes?: boolean;
  spaces: KnowledgeSpace[];
  space: KnowledgeSpace;
  submit: (title: string, template: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const t = useTranslations('team.knowledge');
  const [template, setTemplate] = useState('');
  const templates = privateNotes ? [] : [space, ...spaces.filter((s) => s.id !== space.id)]
    .filter((s) => s.templatesFolderId)
    .flatMap((s) => s.documents.filter((d) => d.folderId === s.templatesFolderId).map((d) => ({ value: d.id, label: s.id === space.id ? d.title : `${s.name} / ${d.title}` })));
  return (
    <NameDialog
      title={t('newDocumentTitle', { space: space.name })}
      description={t(privateNotes ? 'newPrivateNote' : 'newDocumentNote')}
      label={t('documentTitle')}
      max={120}
      action={t('create')}
      onClose={onClose}
      submit={(title) => submit(title, template)}
    >
      {templates.length > 0 && (
        <Field id="knowledge-template" label={t('template')} hint={t('templateHint')}>
          <Select id="knowledge-template" label={t('template')} value={template} options={[{ value: '', label: t('blank') }, ...templates]} change={setTemplate} className="w-full" />
        </Field>
      )}
    </NameDialog>
  );
}

/**
 * The documents whose text holds the query, asked a moment after typing
 * stops, or null while there is no answer for the query as it is.
 */
function useTextSearch(base: string, privateNotes: boolean, query: string): Schemas['KnowledgeFound'][] | null {
  const q = query.trim();
  const [found, setFound] = useState<{ q: string; results: Schemas['KnowledgeFound'][] } | null>(null);
  useEffect(() => {
    if (!q) return;
    let live = true;
    const timer = setTimeout(() => {
      (privateNotes
        ? note<Schemas['KnowledgeFound'][]>(base, { action: 'search', query: q }).then(results => ({ results }))
        : api<{ results: Schemas['KnowledgeFound'][] }>(`${base}/search?q=${encodeURIComponent(q)}`)).then(
        (r) => live && setFound({ q, results: r.results }),
        () => live && setFound({ q, results: [] }),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [base, privateNotes, q]);
  return found && found.q === q ? found.results : null;
}
