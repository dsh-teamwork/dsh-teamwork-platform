import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useTranslations } from 'use-intl';

import { CopyButton } from '@/components/copy-button';
import { ConsentCard, type GrantScope, scopeBody } from '@/components/grant-scope';
import { CardPage, Failure, Loading, useTitle } from '@/components/page';
import { Button } from '@/components/ui/button';
import { api, type PluginCode, type TeamSummary } from '@/lib/api';
import { isLoopback } from '@/lib/return-path';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Where signing in from DSH's Teamwork panel (or `teamwork dsh login`) sends the browser (docs/adr/0001-plugin-sign-in.md):
 * confirm, then the code goes back — to the plugin's loopback listener or the
 * phone app's address when the link names one (ADR 0012, ADR 0010), otherwise
 * shown to copy. Only a link with no return address, and the app's in case it
 * does not open, shows the code. Any other address makes the link invalid; the server holds
 * the same rule when it mints the code.
 */
export function PluginPage() {
  const t = useTranslations('plugin');
  const { session, signOut } = useSession();
  const location = useLocation();
  const [params] = useSearchParams();
  const challenge = params.get('challenge') ?? '';
  const redirectUri = params.get('redirect_uri');
  // `teamwork login` in a terminal asks for the CLI's own token, which opens
  // less than the plugin's (ADR 0097); it never goes to the app.
  // It asks on the consent card an MCP client's page shows (ADR 0108).
  const cli = params.get('client') === 'cli';
  const oauth = useTranslations('oauth');
  const navigate = useNavigate();
  const k = (key: 'description' | 'invalid' | 'returning' | 'copy' | 'expiry' | 'failed') => (cli ? (`cli.${key}` as const) : key);
  const title = cli ? oauth('title', { name: t('cli.name') }) : t('title');
  useTitle(title);
  const [minted, setMinted] = useState<PluginCode | null>(null);
  const [failure, setFailure] = useState<'failed' | null>(null);
  const [pending, setPending] = useState(false);
  // What the CLI's token reaches, as an MCP client's consent page asks it (ADR 0108); `teamwork login --read-only
  // --team a,b` preselects it with `access=read` and `teams=a,b`, and the person still chooses.
  const [picked, setScope] = useState<GrantScope>(() => ({
    access: params.get('access') === 'read' ? 'read' : 'write',
    teams: params.get('teams')?.split(',').filter(Boolean) ?? null,
  }));
  // What the code will reach: every team the account is in (the plugin syncs them all, ADR 0013).
  const teams = useApi<TeamSummary[]>(session.user && !session.user.mustChangePassword ? 'teams' : null);
  // A preselected team the account is not in is dropped rather than sent.
  const scope = picked.teams && teams.data ? { ...picked, teams: picked.teams.filter((id) => teams.data!.some((team) => team.id === id)) } : picked;

  const to = redirectUri === null ? null : isLoopback(redirectUri) ? 'dsh' : redirectUri === session.appRedirect ? 'app' : undefined;
  const valid = CHALLENGE.test(challenge) && to !== undefined && !(cli && to === 'app');
  if (!valid) return <CardPage title={title} description={t(k('invalid'))} wide />;
  const here = location.pathname + location.search;
  if (!session.user) return <Navigate to={`/sign-in?next=${encodeURIComponent(here)}`} replace />;
  if (session.user?.mustChangePassword) return <Navigate to={`/password?next=${encodeURIComponent(here)}`} replace />;

  async function authorize() {
    setFailure(null);
    setPending(true);
    try {
      const code = await api<PluginCode>('auth/plugin/code', { body: { challenge, ...(redirectUri ? { redirectUri } : {}), ...(cli ? { client: 'cli', ...scopeBody(scope) } : {}) } });
      setMinted(code);
      if (code.returnTo) {
        const back = new URL(code.returnTo.url);
        back.searchParams.set('code', code.code);
        window.location.href = back.toString();
      }
    } catch {
      setFailure('failed');
    } finally {
      setPending(false);
    }
  }

  async function signOutHere() {
    await signOut();
    window.location.assign(`/sign-in?next=${encodeURIComponent(here)}`);
  }

  if (cli && !minted) {
    return (
      <CardPage title={title} description={oauth('lede', { name: t('cli.name') })} wide>
        {teams.data ? (
          <ConsentCard
            note={t('cli.description')}
            teams={teams.data}
            value={scope}
            onChange={setScope}
            failure={failure ? t('cli.failed') : null}
            pending={pending}
            onAllow={() => void authorize()}
            onCancel={() => void navigate('/teams')}
            account={session.user.email ?? session.user.name}
            returnsTo={redirectUri ? new URL(redirectUri).host : undefined}
            onSignOut={() => void signOutHere()}
          />
        ) : (
          <Loading />
        )}
      </CardPage>
    );
  }

  return (
    <CardPage title={title} description={t(to === 'app' ? 'descriptionApp' : k('description'))} wide>
      {minted ? (
        <div className="flex flex-col gap-2 text-sm">
          <p>{minted.returnTo ? t(cli ? k('returning') : minted.returnTo.to === 'dsh' ? 'returningDsh' : 'returning') : t(k('copy'))}</p>
          {/* A loopback return leaves this page, or fails onto the browser's error page when DSH is on another
              machine, so its code would never be seen: that sign-in starts again in code mode, with no redirect_uri.
              A failed hand-off to the app stays here, so the app keeps the code to paste. */}
          {minted.returnTo?.to !== 'dsh' && (
            <>
              {/* The whole code, wrapped, to select or copy: a field cut it off. */}
              <div className="flex items-start gap-2 rounded-md border bg-muted py-1.5 pr-1.5 pl-3">
                <code className="min-w-0 flex-1 py-1 font-mono text-xs [overflow-wrap:anywhere]">{minted.code}</code>
                <CopyButton text={minted.code} />
              </div>
              <p className="text-xs text-muted-foreground">{t(k('expiry'))}</p>
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* A phone's sign-in has no browser session, only its own handoff, so there is no account line to show. */}
          {session.user && (
            <div className="rounded-md border bg-muted px-3 py-2 text-sm">
              <p>{t('account', { email: session.user.email ?? '' })}</p>
              {to === 'dsh' && teams.data && <p className="text-muted-foreground">{t('scope', { count: teams.data.length })}</p>}
            </div>
          )}
          <Failure message={failure ? t(k(failure)) : null} />
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={pending} onClick={() => void authorize()}>
              {t('confirm')}
            </Button>
            <Button asChild variant="outline">
              <Link to="/teams">{t('cancel')}</Link>
            </Button>
          </div>
          <button
            type="button"
            className="self-start text-xs text-muted-foreground underline underline-offset-4"
            onClick={() => void signOutHere()}
          >
            {t('notYou')}
          </button>
        </div>
      )}
    </CardPage>
  );
}
