/**
 * A folder as a table (docs/tech/knowledge.md, "Format"): the documents directly in a folder, or at a space's root,
 * one row each with the properties their front matter gives (`@dsh-teamwork/shared/knowledge-properties`). It
 * filters by words, status and tag and sorts by any column; nothing it shows is stored apart from the documents, so
 * editing a property is editing its document. The host fetches the rows
 * (`GET /teams/{id}/knowledge/spaces/{spaceId}/documents`) and links a title to its document.
 */

import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { NO_PROPERTIES, readProperties, type Properties } from '@dsh-teamwork/shared/knowledge-properties';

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

export type TableColumn = 'title' | 'owner' | 'status' | 'tags' | 'updated';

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

/** The rows a query keeps, in its order; a row with nothing in the sorted column comes last either way. */
export function queryRows(rows: readonly ReadRow[], { words, status, tag, sort }: TableQuery): ReadRow[] {
  const q = words.trim().toLocaleLowerCase();
  const value = (r: ReadRow, by: TableColumn) =>
    by === 'title' ? r.row.title : by === 'owner' ? r.owner : by === 'status' ? r.properties.status : by === 'tags' ? r.properties.tags.join(', ') : r.row.updatedAt;
  return rows
    .filter((r) => (!status || r.properties.status === status) && (!tag || r.properties.tags.includes(tag)))
    .filter((r) => !q || [r.row.title, r.owner, r.properties.status, r.properties.summary, ...r.properties.tags].some((v) => v.toLocaleLowerCase().includes(q)))
    .sort((a, b) => {
      const x = value(a, sort.by);
      const y = value(b, sort.by);
      if (!x !== !y) return x ? -1 : 1;
      return (sort.down ? -1 : 1) * x.localeCompare(y);
    });
}

export function KnowledgeTable({ heading, rows, members, error, link }: {
  /** Where the folder is: its space and its path. */
  heading: string;
  /** The folder's documents, or undefined while they load. */
  rows: readonly TableRow[] | undefined;
  members: readonly Member[];
  /** Why the rows could not be had, in the host's words. */
  error?: ReactNode;
  /** A title as a link to its document, in the host's way of leading there. */
  link: (id: string, children: ReactNode, className: string) => ReactNode;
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

  const header = (by: TableColumn, label: string) => (
    <th scope="col" aria-sort={sort.by === by ? (sort.down ? 'descending' : 'ascending') : 'none'} className="px-3 py-2 text-left font-medium">
      <button type="button" onClick={() => setSort({ by, down: sort.by === by ? !sort.down : by === 'updated' })} className="flex items-center gap-1 hover:text-foreground">
        {label}
        {sort.by === by && (sort.down ? <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUp className="size-3.5" aria-hidden />)}
      </button>
    </th>
  );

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
                {header('updated', t('updated'))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((r) => (
                <tr key={r.row.id} className="align-top">
                  <td className="px-3 py-2">
                    {link(r.row.id, r.row.title, 'font-medium underline-offset-4 hover:underline')}
                    {r.properties.summary && <p className="mt-0.5 text-xs text-muted-foreground">{r.properties.summary}</p>}
                  </td>
                  <td className="px-3 py-2">{r.owner}</td>
                  <td className="px-3 py-2">{r.properties.status && <span className="rounded-full border px-2 py-0.5 text-xs">{r.properties.status}</span>}</td>
                  <td className="px-3 py-2">
                    <span className="flex flex-wrap gap-1">
                      {r.properties.tags.map((tagName) => (
                        <button key={tagName} type="button" onClick={() => setTag(tagName)} className={cn('rounded-md bg-muted px-1.5 py-0.5 text-xs', tag === tagName && 'ring-1 ring-ring')}>
                          {tagName}
                        </button>
                      ))}
                    </span>
                  </td>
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
