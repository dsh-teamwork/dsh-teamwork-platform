/**
 * Artifacts in a knowledge document (docs/tech/knowledge.md, "Format"):
 * `![[artifact:{id}]]` shows an artifact's card, `![[artifact:{id}|preview]]`
 * the artifact itself in a frame under its title, and `[[artifact:{id}]]` a
 * link to it in the line. Each card asks for its
 * artifact as the reader, so one the reader may not open says so rather than
 * showing its title; the document itself grants nothing. The block menu's
 * Artifact opens a choice of the reader's own artifacts and those shared with
 * them.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';

import type { ArtifactResolver } from '@dsh-teamwork/knowledge-ui';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, type Schemas } from '@/lib/api';
import { embeddableArtifacts } from '@/lib/knowledge-search';
import { ARTIFACT_EMBED, parseWikiTarget } from '@dsh-teamwork/shared/knowledge-format';
import { cn } from '@/lib/utils';

type Card = { title: string; kind: string; version: number } | 'missing';

/** The word after `|` that embeds an artifact itself rather than its card. */
export const PREVIEW = 'preview';

/** Renews a preview's view address this long before its hour ends. */
const RENEW_BEFORE = 5 * 60_000;

/**
 * The cards of the artifacts `targets` name, asked for once each; `onLoaded`
 * runs after each answer, for the editor to draw the cards again.
 */
export function useArtifactCards(teamId: string, targets: string[], onLoaded: () => void): ArtifactResolver {
  const t = useTranslations('team.knowledge.artifacts');
  const cards = useRef(new Map<string, Card>());
  const asked = useRef(new Set<string>());
  const [answered, setVersion] = useState(0);
  const loaded = useRef(onLoaded);
  useEffect(() => {
    loaded.current = onLoaded;
  });
  const parsed = targets.map((raw) => parseWikiTarget(raw)).filter((p) => p.title.startsWith(ARTIFACT_EMBED));
  const ids = parsed.map((p) => p.title.slice(ARTIFACT_EMBED.length));
  const key = ids.join('\n');
  // Those embedded as previews also need a view address of their current version, renewed before it lapses.
  const previewKey = [...new Set(parsed.filter((p) => p.label === PREVIEW).map((p) => p.title.slice(ARTIFACT_EMBED.length)))].join('\n');
  const views = useRef(new Map<string, string>());
  useEffect(() => {
    for (const id of key ? key.split('\n') : []) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      api<Schemas['ArtifactDetail']>(`teams/${encodeURIComponent(teamId)}/artifacts/${encodeURIComponent(id)}`).then(
        (a) => cards.current.set(id, { title: a.title, kind: a.kind.toUpperCase(), version: a.versions.length > 0 ? a.currentVersion : 0 }),
        () => cards.current.set(id, 'missing'),
      ).finally(() => {
        setVersion((n) => n + 1);
        loaded.current();
      });
    }
  }, [teamId, key]);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let live = true;
    const mint = (id: string, version: number) => {
      api<Schemas['ArtifactView']>(`teams/${encodeURIComponent(teamId)}/artifacts/${encodeURIComponent(id)}/versions/${version}/view`, { method: 'POST' }).then(
        (view) => {
          if (!live) return;
          views.current.set(id, view.url);
          loaded.current();
          timers.push(setTimeout(() => mint(id, version), Math.max(60_000, Date.parse(view.expiresAt) - Date.now() - RENEW_BEFORE)));
        },
        () => undefined,
      );
    };
    for (const id of previewKey ? previewKey.split('\n') : []) {
      const card = cards.current.get(id);
      if (card && card !== 'missing' && card.version > 0) mint(id, card.version);
    }
    return () => {
      live = false;
      timers.forEach(clearTimeout);
    };
    // `answered` counts the cards known, so a preview is minted once its artifact's version is.
  }, [teamId, previewKey, answered]);
  return useCallback<ArtifactResolver>(
    (id) => {
      const card = cards.current.get(id);
      if (card === 'missing') return { href: '#', title: t('missing'), note: '', missing: true };
      return { href: `/teams/${teamId}/artifacts/${id}`, title: card?.title ?? t('loading'), note: card?.kind ?? '', missing: false, view: views.current.get(id) };
    },
    // t words in the reader's language, which does not change while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [teamId],
  );
}

/** Chooses one of the reader's artifacts, to embed as a card or to link to in the line. */
export function ArtifactPicker({ teamId, onPick, onClose }: { teamId: string; onPick: (id: string, as: 'card' | 'link' | 'preview') => void; onClose: () => void }) {
  const t = useTranslations('team.knowledge.artifacts');
  const pages = useTranslations('team.artifacts');
  const [loaded, setLoaded] = useState<{ teamId: string; list: Schemas['ArtifactSummary'][] | null }>();
  const list = loaded?.teamId === teamId ? loaded.list : undefined;
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void embeddableArtifacts(teamId, controller.signal).then(
      list => !controller.signal.aborted && setLoaded({ teamId, list }),
      () => !controller.signal.aborted && setLoaded({ teamId, list: null }),
    );
    return () => controller.abort();
  }, [teamId]);
  const q = query.trim().toLocaleLowerCase();
  const shown = (list ?? []).filter((a) => !q || a.title.toLocaleLowerCase().includes(q));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('pickTitle')}</DialogTitle>
          <DialogDescription>{t('pickNote')}</DialogDescription>
        </DialogHeader>
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('find')} aria-label={t('find')} autoFocus />
        <ul role="listbox" aria-label={t('pickTitle')} className="flex max-h-72 flex-col overflow-y-auto">
          {list === undefined && <li className="px-2 py-1.5 text-sm text-muted-foreground">{t('loading')}</li>}
          {list === null && <li role="alert" className="px-2 py-1.5 text-sm text-destructive">{pages('loadFailed')}</li>}
          {list && shown.length === 0 && <li className="px-2 py-1.5 text-sm text-muted-foreground">{t('none')}</li>}
          {shown.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                role="option"
                aria-selected={chosen === a.id}
                onClick={() => setChosen(a.id)}
                onDoubleClick={() => onPick(a.id, 'card')}
                className={cn('flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm', chosen === a.id ? 'bg-accent' : 'hover:bg-accent/50')}
              >
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
                <span className="text-xs text-muted-foreground">{a.kind.toUpperCase()}</span>
              </button>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('cancel')}</Button>
          <Button variant="outline" disabled={!chosen} onClick={() => onPick(chosen, 'link')}>{t('asLink')}</Button>
          <Button variant="outline" disabled={!chosen} onClick={() => onPick(chosen, 'preview')}>{t('asPreview')}</Button>
          <Button disabled={!chosen} onClick={() => onPick(chosen, 'card')}>{t('embed')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
