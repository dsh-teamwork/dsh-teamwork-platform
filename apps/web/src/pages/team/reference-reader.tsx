import { useTranslations } from 'use-intl';
import type { teamLink } from '@dsh-teamwork/shared/team-link';
import { DocumentPreview } from './document-preview';
import { artifactPath, useArtifactView } from '@/components/artifact-viewer';
import { editionArtifacts } from '@/lib/edition';
import type { Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { useTeam } from './layout';
import { readPassage } from './page-passage';
import { Stage } from './artifact-stage';

type Props = { target: NonNullable<ReturnType<typeof teamLink>>; state: unknown; open: (path: string) => boolean };
export default function Reader(props: Props) {
  const { team } = useTeam();
  const { kind, id, version, anchor } = props.target;
  return kind === 'knowledge'
    ? <DocumentPreview teamId={team.id} documentId={id} version={version} anchor={anchor} state={props.state} open={props.open} />
    : <PageReader {...props} />;
}

function noFocus() { return undefined; }

function PageReader({ target, state }: Props) {
  const { team, me } = useTeam();
  const t = useTranslations('team.artifacts');
  const base = artifactPath(team.id, target.id);
  const { data, error, reload } = useApi<Schemas['ArtifactDetail']>(base);
  const n = target.version ? Number(target.version) : data?.currentVersion;
  const version = data?.versions.find(v => v.number === n)?.number;
  const view = useArtifactView(base, version);
  const useFocus = editionArtifacts().useLoopFocus ?? noFocus;
  const subject = readPassage(state, { teamId: team.id, me, type: 'artifact', id: target.id, version: version ?? 0 });
  useFocus({ teamId: team.id, artifactId: target.id, version: version ?? 0, subject });
  if (error || (data && !version)) return <p role="alert" className="p-4">{t('unavailable')}</p>;
  if (!data || !version) return <p className="p-4">{t('loading')}</p>;
  return <div className="flex min-h-0 flex-1 flex-col overflow-auto">
    <h2 className="truncate px-4 py-2 font-medium">{data.title}</h2>
    <Stage teamId={team.id} artifact={data} n={version} view={view} bare reload={() => void reload()} />
  </div>;
}
