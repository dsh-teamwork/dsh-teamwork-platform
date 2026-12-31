import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useLocale, useTranslations } from 'use-intl';
import { KnowledgeEditor, KnowledgeUIProvider, PropertiesRow, type KnowledgeEditorHandle } from '@dsh-teamwork/knowledge-ui';
import { attachmentUrl, splitFrontMatter, splitLeadingTitle } from '@dsh-teamwork/shared/knowledge-format';
import { readProperties } from '@dsh-teamwork/shared/knowledge-properties';
import { resolveWikiLink, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useTeamError } from '@/components/team/use-mutation';
import { ApiError, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { shownInline, useFileSize } from '@/pages/team/knowledge/attachments';
import { useArtifactCards } from '@/pages/team/knowledge/embed-artifact';
import { useTeam } from '@/pages/team/layout';
import { readPassage } from './page-passage';

// The full document page owns navigation blockers and drafts. A closable pane uses its read-only editor.
export function DocumentPreview({ teamId, documentId, version, anchor, state, open }: {
  teamId: string; documentId: string; version?: string; anchor?: string; state?: unknown; open: (href: string) => boolean;
}) {
  const { team, me } = useTeam();
  const locale = useLocale();
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const t = useTranslations('team.knowledge.document');
  const word = useTeamError();
  const base = `teams/${encodeURIComponent(teamId)}/knowledge`;
  const { data: doc, error } = useApi<Schemas['KnowledgeDocument']>(`${base}/documents/${documentId}` + (version ? '?version=' + version : ''));
  const tree = useApi<KnowledgeTree>(base);
  const size = useFileSize();
  const editor = useRef<KnowledgeEditorHandle>(null);
  const [links, setLinks] = useState<string[]>([]);
  const artifact = useArtifactCards(teamId, links, () => editor.current?.redraw());
  if (version && doc && Number(version) !== doc.version) return <p role="alert" className="p-4">{t('unavailable')}</p>;
  if (error) {
    const gone = error instanceof ApiError && [403, 404].includes(error.status);
    return <p role="alert" className="p-4 text-sm text-muted-foreground">{gone ? t('unavailable') : word(error)}</p>;
  }
  // Wiki links are drawn when the editor mounts; resolve them against the member's own tree.
  if (!doc || (!tree.data && !tree.error)) return <p role="status" className="p-4 text-sm text-muted-foreground">{t('loading')}</p>;

  const { frontMatter, body } = splitFrontMatter(doc.text);
  const text = splitLeadingTitle(body, doc.title).rest;
  const passage = readPassage(state, { teamId, me, type: 'document', id: documentId, version: doc.version });
  const properties = readProperties(frontMatter);
  return <KnowledgeUIProvider locale={locale === 'zh-CN' ? 'zh-CN' : 'en'}>
    <article ref={root} className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain px-4 py-3 text-foreground">
      <h1 className="mb-3 text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">{doc.title}</h1>
      {properties && <PropertiesRow members={team.members} properties={properties} />}
      <KnowledgeEditor key={doc.version} ref={editor} label={doc.title} readOnly
        body={text} sourceOffset={doc.text.length - text.length} passage={passage}
        onReady={() => {
          if (anchor && !passage) requestAnimationFrame(() => root.current?.querySelector('#' + CSS.escape(anchor))?.scrollIntoView({ block: 'start' }));
        }}
        artifact={artifact} onLinks={setLinks}
        resolve={raw => {
          const target = tree.data && resolveWikiLink(tree.data, raw, { spaceId: doc.spaceId, documentId });
          return target ? `/${base}/${target.documentId}${target.anchor ? `#${target.anchor}` : ''}` : null;
        }}
        attachment={name => {
          const file = doc.attachments?.find(a => a.name === name);
          return file ? { href: attachmentUrl(teamId, documentId, name), inline: shownInline(file.contentType), size: size(file.size) } : null;
        }}
        member={id => {
          const member = team.members.find(m => m.userId === id);
          return member ? { name: member.name || member.handle, handle: member.handle, me: id === me } : null;
        }}
        onNavigate={href => { if (!open(href)) void navigate(href); }} />
    </article>
  </KnowledgeUIProvider>;
}
