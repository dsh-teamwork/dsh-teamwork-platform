/**
 * One artifact an agent published (docs/tech/artifacts.md), as the column beside a conversation shows it: under the tab
 * that names it, one quiet row (who reads it, the version, and where else to open it), then the chosen version edge to
 * edge in a frame from its view address, sandboxed as the
 * server's own headers sandbox it. The address lasts an hour, so it is minted again before it ends. The Artifacts
 * screen lays the same pieces out on a stage of its own (pages/team/artifact-stage.tsx).
 */

import { Copy, ExternalLink, Lock, Maximize2, Shapes, Users, UsersRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Button } from '@/components/ui/button';
import { api, ApiError, type Schemas } from '@/lib/api';
import { editionArtifacts } from '@/lib/edition';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

type Detail = Schemas['ArtifactDetail'];
type View = Schemas['ArtifactView'];

/** An artifact's icon wherever one is named: the sidebar's Artifacts icon, whatever its kind. */
export const ARTIFACT_ICON = Shapes;

export function SharingBadge({ sharing }: { sharing: Detail['sharing'] }) {
  const t = useTranslations('team.artifacts');
  const Icon = sharing === 'private' ? Lock : sharing === 'members' ? Users : UsersRound;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs text-muted-foreground">
      <Icon className="size-3" aria-hidden />
      {t(`sharing.${sharing}`)}
    </span>
  );
}

/** The artifact's path under the API. */
export function artifactPath(teamId: string, artifactId: string) {
  return `teams/${encodeURIComponent(teamId)}/artifacts/${encodeURIComponent(artifactId)}`;
}

/** Renews a view address this long before it expires. */
const RENEW_BEFORE = 5 * 60_000;

/**
 * A version's view address, minted when `n` is set and renewed before its hour ends. `failed` is true once a mint was
 * refused; the address of another version is never returned for this one.
 */
export function useArtifactView(base: string, n: number | undefined) {
  const [view, setView] = useState<{ n: number; data: View } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!n) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    const mint = async () => {
      try {
        const data = await api<View>(`${base}/versions/${n}/view`, { method: 'POST' });
        if (!live) return;
        setView({ n, data });
        setFailed(false);
        timer = setTimeout(() => void mint(), Math.max(60_000, Date.parse(data.expiresAt) - Date.now() - RENEW_BEFORE));
      } catch {
        if (live) setFailed(true);
      }
    };
    void mint();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [base, n]);
  return { url: view && view.n === n ? view.data.url : undefined, failed };
}

/**
 * A version in its sandbox: the same flags the server's own CSP sandbox grants, so a deck can present and save. An
 * edition's `artifacts.frame` wraps it (lib/edition.ts), given `openTab` and `reload` where the frame sits on the stage.
 */
export function ArtifactFrame({ teamId, artifact, version, url, className, openTab, reload }: {
  teamId: string;
  artifact: Detail;
  version: number;
  url: string;
  className?: string;
  openTab?: (id: string) => void;
  reload?: () => void;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const Wrap = editionArtifacts().frame;
  const frame = (
    <iframe
      ref={ref}
      key={url}
      title={artifact.title}
      src={url}
      sandbox="allow-scripts allow-popups allow-forms allow-modals allow-downloads"
      allow="fullscreen"
      referrerPolicy="no-referrer"
      className={cn('w-full rounded-lg border bg-white', className)}
    />
  );
  return Wrap ? <Wrap teamId={teamId} artifact={artifact} version={version} frame={ref} openTab={openTab} reload={reload}>{frame}</Wrap> : frame;
}

export function ArtifactViewer({ teamId, artifactId, version }: {
  teamId: string;
  artifactId: string;
  /** The version to open first; the newest when unset. */
  version?: number;
}) {
  const t = useTranslations('team.artifacts');
  const base = artifactPath(teamId, artifactId);
  const { data: artifact, error } = useApi<Detail>(base);
  const [chosen, setChosen] = useState<number | undefined>(version);
  const shown = chosen ?? artifact?.currentVersion;
  const view = useArtifactView(base, shown);

  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return <p role="alert" className="p-4 text-sm text-muted-foreground">{gone ? t('unavailable') : t('loadFailed')}</p>;
  }
  if (!artifact) return <p className="p-4 text-sm text-muted-foreground">{t('loading')}</p>;

  const page = `/teams/${teamId}/artifacts/${artifactId}`;
  const SharingIcon = artifact.sharing === 'private' ? Lock : artifact.sharing === 'members' ? Users : UsersRound;
  const sharing = `${t(`sharing.${artifact.sharing}`)} · ${t('owner', { name: personName(artifact.owner) })}`;
  const quiet = 'size-7 text-muted-foreground hover:text-foreground';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The tab above already names it: one quiet row of what it is and what to do with it, then the page itself. */}
      <div className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
        <span title={sharing} aria-label={sharing} role="img" className="flex size-7 items-center justify-center text-muted-foreground">
          <SharingIcon className="size-4" aria-hidden />
        </span>
        {artifact.versions.length > 1 ? (
          <select
            aria-label={t('version')}
            className="h-7 rounded-md bg-transparent px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            value={shown}
            onChange={(e) => setChosen(Number(e.target.value))}
          >
            {artifact.versions.map((v) => (
              <option key={v.number} value={v.number}>
                {v.number === artifact.currentVersion ? t('latest', { n: v.number }) : t('versionN', { n: v.number })}
              </option>
            ))}
          </select>
        ) : (
          <span className="px-1.5 text-xs text-muted-foreground">{t('versionN', { n: artifact.currentVersion })}</span>
        )}
        <div className="ml-auto flex items-center">
          <Button asChild variant="ghost" size="icon" className={quiet} aria-label={t('openPage')} title={t('openPage')}>
            <Link to={page}><Maximize2 className="size-4" aria-hidden /></Link>
          </Button>
          <Button variant="ghost" size="icon" className={quiet} aria-label={t('openTab')} title={t('openTab')} disabled={!view.url} onClick={() => view.url && window.open(view.url, '_blank', 'noopener,noreferrer')}>
            <ExternalLink className="size-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={quiet}
            aria-label={t('copyLink')}
            title={t('copyLink')}
            onClick={() => void navigator.clipboard.writeText(`${window.location.origin}${page}`).then(() => toast.success(t('copied')))}
          >
            <Copy className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
      {view.failed ? (
        <p role="alert" className="p-4 text-sm text-destructive">{t('loadFailed')}</p>
      ) : view.url && shown ? (
        <ArtifactFrame teamId={teamId} artifact={artifact} version={shown} url={view.url} className="min-h-0 flex-1 rounded-none border-0" />
      ) : (
        <p className="p-4 text-sm text-muted-foreground">{t('loading')}</p>
      )}
    </div>
  );
}
