/**
 * Team management's presets, plugins, skills and MCP servers (`/teams/{teamId}/assets`, `?tab=plugins`, `?tab=skills` or `?tab=mcp`), the admin's alone
 * (ADR 0077): what the team offers its members' DSH. Each row says whether the team recommends an item (and whether
 * the recommendation is behind its latest version) or it is withdrawn; opened, it is recommended, moved to a newer
 * version, stopped, withdrawn, or, for the team's own, edited and deleted. A recommendation is a label naming a
 * version: it installs nothing, since a computer has only what was installed on it (ADR 0096). The team's own presets
 * are made here, imported from a file or the starter set the server ships, its plugins pinned from npm and its skills
 * published from an archive; every publication is in the version history. What the reader has on
 * their own computers is the Workspace page (./library.tsx).
 */

import { isBehind, isRecommended } from '@dsh-teamwork/shared';
import { History, Package, Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useFormatter, useNow, useTranslations } from 'use-intl';

import { AssetAuthor } from '@/components/asset-author';
import { Failure } from '@/components/page';
import { PresetAvatar } from '@/components/preset-avatar';
import { PageHeader } from '@/components/team/console-shell';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, type Schemas, type TeamConfig } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

import { useTeam } from './layout';
import { authorOf, Confirm, Group, Identity, ItemIcon, kindOf, matches, Needs, Panel, TABS, Tags, type Catalogue, type Item, type Mcp, type Plugin, type Preset, type Skill } from './library';
import { McpDialog, PluginDialog, PresetDialog, SkillDialog } from './library-upload';
import { NpmPluginDialog } from './plugins';
import { blankDraft, presetDraft, PresetEditor, type Draft } from './presets';

type Filter = 'all' | 'behind' | 'team' | 'recommended' | 'shared' | 'withdrawn';
const FILTERS: Filter[] = ['all', 'behind', 'team', 'recommended', 'shared', 'withdrawn'];

export function TeamAssetsPage() {
  const { team, me } = useTeam();
  const t = useTranslations('team.assets');
  const tl = useTranslations('team.library');
  const word = useTeamError();
  const configs = useApi<TeamConfig[]>(`teams/${team.id}/configs`);
  const catalogue = useApi<Catalogue>(`teams/${team.id}/catalogue`);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<{ draft: Draft; preset?: Preset; imported?: boolean } | null>(null);
  const [uploading, setUploading] = useState<{ kind: Item['kind']; target?: Item } | null>(null);
  const [npm, setNpm] = useState<Plugin | true | null>(null);
  const [starter, setStarter] = useState(false);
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
  const author = (item: Item) => authorOf(item, team, me, tl);

  const passes = (item: Item, f: Filter) => {
    if (f === 'behind') return isBehind(item);
    if (f === 'team') return !item.assetOwnerId;
    if (f === 'recommended') return isRecommended(item);
    if (f === 'shared') return !!item.assetOwnerId && !item.assetArchived && !isRecommended(item);
    if (f === 'withdrawn') return !!item.assetArchived;
    return true;
  };
  const ofKind = items.filter((i) => i.kind === kind);
  const behind = ofKind.filter((i) => isBehind(i)).length;
  const q = query.trim().toLocaleLowerCase();
  const shown = ofKind.filter((item) => passes(item, filter) && matches(item, q, author(item)));
  // What waits on the admin first, then what the team recommends, then the team's own, then the rest by how many use it.
  const rank = (i: Item) => (isBehind(i) ? 0 : isRecommended(i) ? 1 : i.assetArchived ? 4 : !i.assetOwnerId ? 2 : 3);
  const sorted = [...shown].sort((a, b) => rank(a) - rank(b) || (c.users[b.id] ?? 0) - (c.users[a.id] ?? 0));
  const open = items.find((i) => i.id === params.get('item'));

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="ghost">
              <Link to={`/teams/${team.id}/history`}>
                <History />
                {t('history')}
              </Link>
            </Button>
            {kind === 'preset' ? (
              <>
                <Button variant="outline" onClick={() => setStarter(true)}>
                  <Package />
                  {t('starter.open')}
                </Button>
                <Button variant="outline" onClick={() => setUploading({ kind: 'preset' })}>
                  <Upload />
                  {t('importPreset')}
                </Button>
                <Button onClick={() => setEditing({ draft: blankDraft() })}>
                  <Plus />
                  {t('newPreset')}
                </Button>
              </>
            ) : kind === 'plugin' ? (
              <Button onClick={() => setNpm(true)}>
                <Plus />
                {t('addNpm')}
              </Button>
            ) : (
              <Button onClick={() => setUploading({ kind })}>
                <Upload />
                {tl(kind === 'skill' ? 'publishSkill' : 'publishMcp')}
              </Button>
            )}
          </div>
        }
      />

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
            {tl(k.label)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-xs" aria-label={tl('search')} placeholder={tl('search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <div role="group" aria-label={tl('filter')} className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Button key={f} size="sm" variant={filter === f ? 'secondary' : 'outline'} aria-pressed={filter === f} onClick={() => setFilter(f)} className="rounded-full">
              {t(`filters.${f}`)}
              {/* Amber, as a dot: recommendations waiting on this admin (docs/design.md, "Component rules"). */}
              {f === 'behind' && behind > 0 && <span className="size-1.5 rounded-full bg-signal" role="img" aria-label={t('waiting', { count: behind })} />}
            </Button>
          ))}
        </div>
      </div>

      {sorted.length === 0 ? (
        <p className="rounded-lg border px-4 py-8 text-center text-sm text-muted-foreground">{tl(q || filter !== 'all' ? 'noResults' : 'empty')}</p>
      ) : (
        <Group title={t(`filters.${filter}`)} hint={t('hint')}>
          {sorted.map((item) => (
            <Row key={item.id} item={item} users={c.users[item.id] ?? 0} onOpen={() => setParam('item', item.id)} />
          ))}
        </Group>
      )}

      {open && (
        <Details
          key={open.id}
          item={open}
          teamId={team.id}
          catalogue={c}
          author={author(open)}
          items={items}
          pending={pending}
          run={run}
          close={() => setParam('item', null)}
          edit={() => {
            if (open.kind === 'preset') setEditing({ draft: presetDraft(open), preset: open });
            else if (open.kind === 'skill' || open.kind === 'mcp') setUploading({ kind: open.kind, target: open });
            else if (open.data.packageId) setUploading({ kind: 'plugin', target: open });
            else setNpm(open);
          }}
        />
      )}
      {editing && (
        <PresetEditor
          teamId={team.id}
          memberAsset={false}
          reload={reload}
          initial={editing.draft}
          preset={editing.preset}
          imported={editing.imported}
          plugins={plugins}
          brought={brought}
          onClose={() => setEditing(null)}
        />
      )}
      {uploading?.kind === 'plugin' && (
        <PluginDialog teamId={team.id} configs={live.filter((i) => !i.assetOwnerId)} initialTarget={uploading.target?.id} reload={reload} onClose={() => setUploading(null)} />
      )}
      {uploading?.kind === 'skill' && (
        <SkillDialog
          teamId={team.id}
          configs={live.filter((i) => !i.assetOwnerId)}
          initialTarget={uploading.target?.id}
          memberAsset={false}
          reload={reload}
          onClose={() => setUploading(null)}
        />
      )}
      {uploading?.kind === 'mcp' && (
        <McpDialog
          teamId={team.id}
          configs={live.filter((i) => !i.assetOwnerId)}
          initialTarget={uploading.target?.id}
          memberAsset={false}
          reload={reload}
          onClose={() => setUploading(null)}
        />
      )}
      {uploading?.kind === 'preset' && (
        <PresetDialog
          onClose={() => setUploading(null)}
          onImport={(draft) => {
            setUploading(null);
            setEditing({ draft, imported: true });
          }}
        />
      )}
      {starter && <StarterDialog teamId={team.id} presets={live.filter((i): i is Preset => i.kind === 'preset')} reload={reload} onClose={() => setStarter(false)} />}
      {npm && <NpmPluginDialog teamId={team.id} reload={reload} plugin={npm === true ? undefined : npm} onClose={() => setNpm(null)} />}
    </>
  );
}

/**
 * The starter set (`GET /teams/{teamId}/starter`): presets the server ships, in the admin's language. Importing one
 * publishes it as the team's own at version 1, as a new preset would be, and may recommend that version at once;
 * an import is the same POST as any preset, so the history records it. A name is unique in a team, so one whose name
 * a team preset already has shows as imported, and one a member's preset holds as taken.
 */
function StarterDialog({ teamId, presets, reload, onClose }: { teamId: string; presets: Preset[]; reload: () => Promise<unknown>; onClose: () => void }) {
  const t = useTranslations('team.assets.starter');
  const word = useTeamError();
  const starter = useApi<Schemas['StarterItem'][]>(`teams/${teamId}/starter`);
  const { pending, run } = useMutation(reload);
  const importItem = (item: Schemas['StarterItem'], recommend: boolean) =>
    run(async () => {
      const created = await api<TeamConfig>(`teams/${teamId}/configs`, { method: 'POST', body: { memberAsset: false, kind: item.kind, name: item.name, data: item.data } });
      // A failed recommendation leaves the import in place; the reload shows it, and its row can recommend it.
      if (recommend) await api(`teams/${teamId}/recommendations/${created.id}`, { method: 'PUT', body: { version: created.version } });
    }, t(recommend ? 'recommendedToast' : 'importedToast', { name: item.name }));

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('hint')}</DialogDescription>
        </DialogHeader>
        {!starter.data ? (
          starter.error ? <p className="text-sm text-destructive">{word(starter.error)}</p> : null
        ) : (
          <ul className="flex flex-col">
            {starter.data.map((item) => {
              const held = presets.find((p) => p.name === item.name);
              return (
                <li key={item.id} className="flex flex-col gap-3 border-t py-3 first:border-t-0 sm:flex-row sm:items-start">
                  <PresetAvatar avatar={item.data.avatar} name={item.name} className="size-10 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-xs font-medium text-muted-foreground">{item.area}</span>
                    <span className="text-sm font-medium">{item.name}</span>
                    <span className="text-sm text-muted-foreground">{item.persona}</span>
                  </span>
                  {held ? (
                    <span className="shrink-0 text-xs text-muted-foreground">{t(held.assetOwnerId ? 'taken' : 'imported')}</span>
                  ) : (
                    <span className="flex shrink-0 flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => void importItem(item, false)}>
                        {t('import')}
                      </Button>
                      <Button size="sm" disabled={pending} onClick={() => void importItem(item, true)}>
                        {t('importRecommend')}
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One preset or plugin as the team has it: what it is, who shares it and how many use it, and what the team does with it. */
function Row({ item, users, onOpen }: { item: Item; users: number; onOpen: () => void }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.assets');
  const tl = useTranslations('team.library');
  const format = useFormatter();
  const now = useNow();
  const description = item.data.description;
  return (
    <li className="border-t first:border-t-0">
      <button type="button" onClick={onOpen} className="flex w-full flex-col gap-2 px-4 py-3 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex-row sm:items-center sm:gap-4">
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <ItemIcon item={item} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
              {item.name}
              <Tags mine={false} recommended={isRecommended(item)} withdrawn={!!item.assetArchived} />
            </span>
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
              <AssetAuthor item={item} team={team} me={me} />
              <span aria-hidden>·</span><span className="tabular-nums">v{item.version}</span>
              <span aria-hidden>·</span><span>{tl('users', { count: users })}</span>
            </span>
            <Identity item={item} />
            {description && <span className="truncate text-xs text-muted-foreground">{description}</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 pl-12 text-xs sm:pl-0">
          {isBehind(item) ? (
            <>
              <span className="size-1.5 rounded-full bg-signal" aria-hidden />
              <span>{t('state.behind', { latest: item.version, version: item.recommendedVersion ?? 0 })}</span>
            </>
          ) : (
            <span className="text-muted-foreground">
              {item.assetArchived
                ? tl('tags.withdrawn')
                : isRecommended(item)
                  ? t('state.recommended', { version: item.recommendedVersion ?? 0 })
                  : t('state.notRecommended')}
            </span>
          )}
          <time dateTime={item.updatedAt} className="shrink-0 text-muted-foreground">{format.relativeTime(new Date(item.updatedAt), now)}</time>
        </span>
      </button>
    </li>
  );
}

/** One item in full, beside the list: what it needs, and what the team does with it. */
function Details(props: {
  item: Item;
  teamId: string;
  catalogue: Catalogue;
  author: string;
  items: Item[];
  pending: boolean;
  run: (action: () => Promise<unknown>, success?: string) => Promise<boolean>;
  close: () => void;
  edit: () => void;
}) {
  const { item, catalogue, pending } = props;
  const t = useTranslations('team.assets');
  const tl = useTranslations('team.library');
  const name = item.name;
  const recommended = isRecommended(item) ? item.recommendedVersion ?? 0 : 0;
  const [confirm, setConfirm] = useState<'withdraw' | 'delete' | null>(null);
  const path = `teams/${props.teamId}`;
  const recommend = (version: number, message: string) =>
    props.run(() => api(`${path}/recommendations/${item.id}`, { method: 'PUT', body: { version } }), message);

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
                {name}
                <Tags mine={false} recommended={recommended > 0} withdrawn={!!item.assetArchived} />
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {props.author} · v{item.version} · {tl('users', { count: catalogue.users[item.id] ?? 0 })}
              </span>
            </span>
          </DialogTitle>
          <DialogDescription>{item.data.description || (item.kind === 'plugin' ? `${item.data.package}@${item.data.version}` : '')}</DialogDescription>
        </DialogHeader>

        <Panel title={t('manage.title')} team>
          {item.assetArchived ? (
            <p className="text-sm text-muted-foreground">{tl('withdrawnNotice')}</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {recommended ? t('manage.recommended', { version: recommended }) : t('manage.notRecommended')}
              </p>
              {isBehind(item) && (
                // Amber, as a line: this recommendation waits on the admin (docs/design.md, "Component rules").
                <p className="border-l-[3px] border-signal bg-muted px-3 py-2 text-sm">
                  {t('manage.behind', { author: props.author, latest: item.version, version: recommended })}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {(!recommended || isBehind(item)) && (
                  <Button size="sm" disabled={pending} onClick={() => void recommend(item.version, t('manage.recommendedToast', { version: item.version }))}>
                    {recommended ? t('manage.recommendVersion', { version: item.version }) : t('manage.recommend')}
                  </Button>
                )}
                {!!recommended && (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => void recommend(0, t('manage.unrecommendedToast'))}>
                    {t('manage.unrecommend')}
                  </Button>
                )}
                {item.assetOwnerId && (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirm('withdraw')}>
                    {tl('withdraw')}
                  </Button>
                )}
              </div>
            </>
          )}
          {!item.assetOwnerId && (
            <>
              <p className="text-sm text-muted-foreground">{t('manage.teamOwned')}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={pending} onClick={props.edit}>
                  {t('manage.edit')}
                </Button>
                <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirm('delete')}>
                  {t('manage.delete')}
                </Button>
              </div>
            </>
          )}
        </Panel>

        {confirm && (
          <Confirm
            message={confirm === 'withdraw' ? tl('withdrawConfirm', { name }) : t('manage.deleteConfirm', { name })}
            action={confirm === 'withdraw' ? tl('withdraw') : t('manage.delete')}
            pending={pending}
            cancel={() => setConfirm(null)}
            confirm={async () => {
              if (await props.run(() => api(`${path}/configs/${item.id}`, { method: 'DELETE' }), confirm === 'withdraw' ? tl('withdrawn') : t('manage.deleted'))) props.close();
            }}
          />
        )}

        <Needs item={item} items={props.items} installs={catalogue.installs} />
      </DialogContent>
    </Dialog>
  );
}
