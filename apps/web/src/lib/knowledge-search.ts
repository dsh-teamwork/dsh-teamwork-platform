import { allPages } from '@dsh-teamwork/shared/pagination';
import { useEffect, useState } from 'react';

import { api, type Schemas } from './api';
import type { paths } from './api.gen';

type Search = paths['/teams/{teamId}/knowledge/search']['get'];
type Page = Search['responses'][200]['content']['application/json'];

/** The server ranks across spaces; filtering by space or body must happen after paging. */
export function searchKnowledge(base: string, q: string, signal: AbortSignal) {
  return allPages(signal, async before => {
    const query: Search['parameters']['query'] = { q, ...(before && { before }) };
    const { results, total, next } = await api<Page>(`${base}/search?${new URLSearchParams(query)}`, { signal });
    return { rows: results, total, next };
  });
}

export async function embeddableArtifacts(teamId: string, signal: AbortSignal) {
  const base = `teams/${encodeURIComponent(teamId)}/artifacts`;
  const lists = await Promise.all((['mine', 'shared'] as const).map(list => allPages(signal, async before => {
    const query = new URLSearchParams({ list, ...(before && { before }) });
    const { artifacts, counts, next } = await api<Schemas['ArtifactList']>(`${base}?${query}`, { signal });
    return { rows: artifacts, total: counts[list], next };
  })));
  return lists.flat();
}

export function useKnowledgeSearch(base: string, q: string) {
  const [found, setFound] = useState<{ base: string; q: string; results: Page['results'] | null }>();
  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchKnowledge(base, q, controller.signal).then(
        results => !controller.signal.aborted && setFound({ base, q, results }),
        () => !controller.signal.aborted && setFound({ base, q, results: null }),
      );
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [base, q]);
  return found?.base === base && found.q === q ? found.results : undefined;
}
