/**
 * A document's properties on its page (`@dsh-teamwork/shared/knowledge-properties`): a row
 * under the title while reading, and while editing the same row with each
 * property a chip that opens to change it, whose every change rewrites the
 * front matter the next version carries. The owner is
 * chosen from the team's members (`members`, the host's); one written by hand, or a member who has
 * left, stays as written until someone else is chosen.
 */

import { CircleDot, Hash, Plus, UserRound } from 'lucide-react';
import { DropdownMenu, Popover } from 'radix-ui';
import { useState, type ReactNode } from 'react';

import { ownerMention, parseOwner, type Properties } from '@dsh-teamwork/shared/knowledge-properties';

import { Input, Select } from './controls';
import { MenuPortal } from './menu-portal';
import { cn } from './utils';
import { useWords } from './words';

/** One of the team's members, as an owner is chosen from and named by. */
export interface Member {
  userId: string;
  name?: string | null;
  handle: string;
}

/** Who an owner is, as the team now names them: a member by name or handle, anyone else as written. */
export function ownerName(members: readonly Member[], owner: string): string {
  const { id, name } = parseOwner(owner);
  const member = members.find((m) => m.userId === id);
  return member ? member.name || `@${member.handle}` : name;
}

const chip = 'inline-flex h-7 max-w-full items-center gap-1.5 rounded-md px-2 text-sm';
const quiet = 'h-8 w-full border-transparent bg-transparent px-2 shadow-none hover:bg-accent focus-visible:border-input focus-visible:bg-background';

/** The row under the title, or nothing for a document with no properties: one line of what is set, the summary under it. */
export function PropertiesRow({ members, properties }: { members: readonly Member[]; properties: Properties }) {
  const t = useWords('properties');
  const { owner, status, tags, summary } = properties;
  if (!owner && !status && tags.length === 0 && !summary) return null;
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      {(owner || status || tags.length > 0) && (
        <div className="-ml-2 flex flex-wrap items-center gap-1 text-muted-foreground">
          {owner && <span className={chip} title={t('owner')}><UserRound className="size-3.5" aria-hidden />{ownerName(members, owner)}</span>}
          {status && <span className={chip} title={t('status')}><CircleDot className="size-3.5" aria-hidden /><span className="text-foreground">{status}</span></span>}
          {tags.length > 0 && <span className={chip} title={t('tags')}><Hash className="size-3.5" aria-hidden />{tags.join(' · ')}</span>}
        </div>
      )}
      {summary && <p className="leading-relaxed text-muted-foreground">{summary}</p>}
    </div>
  );
}

/**
 * The same row while editing: each property set is a chip that opens to change it, one not set waits behind
 * "Add a property", and the summary is a line edited where it stands. Null properties are front matter it cannot read,
 * left as written. Every change rewrites the front matter the next version carries.
 */
export function PropertiesForm({ members, properties, onChange }: { members: readonly Member[]; properties: Properties | null; onChange: (next: Properties) => void }) {
  const t = useWords('properties');
  // A property added from the menu shows even before it has a value.
  const [added, setAdded] = useState<ReadonlySet<Key>>(new Set());
  if (!properties) return <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">{t('unreadable')}</p>;
  const { id } = parseOwner(properties.owner);
  const known = members.some((m) => m.userId === id);
  const owners = [
    { value: '', label: t('noOwner') },
    ...(properties.owner && !known ? [{ value: properties.owner, label: parseOwner(properties.owner).name || properties.owner }] : []),
    ...members.map((m) => ({ value: ownerMention(m.userId, m.name || m.handle), label: [m.name, `@${m.handle}`].filter(Boolean).join(' · ') })),
  ];
  const ownerValue = known ? (owners.find((o) => parseOwner(o.value).id === id)?.value ?? properties.owner) : properties.owner;
  const shows = (key: Key) => added.has(key) || (key === 'tags' ? properties.tags.length > 0 : !!properties[key]);
  const missing = KEYS.filter((key) => !shows(key));
  const edit = (key: Key, label: ReactNode, Icon: typeof Hash, field: ReactNode) => (
    <Popover.Root key={key} defaultOpen={added.has(key) && !(key === 'tags' ? properties.tags.length : properties[key])}>
      <Popover.Trigger className={cn(chip, 'text-muted-foreground hover:bg-accent hover:text-foreground')} title={t(key)}>
        <Icon className="size-3.5" aria-hidden />
        {label}
      </Popover.Trigger>
      <Popover.Portal>
        <div className="kui contents">
        <Popover.Content align="start" sideOffset={4} className="z-50 flex w-72 flex-col gap-1.5 rounded-lg border bg-card p-2 text-sm text-card-foreground shadow-lg">
          <span className="px-1 text-xs text-muted-foreground">{t(key)}</span>
          {field}
        </Popover.Content>
        </div>
      </Popover.Portal>
    </Popover.Root>
  );
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <div className="-ml-2 flex flex-wrap items-center gap-1">
        {shows('owner') && edit('owner', properties.owner ? <span className="text-foreground">{ownerName(members, properties.owner)}</span> : t('noOwner'), UserRound, (
          <Select id="knowledge-owner" label={t('owner')} value={ownerValue} options={owners} change={(owner) => onChange({ ...properties, owner })} className="w-full" />
        ))}
        {shows('status') && edit('status', <span className="text-foreground">{properties.status || t('statusEmpty')}</span>, CircleDot, (
          <Input id="knowledge-status" autoFocus value={properties.status} maxLength={40} placeholder={t('statusPlaceholder')} onChange={(e) => onChange({ ...properties, status: e.target.value })} />
        ))}
        {shows('tags') && edit('tags', properties.tags.length ? properties.tags.join(' · ') : t('tagsEmpty'), Hash, (
          <Input
            id="knowledge-tags"
            autoFocus
            defaultValue={properties.tags.join(', ')}
            placeholder={t('tagsHint')}
            onChange={(e) => onChange({ ...properties, tags: e.target.value.split(/[,\uff0c]/).map((tag) => tag.trim()).filter(Boolean) })}
          />
        ))}
        {missing.length > 0 && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={cn(chip, 'text-muted-foreground/70 hover:bg-accent hover:text-foreground')}>
              <Plus className="size-3.5" aria-hidden />
              {t('add')}
            </DropdownMenu.Trigger>
            <MenuPortal>
              <DropdownMenu.Content align="start" sideOffset={4} className="z-50 min-w-40 rounded-lg border bg-card p-1 text-sm text-card-foreground shadow-lg">
                {missing.map((key) => (
                  <DropdownMenu.Item key={key} onSelect={() => setAdded((was) => new Set(was).add(key))} className="rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent">
                    {t(key)}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </MenuPortal>
          </DropdownMenu.Root>
        )}
      </div>
      {shows('summary') && (
        <Input
          id="knowledge-summary"
          aria-label={t('summary')}
          autoFocus={added.has('summary') && !properties.summary}
          value={properties.summary}
          maxLength={200}
          placeholder={t('summaryPlaceholder')}
          onChange={(e) => onChange({ ...properties, summary: e.target.value })}
          className={cn(quiet, '-ml-2 text-muted-foreground')}
        />
      )}
    </div>
  );
}

type Key = 'owner' | 'status' | 'tags' | 'summary';
const KEYS: Key[] = ['owner', 'status', 'tags', 'summary'];
