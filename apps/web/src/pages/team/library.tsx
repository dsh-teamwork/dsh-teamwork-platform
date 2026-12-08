/**
 * Presets, plugins, skills and MCP servers (`/teams/{teamId}/presets`, `?tab=plugins`, `?tab=skills` or `?tab=mcp`): everything the team shares for DSH,
 * in one list for every member (docs/tech/team-assistant.md, "Member-owned assets"). A row says on how many of the
 * reader's computers the item is, and opens its details beside the list. Nothing is installed from here: a computer
 * has only what was installed on it (ADR 0098), from that computer's settings in My DSH (./my-dsh.tsx) or its Teamwork
 * panel in DSH, so the details link each of the reader's computers to its settings. An admin's recommendation is a
 * label; it installs nothing.
 *
 * It is the same page for an admin: what they create here is theirs to share, as a member's is. Recommending,
 * withdrawing others' items and the team's own are Team management's (./assets.tsx, ADR 0077).
 */

import { installedVersion, installsOf, isOutdated, isRecommended } from '@dsh-teamwork/shared';
import { ArrowRight, Check, Download, FileText, Laptop, Plus, Puzzle, Server, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useFormatter, useNow, useTranslations } from 'use-intl';

import { AssetAuthor } from '@/components/asset-author';
import { Failure } from '@/components/page';
import { PresetAvatar } from '@/components/preset-avatar';
import { PageHeader, twinOf } from '@/components/team/console-shell';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, type ConfigOf, type Schemas, type Team, type TeamConfig } from '@/lib/api';
import { diffResource } from '@/lib/config-diff';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { downloadPreset, McpDialog, PluginDialog, PresetDialog, SkillDialog } from './library-upload';
import { useOwnDsh } from './connect-dsh';
import { useTeam } from './layout';
import { blankDraft, presetDraft, PresetEditor, Tools, type Draft } from './presets';

export type Preset = ConfigOf<'preset'>;
export type Plugin = ConfigOf<'plugin'>;
export type Skill = ConfigOf<'skill'>;
export type Mcp = ConfigOf<'mcp'>;
export type Item = Preset | Plugin | Skill | Mcp;
/** Each kind's tab and the `?tab=` that names it; presets are the page without one. */
export const TABS: { kind: Item['kind']; tab: string | null; label: 'presets' | 'plugins' | 'skills' | 'mcp' }[] = [
  { kind: 'preset', tab: null, label: 'presets' },
  { kind: 'plugin', tab: 'plugins', label: 'plugins' },
  { kind: 'skill', tab: 'skills', label: 'skills' },
  { kind: 'mcp', tab: 'mcp', label: 'mcp' },
];
export const kindOf = (tab: string | null): Item['kind'] => TABS.find((k) => k.tab === tab)?.kind ?? 'preset';
export const tabOf = (kind: Item['kind']) => TABS.find((k) => k.kind === kind)?.tab ?? null;
export type Catalogue = Omit<Schemas['Catalogue'], 'archived'> & { archived: TeamConfig[] };
type Filter = 'all' | 'onDsh' | 'mine';
type Host = Schemas['RelayHost'];

export function TeamLibraryPage() {
  const { team, me } = useTeam();
  const t = useTranslations('team.library');
  const tp = useTranslations('team.presets');
  const word = useTeamError();
  const configs = useApi<TeamConfig[]>(`teams/${team.id}/configs`);
  const catalogue = useApi<Catalogue>(`teams/${team.id}/catalogue`);
  // The starter set is the server's, in the reader's language; a failure only hides the templates.
  const starter = useApi<Schemas['StarterItem'][]>(`teams/${team.id}/starter`);
  const dsh = useOwnDsh();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<{ draft: Draft; preset?: Preset; template?: string; imported?: boolean } | null>(null);
  const [uploading, setUploading] = useState<{ kind: Item['kind']; target?: Item } | null>(null);
  const reload = () => Promise.all([configs.reload(), catalogue.reload()]);
  const { pending, run } = useMutation(reload);
  const setParam = (key: string, value: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });

  if (!configs.data) return configs.error ? <Failure message={word(configs.error)} /> : null;
  if (!catalogue.data) return catalogue.error ? <Failure message={word(catalogue.error)} /> : null;
  const c = catalogue.data;
  const kind = kindOf(params.get('tab'));
  const live = configs.data;
  const items = [...live, ...c.archived.filter((a) => !live.some((l) => l.id === a.id))].filter((i): i is Item => i.kind !== 'model');
  const plugins = live.filter((i): i is Plugin => i.kind === 'plugin');
  const brought = live.filter((i): i is Skill | Mcp => (i.kind === 'skill' || i.kind === 'mcp') && !i.assetArchived);
  const base = `/teams/${team.id}`;

  const author = (item: Item) => authorOf(item, team, me, t);
  const hosts = dsh.hosts ?? [];

  const q = query.trim().toLocaleLowerCase();
  const shown = items.filter((item) => {
    if (item.kind !== kind) return false;
    const installed = installsOf(item, c.installs).length > 0;
    // A withdrawn item stays in view for whoever still has it and its author.
    if (item.assetArchived && !installed && item.assetOwnerId !== me) return false;
    if (filter === 'onDsh' && !installed) return false;
    if (filter === 'mine' && item.assetOwnerId !== me) return false;
    return matches(item, q, author(item));
  });
  const recommended = shown.filter((i) => isRecommended(i));
  const others = shown.filter((i) => !isRecommended(i)).sort((a, b) => (c.users[b.id] ?? 0) - (c.users[a.id] ?? 0));
  const open = items.find((i) => i.id === params.get('item'));

  // A template is copied as the reader reads it, and is theirs from then on.
  const fromTemplate = (template: Schemas['StarterItem'], blank = blankDraft()): Draft => ({
    ...blank,
    name: template.name,
    avatar: template.data.avatar ?? blank.avatar,
    description: template.data.description ?? '',
    outputDescription: template.data.outputDescription ?? '',
    systemPrompt: template.data.systemPrompt ?? '',
    required: [...(template.data.requiredTools ?? [])],
    optional: [...(template.data.optionalTools ?? [])],
    readOnly: template.data.sandbox === 'read-only',
  });
  // What anyone creates here, an admin included, is theirs to share; the team's own are made in Team management.
  const create = (draft: Draft, template?: string) => setEditing({ draft, template });

  const row = (item: Item) => (
    <Row
      key={item.id}
      item={item}
      users={c.users[item.id] ?? 0}
      installs={installsOf(item, c.installs)}
      mine={item.assetOwnerId === me}
      hosts={hosts}
      onOpen={() => setParam('item', item.id)}
    />
  );

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        action={
          <div className="flex flex-wrap gap-2">
            {kind === 'preset' ? (
              <>
                <Button variant="outline" onClick={() => setUploading({ kind: 'preset' })}>
                  <Upload />
                  {t('importPreset')}
                </Button>
                <Button onClick={() => create(blankDraft())}>
                  <Plus />
                  {t('newPreset')}
                </Button>
              </>
            ) : (
              <Button onClick={() => setUploading({ kind })}>
                <Upload />
                {t(kind === 'plugin' ? 'uploadPlugin' : kind === 'skill' ? 'publishSkill' : 'publishMcp')}
              </Button>
            )}
          </div>
        }
      />
      {/* The admin's own actions on what everyone gets are a page of Team management, not this one. */}
      {team.role === 'admin' && (
        <p className="text-sm text-muted-foreground">
          {t('manageHint')}{' '}
          <Link to={`${base}/assets${tabOf(kind) ? `?tab=${tabOf(kind)}` : ''}`} className="text-foreground underline underline-offset-4">
            {t('manageLink')}
          </Link>
        </p>
      )}
      {/* Until one of the reader's computers signs in, none of this reaches them: say where it shows up, and how. */}
      {dsh.hosts && !dsh.computer && (
        <Link to={`${base}/home`} className="flex items-center gap-3 rounded-lg border bg-muted px-4 py-3 text-sm hover:bg-accent">
          <Laptop className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1">{t('connect')}</span>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      )}

      <div role="tablist" aria-label={t('title')} className="flex gap-5 border-b">
        {TABS.map((k) => (
          <button
            key={k.kind}
            type="button"
            role="tab"
            aria-selected={kind === k.kind}
            onClick={() => {
              setFilter('all');
              setParam('tab', k.tab);
            }}
            className={cn('-mb-px border-b-2 py-2 text-sm', kind === k.kind ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
          >
            {t(k.label)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-xs" aria-label={t('search')} placeholder={t('search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <div role="group" aria-label={t('filter')} className="flex flex-wrap gap-2">
          {(['all', 'onDsh', 'mine'] as const).map((f) => (
            <Button key={f} size="sm" variant={filter === f ? 'secondary' : 'outline'} aria-pressed={filter === f} onClick={() => setFilter(f)} className="rounded-full">
              {t(`filters.${f}`)}
            </Button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg border px-4 py-8 text-center text-sm text-muted-foreground">{t(q || filter !== 'all' ? 'noResults' : 'empty')}</p>
      ) : (
        <>
          {recommended.length > 0 && <Group title={t('groups.recommended')} hint={t('groups.recommendedHint')}>{recommended.map(row)}</Group>}
          {others.length > 0 && <Group title={t('groups.shared')} hint={t('groups.sharedHint')}>{others.map(row)}</Group>}
        </>
      )}

      {kind === 'preset' && filter === 'all' && !q && starter.data && starter.data.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-base font-semibold">{tp('templatesTitle')}</h2>
            <p className="text-sm text-muted-foreground">{tp('templatesHint')}</p>
          </div>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {starter.data.map((template) => (
              <li key={template.id} className="flex flex-col gap-3 rounded-lg border border-dashed bg-card p-4">
                <div className="flex items-start gap-3">
                  <PresetAvatar avatar={template.data.avatar} name={template.name} className="size-10" />
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground">{template.area}</span>
                    <h3 className="font-semibold">{template.name}</h3>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">{template.persona}</p>
                <Tools required={template.data.requiredTools ?? []} optional={template.data.optionalTools ?? []} />
                <Button size="sm" variant="outline" className="mt-auto self-start" onClick={() => create(fromTemplate(template), template.name)}>
                  <Plus />
                  {tp('useTemplate')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {open && (
        <Details
          key={open.id}
          item={open}
          teamId={team.id}
          catalogue={c}
          mine={open.assetOwnerId === me}
          author={author(open)}
          items={items}
          hosts={hosts}
          pending={pending}
          run={run}
          close={() => setParam('item', null)}
          // Only the author edits here, and what they share is a published preset or an uploaded plugin.
          edit={() => {
            if (open.kind === 'preset') setEditing({ draft: presetDraft(open), preset: open });
            else setUploading({ kind: open.kind, target: open });
          }}
          upload={() => setUploading({ kind: open.kind, target: open })}
        />
      )}
      {editing && (
        <PresetEditor
          teamId={team.id}
          memberAsset
          reload={reload}
          initial={editing.draft}
          preset={editing.preset}
          template={editing.template}
          imported={editing.imported}
          plugins={plugins}
          brought={brought}
          onClose={() => setEditing(null)}
        />
      )}
      {uploading?.kind === 'plugin' && (
        <PluginDialog
          teamId={team.id}
          configs={live.filter((i) => i.assetOwnerId === me)}
          initialTarget={uploading.target?.id}
          reload={reload}
          onClose={() => setUploading(null)}
        />
      )}
      {uploading?.kind === 'skill' && (
        <SkillDialog
          teamId={team.id}
          configs={live.filter((i) => i.assetOwnerId === me)}
          initialTarget={uploading.target?.id}
          memberAsset
          reload={reload}
          onClose={() => setUploading(null)}
        />
      )}
      {uploading?.kind === 'mcp' && (
        <McpDialog
          teamId={team.id}
          configs={live.filter((i) => i.assetOwnerId === me)}
          initialTarget={uploading.target?.id}
          memberAsset
          reload={reload}
          onClose={() => setUploading(null)}
        />
      )}
      {uploading?.kind === 'preset' && (
        <PresetDialog
          target={uploading.target?.kind === 'preset' ? uploading.target : undefined}
          onClose={() => setUploading(null)}
          onImport={draft => {
            const target = uploading.target?.kind === 'preset' ? uploading.target : undefined;
            setUploading(null);
            setEditing({ draft, preset: target, imported: true });
          }}
        />
      )}
    </>
  );
}

/** Who shares an item, as a list names them: the team, the reader, a member, or someone who has left. */
export function authorOf(item: Item, team: Team, me: string, t: ReturnType<typeof useTranslations<'team.library'>>): string {
  if (!item.assetOwnerId) return t('team');
  if (item.assetOwnerId === me) return t('me');
  const member = team.members.find((m) => m.userId === item.assetOwnerId);
  return member ? personName(member) : t('formerMember');
}

/** Whether an item answers a search, by its name, its description and its author. */
export function matches(item: Item, q: string, author: string): boolean {
  const description = item.kind === 'plugin' ? item.data.description ?? '' : item.data.description;
  return !q || `${item.name} ${description} ${author}`.toLocaleLowerCase().includes(q);
}

export function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold">{title}</span>
        <span className="text-muted-foreground">{hint}</span>
      </p>
      <ul className="overflow-hidden rounded-lg border">{children}</ul>
    </section>
  );
}

export function ItemIcon({ item, className }: { item: Item; className?: string }) {
  const Icon = item.kind === 'skill' ? FileText : item.kind === 'mcp' ? Server : Puzzle;
  return item.kind === 'preset' ? (
    <PresetAvatar avatar={item.data.avatar} name={item.name} className={className ?? 'size-9'} />
  ) : (
    <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground', className)}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

export function Tags({ mine, recommended, withdrawn }: { mine: boolean; recommended: boolean; withdrawn: boolean }) {
  const t = useTranslations('team.library.tags');
  return (
    <>
      {/* Navy says "this is the team's" (docs/design.md). */}
      {recommended && <span className="rounded bg-brand/10 px-1.5 text-xs font-medium text-brand dark:text-foreground">{t('recommended')}</span>}
      {mine && <span className="rounded bg-secondary px-1.5 text-xs font-medium">{t('mine')}</span>}
      {withdrawn && <span className="rounded border px-1.5 text-xs text-muted-foreground">{t('withdrawn')}</span>}
    </>
  );
}

/** What a plugin, skill or MCP server is under its team name: the npm package, the folder DSH and OpenCode know the skill by, or the server's name and address. */
export function Identity({ item }: { item: Item }) {
  if (item.kind === 'preset') return null;
  const identity = item.kind === 'plugin' ? `${item.data.package}@${item.data.version}` : item.kind === 'skill' ? item.data.name : `${item.data.serverName} · ${item.data.url}`;
  return <span className="truncate font-mono text-xs text-muted-foreground">{identity}</span>;
}

/** One preset, plugin or skill: what it is, who shares it and how many use it, and on the right, on how many of the reader's computers it is. */
function Row(props: { item: Item; users: number; installs: Schemas['Install'][]; mine: boolean; hosts: Host[]; onOpen: () => void }) {
  const { item, installs } = props;
  const { team, me } = useTeam();
  const t = useTranslations('team.library');
  const format = useFormatter();
  const now = useNow();
  const description = item.data.description;
  // Removing a computer deletes its installs, so every install is on one of the reader's computers.
  const on = installs;
  return (
    <li className="flex flex-col gap-2 border-t px-4 py-3 first:border-t-0 sm:flex-row sm:items-center sm:gap-4">
      <button type="button" onClick={props.onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <ItemIcon item={item} />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
            {item.name}
            {/* Its group already says whether the team recommends it. */}
            <Tags mine={props.mine} recommended={false} withdrawn={!!item.assetArchived} />
          </span>
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
            <AssetAuthor item={item} team={team} me={me} />
            <span aria-hidden>·</span><span className="tabular-nums">v{item.version}</span>
            <span aria-hidden>·</span><span>{t('users', { count: props.users })}</span>
          </span>
          <Identity item={item} />
          {description && <span className="truncate text-xs text-muted-foreground">{description}</span>}
        </span>
      </button>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pl-12 sm:pl-0">
        {on.some((i) => isOutdated(item, i)) ? (
          <span className="text-xs text-warning">{t('state.update', { version: item.version })}</span>
        ) : on.length > 0 ? (
          <span className="flex items-center gap-1 text-xs text-success">
            <Check className="size-3.5" aria-hidden />
            {t('state.onSome', { on: on.length, all: Math.max(props.hosts.length, on.length) })}
          </span>
        ) : item.assetArchived ? null : (
          <Button size="sm" variant="outline" onClick={props.onOpen}>
            {t('install')}
          </Button>
        )}
        <time dateTime={item.updatedAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(item.updatedAt), now)}</time>
      </div>
    </li>
  );
}

/** One item in full, beside the list: what it needs, the reader's computers that have it, its author's actions, and its versions. */
function Details(props: {
  item: Item;
  teamId: string;
  catalogue: Catalogue;
  mine: boolean;
  author: string;
  items: Item[];
  hosts: Host[];
  pending: boolean;
  run: (action: () => Promise<unknown>, success?: string) => Promise<boolean>;
  close: () => void;
  edit: () => void;
  upload: () => void;
}) {
  const { item, catalogue, pending } = props;
  const t = useTranslations('team.library');
  const recommended = isRecommended(item);
  const installs = installsOf(item, catalogue.installs);
  const [confirm, setConfirm] = useState(false);

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && props.close()}>
      {/* Focus starts on the panel itself, so no action looks chosen before the reader picks one; Tab reaches them all. */}
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        className="top-0 right-0 left-auto h-dvh max-h-dvh w-full max-w-md translate-x-0 translate-y-0 gap-5 rounded-none border-y-0 border-r-0 outline-none sm:rounded-l-xl"
      >
        <DialogHeader>
          <DialogTitle className="flex items-start gap-3">
            <ItemIcon item={item} className="size-11" />
            <span className="flex min-w-0 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-1.5 break-words">
                {item.name}
                <Tags mine={props.mine} recommended={recommended} withdrawn={!!item.assetArchived} />
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {props.author} · v{item.version} · {t('users', { count: catalogue.users[item.id] ?? 0 })}
              </span>
            </span>
          </DialogTitle>
          <DialogDescription>{item.data.description || (item.kind === 'plugin' ? `${item.data.package}@${item.data.version}` : '')}</DialogDescription>
        </DialogHeader>

        {item.kind === 'preset' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => downloadPreset(item)}>
              <Download />
              {t('export')}
            </Button>
          </div>
        )}
        {item.assetArchived && <p className="text-sm text-muted-foreground">{t('withdrawnNotice')}</p>}
        {recommended && <p className="text-sm text-muted-foreground">{t('recommendedNotice', { version: item.recommendedVersion ?? 0 })}</p>}

        <Needs item={item} items={props.items} installs={catalogue.installs} />

        {item.builtin !== 'team-assistant' && (!item.assetArchived || installs.length > 0) && (
          <Computers item={item} teamId={props.teamId} hosts={props.hosts} installs={installs} />
        )}

        {props.mine && !item.assetArchived && (
          <Panel title={t('author.title')}>
            <p className="text-sm text-muted-foreground">{t(recommended ? 'author.recommended' : 'author.body', { count: catalogue.users[item.id] ?? 0, version: item.recommendedVersion ?? 0 })}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={pending} onClick={props.edit}>
                {t(item.kind === 'preset' ? 'author.edit' : 'author.upload')}
              </Button>
              {item.kind === 'preset' && (
                <Button variant="ghost" size="sm" disabled={pending} onClick={props.upload}>
                  {t('author.import')}
                </Button>
              )}
              <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirm(true)}>
                {t('withdraw')}
              </Button>
            </div>
          </Panel>
        )}

        {confirm && (
          <Confirm
            message={t('withdrawConfirm', { name: item.name })}
            action={t('withdraw')}
            pending={pending}
            cancel={() => setConfirm(false)}
            confirm={async () => {
              if (await props.run(() => api(`teams/${props.teamId}/configs/${item.id}`, { method: 'DELETE' }), t('withdrawn'))) props.close();
            }}
          />
        )}

        {item.assetOwnerId && <Versions item={item} names={new Map(props.items.map((i) => [i.id, i.name]))} teamId={props.teamId} />}
      </DialogContent>
    </Dialog>
  );
}

/** Asks before an item leaves the list: what will happen, and the action, in the destructive colour. */
export function Confirm({ message, action, pending, cancel, confirm }: { message: string; action: string; pending: boolean; cancel: () => void; confirm: () => void }) {
  const t = useTranslations('team.library');
  return (
    <section aria-label={action} className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <p>{message}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={pending} onClick={cancel}>
          {t('cancel')}
        </Button>
        <Button variant="destructive" size="sm" disabled={pending} onClick={confirm}>
          {action}
        </Button>
      </div>
    </section>
  );
}

export function Panel({ title, team = false, children }: { title: string; team?: boolean; children: ReactNode }) {
  return (
    <section className={cn('flex flex-col gap-2.5 rounded-lg border p-3', team && 'border-brand/40')}>
      <h3 className={cn('text-sm font-semibold', team && 'text-brand dark:text-foreground')}>{title}</h3>
      {children}
    </section>
  );
}

/** What the item asks of the reader's DSH: its tools, and the plugins it depends on and whether they have them. */
export function Needs({ item, items, installs }: { item: Item; items: Item[]; installs: Schemas['Install'][] }) {
  const t = useTranslations('team.library.needs');
  const rows: [string, ReactNode][] = [];
  if (item.kind === 'preset') {
    rows.push([t('tools'), item.data.requiredTools.length || item.data.optionalTools.length ? <Tools required={item.data.requiredTools} optional={item.data.optionalTools} /> : t('none')]);
    const brings = (refs: { configId: string; version: number }[]) =>
      refs.length
        ? refs.map((ref) => {
            const brought = items.find((i) => i.id === ref.configId);
            return (
              <span key={ref.configId} className="mr-3 inline-flex items-center gap-1.5">
                {brought?.name ?? t('pluginMissing')}
                <span className="text-xs text-muted-foreground tabular-nums">v{ref.version}</span>
              </span>
            );
          })
        : t('none');
    rows.push([
      t('plugins'),
      item.data.pluginDependencies.length
        ? item.data.pluginDependencies.map((dependency) => {
            const plugin = items.find((i): i is Plugin => i.id === dependency.pluginConfigId && i.kind === 'plugin');
            const on = plugin && installsOf(plugin, installs).length > 0;
            return (
              <span key={dependency.pluginConfigId} className="mr-3 inline-flex items-center gap-1.5">
                {plugin?.name ?? t('pluginMissing')}
                <span className={cn('text-xs', on ? 'text-success' : 'text-warning')}>{t(on ? 'added' : 'notAdded')}</span>
              </span>
            );
          })
        : t('none'),
    ]);
    if (item.data.skills?.length) rows.push([t('skills'), brings(item.data.skills)]);
    if (item.data.mcpServers?.length) rows.push([t('mcpServers'), brings(item.data.mcpServers)]);
    if (item.data.sandbox === 'read-only') rows.push([t('sandbox'), t('readOnly')]);
  } else if (item.kind === 'mcp') {
    rows.push([t('serverName'), <span className="font-mono text-xs [overflow-wrap:anywhere]">{item.data.serverName}</span>]);
    rows.push([t('url'), <span className="font-mono text-xs [overflow-wrap:anywhere]">{item.data.url}</span>]);
    rows.push([
      t('credentials'),
      item.data.credentials.length
        ? item.data.credentials.map((c) => (
            <span key={c.ref} className="block">
              {c.label} <code className="text-xs text-muted-foreground">{c.ref}</code>
            </span>
          ))
        : t('none'),
    ]);
  } else if (item.kind === 'skill') {
    rows.push([t('skillName'), <span className="font-mono text-xs [overflow-wrap:anywhere]">{item.data.name}</span>]);
    rows.push([
      t('files'),
      <details>
        <summary className="cursor-pointer">{t('fileCount', { count: item.data.files.length })}</summary>
        <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted p-2 font-mono text-xs">{item.data.files.join('\n')}</pre>
      </details>,
    ]);
  } else {
    const usedBy = items.filter((i): i is Preset => i.kind === 'preset' && i.data.pluginDependencies.some((d) => d.pluginConfigId === item.id));
    rows.push([t('package'), <span className="font-mono text-xs [overflow-wrap:anywhere]">{`${item.data.package}@${item.data.version}`}</span>]);
    rows.push([t('provides'), item.data.providesTools.length ? <Tools required={item.data.providesTools} optional={[]} /> : t('none')]);
    rows.push([t('usedBy'), usedBy.length ? usedBy.map((p) => p.name).join(t('separator')) : t('unused')]);
  }
  return (
    <Panel title={t('title')}>
      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/**
 * The reader's computers and how each has the item: following its latest version, pinned to one, or not at all. A
 * computer installs and removes it itself, so each links to its settings in My DSH, where an online computer this
 * browser is paired with does it; the Teamwork panel in its DSH does the same.
 */
function Computers({ item, teamId, hosts, installs }: { item: Item; teamId: string; hosts: Host[]; installs: Schemas['Install'][] }) {
  const t = useTranslations('team.library.computers');
  return (
    <Panel title={t('title')}>
      <p className="text-xs text-muted-foreground">{t(hosts.length ? 'hint' : 'none')}</p>
      <ul className="flex flex-col empty:hidden">
        {hosts.map((host) => {
          const install = installs.find((i) => i.hostId === host.id);
          const twin = twinOf(hosts, host);
          return (
            <li key={host.id} className="flex items-center gap-2.5 border-t py-2 text-sm first:border-t-0">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">
                  {host.name}
                  {twin && <span className="ml-1 text-muted-foreground">{twin}</span>}
                </span>
                <span className={cn('text-xs', install ? 'text-success' : 'text-muted-foreground')}>
                  {!install
                    ? t('notInstalled')
                    : install.mode === 'pinned'
                      ? t(isOutdated(item, install) ? 'pinnedBehind' : 'pinned', { version: installedVersion(item, install), latest: item.version })
                      : t('latest')}
                  {' · '}
                  {t(host.online ? 'online' : 'offline')}
                </span>
              </span>
              <Button asChild size="sm" variant="outline">
                <Link to={`/teams/${teamId}/my-dsh/${host.id}/settings`}>{t(install ? 'manage' : 'install')}</Link>
              </Button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** A member's item version by version, newest first: each opens to its contents. */
function Versions({ item, names, teamId }: { item: Item; names: ReadonlyMap<string, string>; teamId: string }) {
  const t = useTranslations('team.library.versions');
  const format = useFormatter();
  const history = useApi<Schemas['ConfigRevision'][]>(`teams/${teamId}/history?configId=${item.id}`);
  const [shown, setShown] = useState<number | null>(null);
  const rows = (history.data ?? []).filter((r) => r.kind === item.kind);
  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="font-semibold">
        {t('title')} <span className="font-normal text-muted-foreground">{t('count', { count: item.version })}</span>
      </summary>
      {!history.data ? (
        <p role="status" className="mt-2 text-muted-foreground">{t(history.error ? 'unavailable' : 'loading')}</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 border-t py-2 first:border-t-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium tabular-nums">v{r.version}</span>
                <span className="text-xs text-muted-foreground">{format.dateTime(new Date(r.createdAt), { dateStyle: 'medium' })}</span>
                {r.version === item.recommendedVersion && <span className="rounded bg-brand/10 px-1.5 text-xs font-medium text-brand dark:text-foreground">{t('recommended')}</span>}
                <span className="ml-auto flex gap-1">
                  <Button size="sm" variant="ghost" aria-expanded={shown === r.version} onClick={() => setShown(shown === r.version ? null : r.version)}>
                    {t(shown === r.version ? 'hide' : 'show')}
                  </Button>
                </span>
              </div>
              {r.note && <p className="text-xs text-muted-foreground">{r.note}</p>}
              {shown === r.version && <VersionPreview config={{ ...item, version: r.version, name: r.name, data: r.data } as Item} names={names} />}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

/** What a member has no use for: the mark drawn beside the name, and where the package's or skill's archive is kept. */
const HIDDEN = new Set(['name', 'avatar', 'packageId', 'archiveId', 'sha256']);

/** A preset, plugin or skill version in full, each field as the history shows it (lib/config-diff.ts reads the values). */
function VersionPreview({ config, names }: { config: Item; names: ReadonlyMap<string, string> }) {
  const td = useTranslations('team.diff');
  const fields = diffResource(null, { name: config.name, data: config.data }, names).filter((f) => !HIDDEN.has(f.key));
  const label = (key: string) => (td.has(`fields.${key}`) ? td(`fields.${key}`) : key);
  const say = (value: string) => (value === 'true' ? td('yes') : value === 'false' ? td('no') : value);
  return (
    <dl className="rounded-md border text-xs">
      {fields.map((f) => (
        <div key={f.key} className="grid gap-1 border-t px-2.5 py-1.5 first:border-t-0 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-3">
          <dt className="text-muted-foreground">{label(f.key)}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]">
            {f.long ? <pre className="max-h-40 overflow-auto rounded bg-muted p-2 font-mono whitespace-pre-wrap">{f.after}</pre> : say(f.after)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
