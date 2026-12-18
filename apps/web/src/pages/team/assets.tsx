/**
 * Team management's catalogue, one page per kind in this order: plugins (`/teams/{teamId}/plugins`), skills (`…/skills`) and MCP servers (`…/mcp`), the admin's alone (ADR 0077). Each lists every item of
 * its kind, the team's own and every member's, and says whether the team recommends it (and whether the
 * recommendation is behind its latest version) or it is withdrawn; opened, an item is recommended, moved to a newer
 * version, stopped, withdrawn, or, for the team's own, edited and deleted. A recommendation is a label naming a
 * version: it installs nothing, since a computer has only what its member installed on it from DSH (ADR 0098). The
 * team's own plugins are pinned from npm, its skills published from an archive and its MCP servers from a form; every publication is in the version
 * history. Members share theirs from DSH's Teamwork panel or the Teamwork CLI.
 */

import { isBehind, isRecommended } from '@dsh-teamwork/shared';
import { History, MoreHorizontal, Plus, Upload } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useLayoutEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useFormatter, useNow, useTranslations } from 'use-intl';

import { AssetAuthor } from '@/components/asset-author';
import { Failure } from '@/components/page';
import { PageHeader } from '@/components/team/console-shell';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, type TeamConfig } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApi } from '@/lib/use-api';

import { useTeam } from './layout';
import { authorOf, Confirm, Group, identityOf, ItemIcon, matches, Needs, Panel, Tags, Versions, type Catalogue, type Item, type Plugin } from './catalogue';
import { McpDialog, PluginDialog, SkillDialog } from './library-upload';
import { NpmPluginDialog } from './plugins';

type Filter = 'all' | 'behind' | 'team' | 'recommended' | 'shared' | 'withdrawn';
const FILTERS: Filter[] = ['all', 'behind', 'team', 'recommended', 'shared', 'withdrawn'];
/** How the list is ordered, the admin's choice: most recently changed first unless they pick another. */
type Sort = 'updated' | 'users' | 'name' | 'recommended';
const SORTS: Sort[] = ['updated', 'users', 'name', 'recommended'];

export function TeamAssetsPage({ kind }: { kind: Item['kind'] }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.assets');
  const tl = useTranslations('team.library');
  const word = useTeamError();
  const configs = useApi<TeamConfig[]>(`teams/${team.id}/configs`);
  const catalogue = useApi<Catalogue>(`teams/${team.id}/catalogue`);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('updated');
  const [uploading, setUploading] = useState<{ kind: Item['kind']; target?: Item } | null>(null);
  const [npm, setNpm] = useState<Plugin | true | null>(null);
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
  const live = configs.data;
  const items = [...live, ...c.archived.filter((a) => !live.some((l) => l.id === a.id))].filter((i): i is Item => i.kind !== 'model');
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
  const users = (i: Item) => c.users[i.id] ?? 0;
  const byName = (a: Item, b: Item) => a.name.localeCompare(b.name);
  const order: Record<Sort, (a: Item, b: Item) => number> = {
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt) || byName(a, b),
    users: (a, b) => users(b) - users(a) || byName(a, b),
    name: byName,
    recommended: (a, b) => Number(isRecommended(b)) - Number(isRecommended(a)) || users(b) - users(a) || byName(a, b),
  };
  const sorted = [...shown].sort(order[sort]);
  const open = items.find((i) => i.id === params.get('item'));

  return (
    <>
      <PageHeader
        title={t(`kinds.${kind}.title`)}
        description={t(`kinds.${kind}.description`)}
        action={
          <div className="flex shrink-0 items-center gap-2">
            <Button asChild variant="ghost">
              <Link to={`/teams/${team.id}/history?kind=${kind}`}>
                <History />
                {t('history')}
              </Link>
            </Button>
            {kind === 'plugin' ? (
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
        <Group
          title={t(`filters.${filter}`)}
          action={
            <div role="group" aria-label={t('sort.label')} className="flex items-center gap-1 text-xs">
              {SORTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sort === value}
                  onClick={() => setSort(value)}
                  className={cn(
                    'rounded-md px-2 py-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    sort === value ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(`sort.${value}`)}
                </button>
              ))}
            </div>
          }
        >
          {sorted.map((item) => (
            <Row
              key={item.id}
              item={item}
              users={c.users[item.id] ?? 0}
              pending={pending}
              onOpen={() => setParam('item', item.id)}
              recommend={() =>
                void run(
                  () => api(`teams/${team.id}/recommendations/${item.id}`, { method: 'PUT', body: { version: item.version } }),
                  t('manage.recommendedToast', { version: item.version }),
                )
              }
            />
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
            if (open.kind === 'skill' || open.kind === 'mcp') setUploading({ kind: open.kind, target: open });
            else if (open.data.packageId) setUploading({ kind: 'plugin', target: open });
            else setNpm(open);
          }}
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
      {npm && <NpmPluginDialog teamId={team.id} reload={reload} plugin={npm === true ? undefined : npm} others={items.filter((i): i is Plugin => i.kind === 'plugin')} onClose={() => setNpm(null)} />}
    </>
  );
}

/**
 * One item as the team has it, on two lines: its name and labels, then who shares it, its version, how many use it,
 * when it changed and what it is. The row opens the item; its recommendation, the one action an admin takes from the
 * list, sits at its right.
 */
function Row({ item, users, pending, onOpen, recommend }: { item: Item; users: number; pending: boolean; onOpen: () => void; recommend: () => void }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.assets');
  const tl = useTranslations('team.library');
  const format = useFormatter();
  const now = useNow();
  const about = item.data.description || identityOf(item);
  return (
    <li className="flex items-center gap-3 border-t pr-4 first:border-t-0 hover:bg-accent">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <ItemIcon item={item} className="size-10" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
            <span className="truncate">{item.name}</span>
            <Tags mine={false} recommended={isRecommended(item)} withdrawn={!!item.assetArchived} />
          </span>
          {about && <span className="truncate text-sm text-muted-foreground">{about}</span>}
          <span className="flex min-w-0 items-center gap-x-1.5 text-xs whitespace-nowrap text-muted-foreground">
            <span className="shrink-0">
              <AssetAuthor item={item} team={team} me={me} />
            </span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">v{item.version}</span>
            <span aria-hidden>·</span>
            <span>{tl('users', { count: users })}</span>
            <span aria-hidden>·</span>
            <time dateTime={item.updatedAt}>{format.relativeTime(new Date(item.updatedAt), now)}</time>
          </span>
        </span>
      </button>
      <span className="flex w-32 shrink-0 items-center justify-end gap-2 text-xs">
        {item.assetArchived ? null : isBehind(item) ? (
          // Amber, as a dot: this recommendation waits on the admin (docs/design.md, "Component rules").
          <Button size="sm" variant="outline" disabled={pending} onClick={recommend} title={t('state.behind', { latest: item.version, version: item.recommendedVersion ?? 0 })}>
            <span className="size-1.5 rounded-full bg-signal" aria-hidden />
            {t('manage.recommendVersion', { version: item.version })}
          </Button>
        ) : isRecommended(item) ? (
          <span className="text-muted-foreground">{t('state.recommended', { version: item.recommendedVersion ?? 0 })}</span>
        ) : (
          <Button size="sm" variant="outline" disabled={pending} onClick={recommend}>
            {t('manage.recommend')}
          </Button>
        )}
      </span>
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
  const gutter = useGutter();

  // The one thing an admin most likely came to do is a button; the rest wait in the menu beside it.
  const primary =
    !item.assetArchived && (!recommended || isBehind(item))
      ? {
          label: recommended ? t('manage.recommendVersion', { version: item.version }) : t('manage.recommend'),
          run: () => void recommend(item.version, t('manage.recommendedToast', { version: item.version })),
        }
      : !item.assetOwnerId
        ? { label: t('manage.edit'), run: props.edit }
        : null;
  const more: { label: string; run: () => void; destructive?: boolean }[] = [
    ...(!item.assetArchived && recommended ? [{ label: t('manage.unrecommend'), run: () => void recommend(0, t('manage.unrecommendedToast')) }] : []),
    ...(!item.assetOwnerId && primary?.label !== t('manage.edit') ? [{ label: t('manage.edit'), run: props.edit }] : []),
    ...(item.assetOwnerId && !item.assetArchived ? [{ label: tl('withdraw'), run: () => setConfirm('withdraw'), destructive: true }] : []),
    ...(!item.assetOwnerId ? [{ label: t('manage.delete'), run: () => setConfirm('delete'), destructive: true }] : []),
  ];

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && props.close()}>
      {/* Focus starts on the panel itself, so no action looks chosen before the reader picks one; Tab reaches them all.
          It meets the window's edge: see useGutter. */}
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        style={{ right: -gutter }}
        className="top-0 right-0 left-auto h-dvh max-h-dvh w-full max-w-md translate-x-0 translate-y-0 gap-5 rounded-none border-y-0 border-r-0 outline-none sm:rounded-l-xl"
      >
        <div className="-mt-2 flex min-h-8 items-center justify-end gap-2 pr-8">
          {primary && (
            <Button size="sm" disabled={pending} onClick={primary.run}>
              {primary.label}
            </Button>
          )}
          {more.length > 0 && (
            <DropdownMenu.Root modal={false}>
              <DropdownMenu.Trigger asChild>
                <Button size="sm" variant="ghost" disabled={pending} aria-label={t('manage.more')} title={t('manage.more')}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-36 rounded-lg border bg-card p-1 text-sm text-card-foreground shadow-lg">
                  {more.map((m) => (
                    <DropdownMenu.Item
                      key={m.label}
                      onSelect={m.run}
                      className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent', m.destructive && 'text-destructive')}
                    >
                      {m.label}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
        </div>
        <DialogHeader className="pr-0">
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
          <p className="text-sm text-muted-foreground">
            {item.assetArchived ? tl('withdrawnNotice') : recommended ? t('manage.recommended', { version: recommended }) : t('manage.notRecommended')}
            {!item.assetOwnerId && ` ${t('manage.teamOwned')}`}
          </p>
          {!item.assetArchived && isBehind(item) && (
            // Amber, as a line: this recommendation waits on the admin (docs/design.md, "Component rules").
            <p className="border-l-[3px] border-signal bg-muted px-3 py-2 text-sm">
              {t('manage.behind', { author: props.author, latest: item.version, version: recommended })}
            </p>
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

        <Needs item={item} />
        <Versions item={item} names={new Map(props.items.map((i) => [i.id, i.name]))} teamId={props.teamId} />
      </DialogContent>
    </Dialog>
  );
}

/**
 * How far a panel fixed to the right must move out to meet the window's edge. A page of content keeps a stable
 * scrollbar gutter (globals.css), and a fixed element's box, `100vw` included, stops short of it. The panel covers
 * that strip, scrollbar or not: the page behind it is locked while it is open. Measured again whenever the window
 * or the page changes size.
 */
function useGutter(): number {
  const [gutter, setGutter] = useState(0);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const measure = () => setGutter(Math.max(0, window.innerWidth - root.getBoundingClientRect().width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  return gutter;
}
