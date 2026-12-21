import { providerMark } from '@dsh-teamwork/shared';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useTranslations } from 'use-intl';

import { ConsentPage, type GrantScope, scopeBody } from '@/components/grant-scope';
import { CardPage, Loading, useTitle } from '@/components/page';
import { api, ApiError, type Schemas, type TeamSummary } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

const REFUSALS = ['invalid_request', 'invalid_client', 'invalid_redirect', 'invalid_target'] as const;

/**
 * `/oauth/authorize`, where an MCP client such as Claude's or ChatGPT's
 * connector sends its person (docs/adr/0108-mcp-over-oauth.md): who asks,
 * what it may reach, and Allow or Cancel. The server checked the request and
 * answers where the browser goes next, with the code or the refusal.
 */
export function OAuthAuthorizePage() {
  const t = useTranslations('oauth');
  const { session, signOut } = useSession();
  const location = useLocation();
  const query = location.search.replace(/^\?/, '');
  const ready = Boolean(session.user && !session.user.mustChangePassword);
  const request = useApi<Schemas['OAuthRequest']>(ready ? `oauth/request?query=${encodeURIComponent(query)}` : null);
  const teams = useApi<TeamSummary[]>(ready ? 'teams' : null);
  const [scope, setScope] = useState<GrantScope | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const name = request.data?.client.name ?? '';
  useTitle(name ? t('title', { name }) : undefined);

  const here = location.pathname + location.search;
  if (!session.user) return <Navigate to={`/sign-in?next=${encodeURIComponent(here)}`} replace />;
  if (session.user.mustChangePassword) return <Navigate to={`/password?next=${encodeURIComponent(here)}`} replace />;
  if (request.error !== undefined) {
    const code = request.error instanceof ApiError ? request.error.code : '';
    const refusal = REFUSALS.find((r) => r === code) ?? 'invalid_request';
    return <CardPage title={t('failed')} description={t(`errors.${refusal}`)} wide />;
  }
  if (!request.data || !teams.data) return <Loading />;
  const asked = request.data;
  const chosen = scope ?? { access: asked.access, teams: null };

  async function answer(approve: boolean) {
    setFailed(false);
    setPending(true);
    try {
      const { redirect } = await api<{ redirect: string }>('oauth/authorize', { body: { query, approve, ...(approve ? scopeBody(chosen) : {}) } });
      window.location.href = redirect;
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <ConsentPage
      name={name}
      client={providerMark(name, asked.redirectHost) ?? null}
      note={asked.client.host ? t('vouched', { host: asked.client.host }) : t('selfNamed')}
      teams={teams.data}
      value={chosen}
      onChange={setScope}
      readOnly={asked.access === 'read'}
      failure={failed ? t('failed') : null}
      pending={pending}
      onAllow={() => void answer(true)}
      onCancel={() => void answer(false)}
      account={session.user.email ?? session.user.name}
      returnsTo={asked.redirectHost}
      onSignOut={async () => {
        await signOut();
        window.location.assign(`/sign-in?next=${encodeURIComponent(here)}`);
      }}
    />
  );
}
