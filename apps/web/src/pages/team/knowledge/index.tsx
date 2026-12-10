/**
 * Knowledge (`/teams/{teamId}/knowledge`, `…/knowledge/spaces/{spaceId}`,
 * `…/knowledge/spaces/{spaceId}/views/{viewId}[?folder={folderId}]` (an edition's view of a folder),
 * `…/knowledge/{documentId}`, `…/knowledge/proposals[/{proposalId}]`,
 * `…/knowledge/mentions` and `…/knowledge/deleted`,
 * docs/tech/knowledge.md): the team's documents, which people and agents keep
 * together, in Workspace for every member. The sidebar lists the spaces under
 * Knowledge (lib/knowledge-nav.ts), and this page tells it which is open: the
 * one chosen there, or the one holding the open document. The first
 * column is that space's tree, or every space's while none is open or while
 * finding, and the home has none; with a space, Knowledge lands on the first one's own page; the second shows the empty overview, a space's own page, an edition's view of a folder, the
 * open document, the proposals, the reader's mentions or Recently deleted. This page and its editor load only when opened, so Milkdown stays
 * out of the console's main bundle.
 */

import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useLocale, useTranslations } from 'use-intl';

import { KnowledgeUIProvider } from '@dsh-teamwork/knowledge-ui';

import { PAGE_COLUMN } from '@/components/page';
import { type Schemas } from '@/lib/api';
import { publishKnowledgeNav } from '@/lib/knowledge-nav';
import { findDocument, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { editionFolderViews } from '@/lib/edition';
import { useApi } from '@/lib/use-api';

import { useSeen, useTeam } from '../layout';
import { documentDots } from './attention';
import { DeletedView } from './deleted';
import { DocumentView } from './document';
import { MentionsView } from './mentions';
import { ProposalsView } from './proposals';
import { SpaceSettings } from './space-settings';
import { SpaceHome, SpacesOverview } from './spaces';
import { KnowledgeTreePanel } from './tree';

export function KnowledgePage({ view }: { view?: 'proposals' | 'mentions' | 'deleted' | 'space' | 'spaceSettings' | 'folderView' }) {
  const { team, me, reloadAttention } = useTeam();
  const { documentId = '', proposalId = '', spaceId = '', viewId = '' } = useParams();
  // Opening knowledge is looking at what is new there: the sidebar's dot goes, and the mentions new since the mark
  // the page opened with stay marked in the tree and on the space's home until each is opened.
  const seen = useSeen('knowledge');
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  if (documentId && !opened.has(documentId)) setOpened(new Set([...opened, documentId]));
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const t = useTranslations('team.knowledge');
  const locale = useLocale();
  const base = `teams/${encodeURIComponent(team.id)}/knowledge`;
  const page = `/teams/${team.id}/knowledge`;
  const tree = useApi<KnowledgeTree>(base);
  const waiting = useApi<{ proposals: Schemas['KnowledgeProposal'][] }>(`${base}/proposals?state=pending`);
  const mentions = useApi<{ documents: Schemas['KnowledgeFound'][] }>(`${base}/mentions`);
  const deleted = useApi<{ documents: Schemas['KnowledgeDeleted'][] }>(view === 'deleted' ? `${base}/deleted` : null);
  const changed = () => Promise.all([tree.reload(), waiting.reload(), mentions.reload(), deleted.reload(), reloadAttention()]);
  const attention = documentDots(me, waiting.data?.proposals ?? [], mentions.data?.documents ?? [], seen, opened);

  // The space open: the one chosen, or the one holding the open document.
  const openDocument = !view && documentId && tree.data ? findDocument(tree.data, documentId) : null;
  const currentSpace = view === 'space' || view === 'spaceSettings' || view === 'folderView' ? spaceId : (openDocument?.space.id ?? '');
  const space = tree.data?.spaces.find((s) => s.id === currentSpace);
  const folderView = view === 'folderView' ? editionFolderViews().find((v) => v.id === viewId) : undefined;

  // The sidebar lists what this page read, with the open space selected.
  useEffect(() => {
    if (!tree.data) return;
    publishKnowledgeNav({
      teamId: team.id,
      spaces: tree.data.spaces.map((s) => ({ id: s.id, name: s.name, reading: s.reading })),
      canCreateSpace: tree.data.canCreateSpace,
      current: currentSpace,
    });
  }, [tree.data, team.id, currentSpace]);

  const home = !view && !documentId;
  const reading = !view && !!documentId && !!tree.data;

  const defaultSpace = home ? tree.data?.spaces[0] : undefined;
  if (defaultSpace) {
    const query = params.toString();
    return <Navigate replace to={`${page}/spaces/${defaultSpace.id}${query ? `?${query}` : ''}`} />;
  }

  return (
    <KnowledgeUIProvider locale={locale === 'zh-CN' ? 'zh-CN' : 'en'}>
    <div className="flex min-w-0 flex-1 flex-col md:flex-row">
      {/* The home is every space at once, which the sidebar already lists: no tree column beside it. */}
      {!home && <KnowledgeTreePanel
        team={team}
        tree={tree.data}
        error={tree.error}
        reload={changed}
        spaceId={currentSpace}
        openId={view ? '' : documentId}
        open={view === 'proposals' || view === 'mentions' || view === 'deleted' ? view : ''}
        attention={attention}
        deleted={deleted.data?.documents}
        deletedError={deleted.error}
      />}
      {reading ? (
        // A document lays out its own page: a pinned header, then its text.
        <section className="flex min-w-0 flex-1 flex-col">
          <DocumentView
            key={documentId}
            team={team}
            me={me}
            tree={tree.data!}
            documentId={documentId}
            pending={waiting.data?.proposals.filter((p) => p.documentId === documentId) ?? []}
            mention={mentions.data?.documents.find(d => d.id === documentId)}
            onTreeChanged={changed}
          />
        </section>
      ) : (
      <section className="flex min-w-0 flex-1 flex-col">
        <div className={PAGE_COLUMN}>
          {view === 'proposals' ? (
            <ProposalsView key={proposalId} team={team} me={me} proposalId={proposalId} onChanged={changed} />
          ) : view === 'mentions' && tree.data ? (
            <MentionsView team={team} tree={tree.data} />
          ) : view === 'deleted' && tree.data ? (
            <DeletedView team={team} tree={tree.data} data={deleted.data} error={deleted.error} onChanged={changed} />
          ) : view === 'spaceSettings' && tree.data ? (
            space?.canEdit ? <SpaceSettings team={team} space={space} onChanged={() => void changed()}
              onDeleted={() => { void changed(); void navigate(page); }} /> : <p role="alert" className="text-sm text-muted-foreground">{t('document.unavailable')}</p>
          ) : view === 'folderView' && tree.data ? (
            space && folderView ? <folderView.view key={`${space.id}/${params.get('folder') ?? ''}`} team={team} space={space} folderId={params.get('folder') ?? ''} /> : <p role="alert" className="text-sm text-muted-foreground">{t('document.unavailable')}</p>
          ) : view === 'space' && tree.data ? (
            space ? <SpaceHome team={team} me={me} tree={tree.data} space={space} attention={attention} pending={waiting.data?.proposals ?? []} onChanged={changed} /> : <p role="alert" className="text-sm text-muted-foreground">{t('document.unavailable')}</p>
          ) : tree.data && !documentId ? (
            <SpacesOverview tree={tree.data} onNewSpace={() => setParams({ newSpace: '' }, { replace: true })} />
          ) : null}
        </div>
      </section>
      )}

    </div>
    </KnowledgeUIProvider>
  );
}
