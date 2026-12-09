/**
 * The parts Team management's four catalogue pages share (./assets.tsx: presets, plugins, skills and MCP servers,
 * each at its own path): who shares an item, its icon and labels, what it needs and which presets bring it, and its
 * versions. Nothing here installs: a computer has only what its member installed on it (ADR 0098), from its Teamwork
 * panel in DSH or its settings in My DSH (./my-dsh.tsx).
 */

import { installsOf } from '@dsh-teamwork/shared';
import { FileText, Puzzle, Server } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'use-intl';

import { PresetAvatar } from '@/components/preset-avatar';
import { Button } from '@/components/ui/button';
import { type ConfigOf, type Schemas, type Team, type TeamConfig } from '@/lib/api';
import { diffResource } from '@/lib/config-diff';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { Tools } from './presets';

export type Preset = ConfigOf<'preset'>;
export type Plugin = ConfigOf<'plugin'>;
export type Skill = ConfigOf<'skill'>;
export type Mcp = ConfigOf<'mcp'>;
export type Item = Preset | Plugin | Skill | Mcp;
export type Catalogue = Omit<Schemas['Catalogue'], 'archived'> & { archived: TeamConfig[] };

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

/**
 * An item's mark: a preset's avatar; a plugin's own icon, which the server read from its package (ADR 0103), drawn as
 * an image so an SVG runs nothing; otherwise its kind's icon.
 */
export function ItemIcon({ item, className }: { item: Item; className?: string }) {
  const Icon = item.kind === 'skill' ? FileText : item.kind === 'mcp' ? Server : Puzzle;
  return item.kind === 'preset' ? (
    <PresetAvatar avatar={item.data.avatar} name={item.name} className={className ?? 'size-9'} />
  ) : item.kind === 'plugin' && item.data.icon ? (
    <img src={item.data.icon} alt="" className={cn('size-9 shrink-0 rounded-lg object-contain', className)} />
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

/** What a plugin, skill or MCP server is under its team name: the npm package, the folder DSH and OpenCode know the skill by, or the server's name and address; empty for a preset. */
export function identityOf(item: Item): string {
  if (item.kind === 'preset') return '';
  return item.kind === 'plugin' ? `${item.data.package}@${item.data.version}` : item.kind === 'skill' ? item.data.name : `${item.data.serverName} · ${item.data.url}`;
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

/**
 * The live presets that bring an item, by name, so an admin sees what withdrawing or moving it touches. Empty when
 * none does.
 */
function broughtBy(item: Item, items: Item[], refs: (preset: Preset) => { configId: string }[] | undefined, separator: string): string {
  return items
    .filter((i): i is Preset => i.kind === 'preset' && !i.assetArchived && !!refs(i)?.some((r) => r.configId === item.id))
    .map((p) => p.name)
    .join(separator);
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
    rows.push([t('usedBy'), broughtBy(item, items, (p) => p.data.mcpServers, t('separator')) || t('unused')]);
  } else if (item.kind === 'skill') {
    rows.push([t('skillName'), <span className="font-mono text-xs [overflow-wrap:anywhere]">{item.data.name}</span>]);
    rows.push([
      t('files'),
      <details>
        <summary className="cursor-pointer">{t('fileCount', { count: item.data.files.length })}</summary>
        <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted p-2 font-mono text-xs">{item.data.files.join('\n')}</pre>
      </details>,
    ]);
    rows.push([t('usedBy'), broughtBy(item, items, (p) => p.data.skills, t('separator')) || t('unused')]);
  } else {
    rows.push([t('package'), <span className="font-mono text-xs [overflow-wrap:anywhere]">{`${item.data.package}@${item.data.version}`}</span>]);
    rows.push([t('provides'), item.data.providesTools.length ? <Tools required={item.data.providesTools} optional={[]} /> : t('none')]);
    rows.push([t('usedBy'), broughtBy(item, items, (p) => p.data.pluginDependencies.map((d) => ({ configId: d.pluginConfigId })), t('separator')) || t('unused')]);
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

/** A member's item version by version, newest first: each opens to its contents. */
export function Versions({ item, names, teamId }: { item: Item; names: ReadonlyMap<string, string>; teamId: string }) {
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
