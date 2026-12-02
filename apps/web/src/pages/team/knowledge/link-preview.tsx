/**
 * A card over a `[[link]]` to another document while the pointer rests on it, as Notion's and Feishu's: the
 * document's title, where it is, when it last changed, and its summary or its opening words. The document is read
 * once, when first rested on, and kept for the page's life.
 */

import { useEffect, useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';

import { api, type Schemas } from '@/lib/api';
import { splitFrontMatter, splitLeadingTitle } from '@dsh-teamwork/shared/knowledge-format';
import { readProperties } from '@dsh-teamwork/shared/knowledge-properties';
import { findDocument, folderPaths, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';

type Doc = Schemas['KnowledgeDocument'];

/** How long the pointer rests on a link before its card shows. */
const REST = 350;

/** A document's summary, else its opening words without Markdown's marks. */
function gist(doc: Doc): string {
  const { frontMatter, body } = splitFrontMatter(doc.text);
  const summary = readProperties(frontMatter)?.summary;
  if (summary) return summary;
  const words = splitLeadingTitle(body, doc.title).rest
    .split('\n')
    .filter((line) => line.trim() && !/^\s*(#|```|>\s*\[!|---|\|)/.test(line))
    .join(' ')
    .replace(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~>#-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return words.length > 160 ? `${words.slice(0, 160)}…` : words;
}

/**
 * Watches the links inside `frame` and shows the card for the one rested on. `documentOf` names the document a link's
 * `[[target]]` goes to, or null for one that is not a document's.
 */
export function useLinkPreview(teamId: string, tree: KnowledgeTree, documentOf: (raw: string) => string | null) {
  const [shown, setShown] = useState<{ id: string; left: number; top: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const over = (target: Element) => {
    const link = target.closest('a[data-wikilink]:not([data-embed])');
    const id = link ? documentOf(link.getAttribute('data-wikilink') ?? '') : null;
    if (!link || !id) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const box = link.getBoundingClientRect();
      setShown({ id, left: box.left, top: box.bottom + 6 });
    }, REST);
  };
  const out = () => {
    clearTimeout(timer.current);
    setShown(null);
  };
  const card = shown ? <LinkCard key={shown.id} teamId={teamId} tree={tree} documentId={shown.id} left={shown.left} top={shown.top} /> : null;
  return { over, out, card };
}

const read = new Map<string, Promise<Doc>>();

function LinkCard({ teamId, tree, documentId, left, top }: { teamId: string; tree: KnowledgeTree; documentId: string; left: number; top: number }) {
  const t = useTranslations('team.knowledge.document');
  const format = useFormatter();
  const [doc, setDoc] = useState<Doc | null>(null);
  useEffect(() => {
    const key = `${teamId}/${documentId}`;
    if (!read.has(key)) read.set(key, api<Doc>(`teams/${encodeURIComponent(teamId)}/knowledge/documents/${encodeURIComponent(documentId)}`));
    let live = true;
    read.get(key)!.then((d) => live && setDoc(d), () => read.delete(key));
    return () => {
      live = false;
    };
  }, [teamId, documentId]);
  const where = findDocument(tree, documentId);
  const folder = where ? folderPaths(where.space).find((f) => f.id === where.document.folderId) : undefined;
  const path = where ? [where.space.name, ...(folder?.path ?? [])].join(' / ') : '';
  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-50 flex w-80 flex-col gap-1.5 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-lg"
      style={{ left: Math.max(8, Math.min(left, window.innerWidth - 328)), top: Math.min(top, window.innerHeight - 160) }}
    >
      <span className="text-xs text-muted-foreground">{path}</span>
      <span className="font-medium">{where?.document.title ?? doc?.title}</span>
      {where && (
        <span className="text-xs text-muted-foreground">
          {t('previewLine', { n: where.document.currentVersion, at: format.relativeTime(new Date(where.document.updatedAt), new Date()) })}
        </span>
      )}
      <p className="line-clamp-4 leading-relaxed text-muted-foreground">{doc ? gist(doc) || t('previewEmpty') : t('loading')}</p>
    </div>
  );
}
