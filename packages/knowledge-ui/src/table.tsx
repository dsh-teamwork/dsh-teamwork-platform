/**
 * A folder as a table (docs/tech/knowledge.md, "Format"): the documents directly in a folder, or at a space's root,
 * one row each with the properties their front matter gives (`@dsh-teamwork/shared/knowledge-properties`): the
 * known ones, then a column for every custom key any of them writes, in the order they first appear, drawn as what
 * its values are (`columnKind`): a date, a number, a member, a list, an image the document attaches, or text. It
 * filters by words, status and tag and sorts by any column; nothing it shows is stored apart from the documents, so
 * editing a property is editing its document. The host fetches the rows
 * (`GET /teams/{id}/knowledge/spaces/{spaceId}/documents`), links a title to its document and gives an
 * attachment's address.
 */

import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { readableLine } from '@dsh-teamwork/shared/knowledge-format';
import { columnKind, imageName, NO_PROPERTIES, parseOwner, readProperties, type ColumnKind, type Properties } from '@dsh-teamwork/shared/knowledge-properties';

import { Input, Select } from './controls';
import { ownerName, type Member } from './properties';
import { cn } from './utils';
import { useFormat, useWords } from './words';

/** One document of the folder, as the server lists it. */
export interface TableRow {
  id: string;
  title: string;
  frontMatter: string;
  updatedAt: string;
}

/** A known column, or a custom property's by its key. */
export type TableColumn = 'title' | 'owner' | 'status' | 'tags' | 'updated' | { custom: string };

/** A custom property's column: its key, and what its values are. */
export interface CustomColumn {
  key: string;
  kind: ColumnKind;
}

/** A row with what its front matter says, and its owner as the team names them. */
export interface ReadRow {
  row: TableRow;
  properties: Properties;
  owner: string;
}

export interface TableQuery {
  words: string;
  status: string;
  tag: string;
  sort: { by: TableColumn; down: boolean };
}

/** Every row read (`ReadRow`), in the server's order. */
export function readRows(rows: readonly TableRow[], members: readonly Member[]): ReadRow[] {
  return rows.map((row) => {
    const properties = readProperties(row.frontMatter) ?? NO_PROPERTIES;
    return { row, properties, owner: properties.owner ? ownerName(members, properties.owner) : '' };
  });
}

/** A row's value of a custom property, or empty. */
const customOf = (r: ReadRow, key: string) => r.properties.custom.find((p) => p.key === key)?.value ?? '';

/** Every custom column the rows write, in the order the keys first appear, each as what all its values are. */
export function tableColumns(rows: readonly ReadRow[]): CustomColumn[] {
  const keys = [...new Set(rows.flatMap((r) => r.properties.custom.map((p) => p.key)))];
  return keys.map((key) => ({ key, kind: columnKind(rows.map((r) => customOf(r, key))) }));
}

/** A custom value as words: a list's items together, a member by the name written with them, links as their words. */
function customText(value: string | string[], kind: ColumnKind): string {
  if (Array.isArray(value)) return value.join(', ');
  if (kind === 'member') return parseOwner(value).name;
  return readableLine(value, () => null);
}

/** The rows a query keeps, in its order; a row with nothing in the sorted column comes last either way. */
export function queryRows(rows: readonly ReadRow[], { words, status, tag, sort }: TableQuery): ReadRow[] {
  const q = words.trim().toLocaleLowerCase();
  const columns = tableColumns(rows);
  const kindOf = (key: string) => columns.find((c) => c.key === key)?.kind ?? 'text';
  const value = (r: ReadRow, by: TableColumn) =>
    typeof by === 'object' ? customText(customOf(r, by.custom), kindOf(by.custom))
      : by === 'title' ? r.row.title : by === 'owner' ? r.owner : by === 'status' ? r.properties.status : by === 'tags' ? r.properties.tags.join(', ') : r.row.updatedAt;
  const numeric = typeof sort.by === 'object' && kindOf(sort.by.custom) === 'number';
  return rows
    .filter((r) => (!status || r.properties.status === status) && (!tag || r.properties.tags.includes(tag)))
    .filter((r) => !q || [r.row.title, r.owner, r.properties.status, r.properties.summary, ...r.properties.tags, ...columns.map((c) => value(r, { custom: c.key }))].some((v) => v.toLocaleLowerCase().includes(q)))
    .sort((a, b) => {
      const x = value(a, sort.by);
      const y = value(b, sort.by);
      if (!x !== !y) return x ? -1 : 1;
      return (sort.down ? -1 : 1) * (numeric ? Number(x) - Number(y) : x.localeCompare(y));
    });
}

/** Whether a sort is by this column. */
const same = (a: TableColumn, b: TableColumn) => (typeof a === 'object' && typeof b === 'object' ? a.custom === b.custom : a === b);

export function KnowledgeTable({ heading, rows, members, error, link, attachment }: {
  /** Where the folder is: its space and its path. */
  heading: string;
  /** The folder's documents, or undefined while they load. */
  rows: readonly TableRow[] | undefined;
  members: readonly Member[];
  /** Why the rows could not be had, in the host's words. */
  error?: ReactNode;
  /** A title as a link to its document, in the host's way of leading there. */
  link: (id: string, children: ReactNode, className: string) => ReactNode;
  /** The address of an attachment of a document, for an image column's picture. */
  attachment: (documentId: string, name: string) => string;
}) {
  const t = useWords('table');
  const tp = useWords('properties');
  const format = useFormat();
  const [words, setWords] = useState('');
  const [status, setStatus] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<TableQuery['sort']>({ by: 'title', down: false });

  const read = readRows(rows ?? [], members);
  const statuses = [...new Set(read.map((r) => r.properties.status).filter(Boolean))].sort();
  const tags = [...new Set(read.flatMap((r) => r.properties.tags))].sort();
  const shown = queryRows(read, { words, status, tag, sort });
  const columns = tableColumns(read);

  const header = (by: TableColumn, label: string, end = false) => {
    const sorted = same(sort.by, by);
    return (
      <th key={typeof by === 'object' ? `custom:${by.custom}` : by} scope="col" aria-sort={sorted ? (sort.down ? 'descending' : 'ascending') : 'none'} className="px-3 py-2 text-left font-medium">
        <button type="button" onClick={() => setSort({ by, down: sorted ? !sort.down : by === 'updated' })} className={cn('flex items-center gap-1 whitespace-nowrap hover:text-foreground', end && 'ml-auto')}>
          {label}
          {sorted && (sort.down ? <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUp className="size-3.5" aria-hidden />)}
        </button>
      </th>
    );
  };

  const cell = (r: ReadRow, { key, kind }: CustomColumn) => {
    const value = customOf(r, key);
    const image = typeof value === 'string' ? imageName(value) : '';
    return (
      <td key={key} className={cn('px-3 py-2', kind === 'number' && 'text-right tabular-nums', kind === 'date' && 'whitespace-nowrap', kind === 'text' && 'min-w-32')}>
        {Array.isArray(value) ? (
          <span className="flex flex-wrap gap-1">
            {value.map((item) => <span key={item} className="rounded-md bg-muted px-1.5 py-0.5 text-xs whitespace-nowrap">{item}</span>)}
          </span>
        ) : kind === 'image' && image ? (
          <img src={attachment(r.row.id, image)} alt={image} loading="lazy" className="h-10 w-16 rounded-md border object-cover" />
        ) : kind === 'member' ? (
          ownerName(members, value)
        ) : (
          customText(value, kind)
        )}
      </td>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">{heading}</h1>
        <p className="text-sm text-muted-foreground">{t('note')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input className="w-full sm:w-56" type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder={t('filter')} aria-label={t('filter')} />
        {statuses.length > 0 && (
          <Select label={tp('status')} value={status} options={[{ value: '', label: t('anyStatus') }, ...statuses.map((s) => ({ value: s, label: s }))]} change={setStatus} className="w-full sm:w-44" />
        )}
        {tags.length > 0 && <Select label={tp('tags')} value={tag} options={[{ value: '', label: t('anyTag') }, ...tags.map((s) => ({ value: s, label: s }))]} change={setTag} className="w-full sm:w-44" />}
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {rows && rows.length === 0 && <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      {read.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {header('title', t('title'))}
                {header('owner', tp('owner'))}
                {header('status', tp('status'))}
                {header('tags', tp('tags'))}
                {columns.map((c) => header({ custom: c.key }, c.key, c.kind === 'number'))}
                {header('updated', t('updated'))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((r) => (
                <tr key={r.row.id} className="align-top">
                  <td className="min-w-40 px-3 py-2">
                    {link(r.row.id, r.row.title, 'font-medium underline-offset-4 hover:underline')}
                    {r.properties.summary && <p className="mt-0.5 text-xs text-muted-foreground">{r.properties.summary}</p>}
                  </td>
                  <td className="px-3 py-2">{r.owner}</td>
                  <td className="px-3 py-2">{r.properties.status && <span className="rounded-full border px-2 py-0.5 text-xs whitespace-nowrap">{r.properties.status}</span>}</td>
                  <td className="px-3 py-2">
                    <span className="flex flex-wrap gap-1">
                      {r.properties.tags.map((tagName) => (
                        <button key={tagName} type="button" onClick={() => setTag(tagName)} className={cn('rounded-md bg-muted px-1.5 py-0.5 text-xs whitespace-nowrap', tag === tagName && 'ring-1 ring-ring')}>
                          {tagName}
                        </button>
                      ))}
                    </span>
                  </td>
                  {columns.map((c) => cell(r, c))}
                  <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{format.relativeTime(new Date(r.row.updatedAt), new Date())}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">{t('noMatch')}</p>}
        </div>
      )}
    </div>
  );
}
