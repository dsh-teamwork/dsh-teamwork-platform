/**
 * One artifact an agent published (docs/tech/artifacts.md), as the column beside a conversation shows it: its title,
 * sharing and a version picker, and the chosen version itself in a frame from its view address, sandboxed as the
 * server's own headers sandbox it. The address lasts an hour, so it is minted again before it ends. The Artifacts
 * screen lays the same pieces out on a stage of its own (pages/team/artifact-stage.tsx).
 */

import { Copy, ExternalLink, FileCode2, Image, Lock, Maximize2, Users, UsersRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Button } from '@/components/ui/button';
import { api, ApiError, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

type Detail = Schemas['ArtifactDetail'];
type View = Schemas['ArtifactView'];

/** Each kind of page's icon. */
export const KIND_ICON = { html: FileCode2, svg: Image } as const;

/** A person as an artifact names them: their name, else their email. */
export function personName(p: Schemas['ArtifactPerson']) {
  return p.name || p.email || p.id;
}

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

/** Whether the caller may see the content: an admin governing an artifact not shared with them sees no versions. */
export function readsContent(artifact: Detail) {
  return artifact.access !== 'admin' || artifact.versions.length > 0;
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

/** A version in its sandbox: the same flags the server's own CSP sandbox grants, so a deck can present and save. */
export function ArtifactFrame({ title, url, className }: { title: string; url: string; className?: string }) {
  return (
    <iframe
      key={url}
      title={title}
      src={url}
      sandbox="allow-scripts allow-popups allow-forms allow-modals allow-downloads"
      allow="fullscreen"
      referrerPolicy="no-referrer"
      className={cn('w-full rounded-lg border bg-white', className)}
    />
  );
}

export function ArtifactViewer({ teamId, artifactId, version, onClose }: {
  teamId: string;
  artifactId: string;
  /** The version to open first; the newest when unset. */
  version?: number;
  onClose?: () => void;
}) {
  const t = useTranslations('team.artifacts');
  const base = artifactPath(teamId, artifactId);
  const { data: artifact, error } = useApi<Detail>(base);
  const [chosen, setChosen] = useState<number | undefined>(version);
  const reads = artifact ? readsContent(artifact) : false;
  const shown = chosen ?? artifact?.currentVersion;
  const view = useArtifactView(base, reads ? shown : undefined);

  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <div className="flex flex-col gap-3">
        {onClose && <CloseButton onClose={onClose} />}
        <p role="alert" className="text-sm text-muted-foreground">{gone ? t('unavailable') : t('loadFailed')}</p>
      </div>
    );
  }
  if (!artifact) return <p className="text-sm text-muted-foreground">{t('loading')}</p>;

  const page = `/teams/${teamId}/artifacts/${artifactId}`;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <header className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">{artifact.title}</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <SharingBadge sharing={artifact.sharing} />
            <span>{t('owner', { name: personName(artifact.owner) })}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reads && <select
            aria-label={t('version')}
            className="h-8 rounded-md border bg-background px-2 text-sm"
            value={shown}
            onChange={(e) => setChosen(Number(e.target.value))}
          >
            {artifact.versions.map((v) => (
              <option key={v.number} value={v.number}>
                {v.number === artifact.currentVersion ? t('latest', { n: v.number }) : t('versionN', { n: v.number })}
              </option>
            ))}
          </select>}
          <Button asChild variant="outline" size="sm" aria-label={t('openPage')} title={t('openPage')}>
            <Link to={page}><Maximize2 className="size-4" aria-hidden /></Link>
          </Button>
          {reads && (
            <Button variant="outline" size="sm" aria-label={t('openTab')} title={t('openTab')} disabled={!view.url} onClick={() => view.url && window.open(view.url, '_blank', 'noopener,noreferrer')}>
              <ExternalLink className="size-4" aria-hidden />
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label={t('copyLink')}
            title={t('copyLink')}
            onClick={() => void navigator.clipboard.writeText(`${window.location.origin}${page}`).then(() => toast.success(t('copied')))}
          >
            <Copy className="size-4" aria-hidden />
          </Button>
          {onClose && <CloseButton onClose={onClose} />}
        </div>
      </header>
      {!reads ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">{t('governOnly')}</p>
      ) : view.failed ? (
        <p role="alert" className="text-sm text-destructive">{t('loadFailed')}</p>
      ) : view.url ? (
        <ArtifactFrame title={artifact.title} url={view.url} className="min-h-[60vh] flex-1" />
      ) : (
        <p className="text-sm text-muted-foreground">{t('loading')}</p>
      )}
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  const t = useTranslations('team.artifacts');
  return (
    <Button variant="ghost" size="sm" aria-label={t('close')} title={t('close')} onClick={onClose}>
      <X className="size-4" aria-hidden />
    </Button>
  );
}
