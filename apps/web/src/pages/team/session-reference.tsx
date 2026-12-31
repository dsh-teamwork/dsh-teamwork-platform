import { BookOpen, Shapes } from 'lucide-react';
import { createContext, useContext, type ReactNode } from 'react';
import { PreviewLink as Link } from '@/pages/team/reference-preview';
import { useFormatter, useTranslations } from 'use-intl';
import { headingsOf } from '@dsh-teamwork/knowledge-ui';
import type { ElementContent } from '@dsh-teamwork/relay-client/markdown';
import { splitFrontMatter } from '@dsh-teamwork/shared/knowledge-format';
import { citationParts, referenceMeta, teamLink } from '@dsh-teamwork/shared/team-link';
import { PageIcon } from '@dsh-teamwork/knowledge-ui/page-icon';
import { readProperties } from '@dsh-teamwork/shared/knowledge-properties';
import type { Schemas } from '@/lib/api';
import { Avatar } from '@/components/account';
import { useApi } from '@/lib/use-api';

export const ReferenceTeam = createContext<string | undefined>(undefined);

export function resolveReference(value: string, teamId?: string) {
  return teamId ? teamLink(value, globalThis.location?.origin ?? '', teamId) : null;
}

// Transform prose only. Leave fenced examples, image attributes and existing link labels intact.
export function referenceLinks() {
  function visit(parent: { children: ElementContent[] }) {
    parent.children = parent.children.flatMap((node): ElementContent[] => {
      if (node.type === 'text') {
        return citationParts(node.value).map((value, index) => index % 2
          ? { type: 'element', tagName: 'a', properties: { href: value }, children: [{ type: 'text', value }] }
          : { type: 'text', value });
      }
      if (node.type === 'element' && !['a', 'pre', 'code'].includes(node.tagName)) visit(node);
      return [node];
    });
    const nodes = parent.children.filter(n => n.type !== 'text' || n.value);
    for (const [i, node] of nodes.entries()) {
      if (node.type !== 'element' || !['a', 'code'].includes(node.tagName)) continue;
      const before = nodes[i - 1], after = nodes[i + 1];
      if ((!before || (before.type === 'text' && /\n\s*$/.test(before.value))) &&
          (!after || (after.type === 'text' && /^\s*\n/.test(after.value)))) {
        node.properties['data-standalone'] = 'true';
      }
    }
  }
  return (root: { children: unknown[] }) => { visit(root as { children: ElementContent[] }); };
}

export function SessionReference({ target, card, children }: {
  target: NonNullable<ReturnType<typeof teamLink>>; card: boolean; children: ReactNode;
}) {
  const teamId = useContext(ReferenceTeam)!;
  const t = useTranslations('team.nav');
  const format = useFormatter();
  const { kind, id, version, anchor } = target;
  const knowledge = kind === 'knowledge';
  const base = `teams/${encodeURIComponent(teamId)}/${kind}`;
  const query = version ? `?version=${version}` : '';
  const to = `/${base}/${id}${query}${anchor ? '#' + encodeURIComponent(anchor) : ''}`;
  const path = knowledge ? `${base}/documents/${id}${query}` : `${base}/${id}`;
  const { data } = useApi<Schemas['KnowledgeDocument'] | Schemas['ArtifactDetail']>(card ? path : null);
  if (!card) return <Link to={to}>{children}</Link>;
  const title = data?.title.trim();
  const doc = data && 'text' in data ? data : undefined;
  const split = doc && splitFrontMatter(doc.text);
  const section = anchor && split ? headingsOf(split.body).find(h => h.id === anchor)?.text : undefined;
  const icon = split && (readProperties(split.frontMatter)?.icon || doc?.icon);
  const meta = data && referenceMeta(data, version);
  const author = meta?.author;
  const avatar = author && <Avatar id={author.id} name={author.name} email={author.handle} image={author.image} size="xs" />;
  const date = meta?.at ? new Date(meta.at) : undefined;
  const number = version || meta?.number;
  const Icon = knowledge ? BookOpen : Shapes;
  const type = t(knowledge ? 'knowledge' : 'artifacts');
  return (
    <Link to={to} title={title} className="session-reference my-2 flex w-full max-w-lg items-center gap-3 rounded-lg border px-3 py-2.5 hover:bg-accent">
      <span className="grid size-5 shrink-0 place-items-center">
        <PageIcon small icon={icon || ''} fallback={<Icon aria-hidden className="size-5 text-muted-foreground" />} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-medium leading-5">{title || type}</span>
        <span className="flex items-center justify-between gap-2 text-xs leading-4 text-muted-foreground">
          <span className="flex min-w-0 flex-1 items-center gap-1">
            <span className="truncate">{section || type}</span>
            {number && <span className="shrink-0">· v{number}</span>}
          </span>
          <span className="flex max-w-[55%] items-center gap-1.5">
            {avatar}
            {meta?.name && <span className="truncate" title={meta.name}>{meta.name}</span>}
            {date && Number.isFinite(date.getTime()) && (
              <time className="shrink-0" dateTime={meta?.at} title={format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' })}>
                {format.relativeTime(date)}
              </time>
            )}
          </span>
        </span>
      </span>
    </Link>
  );
}
