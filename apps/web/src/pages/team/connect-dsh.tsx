/**
 * Connecting a person's own DSH, shared by the pages that lead to it: Home and the team overview open with
 * `ConnectDsh` until it is done, My DSH shows `SignInSteps` while no computer has signed in, and the toolbox says
 * where its models and plugins show up. Done is read from the person's computers on the relay (`GET /relay/hosts`),
 * not from calls, so a page moves on as soon as DSH signs in.
 */

import { Check, ChevronRight, CircleCheck, Laptop, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslations } from 'use-intl';

import { CopyButton } from '@/components/copy-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Schemas } from '@/lib/api';
import { cn } from '@/lib/utils';

import { computerInTeam } from '@/lib/computer-team';
import { useTeam } from './layout';
import { myComputers, useComputersChanged } from '@/lib/relay';
import { useSession } from '@/lib/session';
import { useSiteLocale } from '@/lib/locale';
import { publicPath } from '@/public/site';

/** Signing DSH in from a shell, for a computer with no browser (the plugin's `teamwork dsh`). */
const LOGIN = 'teamwork dsh login';
/** The plugin's npm name, what DSH installs (the plugin's README, "Install"). */
const PLUGIN = '@dsh-teamwork/dsh-teamwork';
/** The server the plugin signs in to unless told otherwise (the plugin's `DEFAULT_SERVER`); any other needs saying. */
const PLUGIN_DEFAULT_SERVER = 'https://www.dshteamwork.com';
type RelayHost = Schemas['RelayHost'];

/** The reader's own DSH: their computers on the relay, most recently seen first, and how far connecting it has got. */
export interface OwnDsh {
  /** Null until first read. */
  hosts: RelayHost[] | null;
  /** The computer whose DSH signed in to Teamwork last. */
  computer?: RelayHost;
  /** Computers exist, but none has enabled the current team. */
  allDisabled: boolean;
  /** A browser or phone of the reader's is paired with one of them. */
  paired: boolean;
  /** Both, so the connect card gives way to one line. */
  done: boolean;
}

/** Reads the reader's computers, and again while connecting is not done, so the card moves on when DSH signs in. */
export function useOwnDsh(): OwnDsh {
  const { team } = useTeam();
  const [allHosts, setHosts] = useState<RelayHost[] | null>(null);
  const account = useSession().session?.user?.id;
  // Include this browser's device key so shortcuts can distinguish its pairing from someone else's phone.
  // A relay that cannot be read leaves the steps showing, as for someone with no computer yet.
  const load = useCallback(() => account ? myComputers(account).then(setHosts, () => setHosts((known) => known ?? [])) : Promise.resolve(), [account]);
  const hosts = allHosts?.filter(host => computerInTeam(host, team.id)) ?? null;
  const computer = hosts?.[0];
  const paired = (hosts ?? []).some((h) => h.pairings.some((p) => p.status === 'confirmed'));
  const done = !!computer && paired;
  useEffect(() => void load(), [load]);
  // Until DSH signs in and pairs, the card moves on when a computer comes.
  useComputersChanged(account, load);
  return { hosts, computer, paired, done, allDisabled: !!allHosts?.length && !hosts?.length };
}

/** Where this browser remembers that the reader put pairing off, per account: only the second step can be put off. */
const LATER_KEY = 'dsh-teamwork:connect-later:';

/**
 * Connecting the reader's own DSH, at the top of both summaries until it is done: sign DSH in to Teamwork on a computer,
 * then pair a browser (My DSH) or the phone app with it. Each step ticks itself off from the relay. Once DSH is signed in,
 * pairing can be put off; nothing shows until the computers are read.
 */
export function ConnectDsh({ dsh, base }: { dsh: OwnDsh; base: string }) {
  const { me } = useTeam();
  const t = useTranslations('team.overview.dsh');
  const [later, setLater] = useState(() => {
    try {
      return localStorage.getItem(LATER_KEY + me) === '1';
    } catch {
      return false;
    }
  });
  if (!dsh.hosts || dsh.done || (dsh.computer && later)) return null;
  if (dsh.allDisabled) return <NoEnabledComputer />;
  const signedIn = !!dsh.computer;

  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('lede')}</CardDescription>
      </CardHeader>
      <CardContent className="px-0 pb-2">
        <ol>
          <li className="flex gap-3 border-t px-6 py-4">
            <Mark n={1} done={signedIn} />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className={cn('text-sm font-medium', signedIn && 'text-muted-foreground')}>{t('signIn.title')}</span>
              {signedIn ? (
                <span className="text-xs text-muted-foreground">{t('signIn.done', { name: dsh.computer!.name })}</span>
              ) : (
                <SignInSteps />
              )}
            </div>
          </li>
          <li className="flex gap-3 border-t px-6 py-4">
            <Mark n={2} done={dsh.paired} />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <span className="flex flex-col gap-0.5">
                <span className={cn('text-sm font-medium', !signedIn && 'text-muted-foreground')}>{t('pair.title')}</span>
                <span className="text-xs text-muted-foreground">{t('pair.hint')}</span>
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-2 rounded-lg border p-3">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Laptop className="size-4 text-muted-foreground" aria-hidden />
                    {t('pair.browserTitle')}
                  </span>
                  <span className="flex-1 text-xs text-muted-foreground">{t('pair.browserBody')}</span>
                  <Button asChild size="sm" variant={signedIn ? 'default' : 'outline'} className="self-start">
                    <Link to={`${base}/my-dsh`}>{t('pair.browserAction')}</Link>
                  </Button>
                </div>
                <div className="flex flex-col gap-2 rounded-lg border p-3">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Smartphone className="size-4 text-muted-foreground" aria-hidden />
                    {t('pair.phoneTitle')}
                  </span>
                  <span className="text-xs text-muted-foreground">{t('pair.phoneBody')}</span>
                  <MobileStoreLinks />
                </div>
              </div>
              {signedIn && (
                <button
                  type="button"
                  className="self-start text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  onClick={() => {
                    try {
                      localStorage.setItem(LATER_KEY + me, '1');
                    } catch {
                      // Put off for this visit only.
                    }
                    setLater(true);
                  }}
                >
                  {t('pair.later')}
                </button>
              )}
            </div>
          </li>
        </ol>
      </CardContent>
    </Card>
  );
}

export function NoEnabledComputer() {
  const { team } = useTeam();
  const t = useTranslations('team.myDsh');
  return <p role="status" className="text-sm text-muted-foreground">{t('noEnabledComputer', { team: team.name })}</p>;
}

/** Published mobile app links, shared by the connection guide and the connected card. */
function MobileStoreLinks() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild size="sm" variant="outline">
        <a href="https://apps.apple.com/us/app/dsh-teamwork/id6836742245" target="_blank" rel="noopener noreferrer"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></svg>App Store</a>
      </Button>
      <Button asChild size="sm" variant="outline">
        <a href="https://play.google.com/store/apps/details?id=com.dshteamwork.app" target="_blank" rel="noopener noreferrer"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}><path d="M18.4395 5.5586c-.675 1.1664-1.352 2.3318-2.0274 3.498-.0366-.0155-.0742-.0286-.1113-.043-1.8249-.6957-3.484-.8-4.42-.787-1.8551.0185-3.3544.4643-4.2597.8203-.084-.1494-1.7526-3.021-2.0215-3.4864a1.1451 1.1451 0 0 0-.1406-.1914c-.3312-.364-.9054-.4859-1.379-.203-.475.282-.7136.9361-.3886 1.5019 1.9466 3.3696-.0966-.2158 1.9473 3.3593.0172.031-.4946.2642-1.3926 1.0177C2.8987 12.176.452 14.772 0 18.9902h24c-.119-1.1108-.3686-2.099-.7461-3.0683-.7438-1.9118-1.8435-3.2928-2.7402-4.1836a12.1048 12.1048 0 0 0-2.1309-1.6875c.6594-1.122 1.312-2.2559 1.9649-3.3848.2077-.3615.1886-.7956-.0079-1.1191a1.1001 1.1001 0 0 0-.8515-.5332c-.5225-.0536-.9392.3128-1.0488.5449zm-.0391 8.461c.3944.5926.324 1.3306-.1563 1.6503-.4799.3197-1.188.0985-1.582-.4941-.3944-.5927-.324-1.3307.1563-1.6504.4727-.315 1.1812-.1086 1.582.4941zM7.207 13.5273c.4803.3197.5506 1.0577.1563 1.6504-.394.5926-1.1038.8138-1.584.4941-.48-.3197-.5503-1.0577-.1563-1.6504.4008-.6021 1.1087-.8106 1.584-.4941z" /></svg>Google Play</a>
      </Button>
    </div>
  );
}

/** The reader's connected DSH, with mobile apps available even after pairing. */
export function DshConnected({ dsh, base }: { dsh: OwnDsh; base: string }) {
  const t = useTranslations('team.overview.dsh');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CircleCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          {t('connected')}
        </CardTitle>
      </CardHeader>
      <table className="w-full table-fixed border-t text-left text-sm" aria-label={t('connected')}>
        <tbody className="divide-y">
          {dsh.hosts?.map(host => <tr key={host.id}><td className="p-0">
            <Link to={`${base}/my-dsh/${encodeURIComponent(host.id)}`} className="flex items-center gap-2 px-6 py-3 hover:bg-muted/50 focus-visible:outline-offset-[-2px]">
              <Laptop className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate" title={host.name}>{host.name}</span>
              <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium', host.online ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground')}>
                <span className={cn('size-1.5 rounded-full', host.online ? 'bg-success' : 'bg-muted-foreground/50')} aria-hidden />
                {t(host.online ? 'online' : 'offline')}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </td></tr>)}
        </tbody>
      </table>
      <CardContent className="flex flex-col gap-3 border-t pt-4">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Smartphone className="size-4 text-muted-foreground" aria-hidden />
          {t('pair.phoneTitle')}
        </h3>
        <MobileStoreLinks />
      </CardContent>
    </Card>
  );
}

/** Signing DSH in to Teamwork on a computer: the plugin to install, the command to run, and the server where it is not the plugin's own. */
export function SignInSteps() {
  const locale = useSiteLocale();
  const t = useTranslations('team.overview.dsh');
  const server = window.location.origin;
  const code = (chunks: ReactNode) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em] text-foreground">{chunks}</code>;
  return (
    <div className="flex flex-col gap-2 text-sm text-muted-foreground">
      <span>{t.rich('signIn.install', { link: (chunks) => <a href={publicPath('/docs/install', locale)} className="text-foreground underline underline-offset-4">{chunks}</a> })}</span>
      <Command text={PLUGIN} />
      <span>{t('signIn.login')}</span>
      <Command text={LOGIN} />
      {/* The plugin signs in to the hosted service unless told otherwise: any other server is worth saying. */}
      {server !== PLUGIN_DEFAULT_SERVER && <span className="[overflow-wrap:anywhere]">{t.rich('signIn.server', { server, code })}</span>}
      <span className="text-xs">{t('signIn.waiting')}</span>
    </div>
  );
}

/** A text to type into DSH, with its copy button. */
function Command({ text }: { text: string }) {
  return (
    <span className="flex items-center gap-2 rounded-md border bg-muted py-1.5 pr-1.5 pl-3 font-mono text-sm text-foreground">
      <span className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap">{text}</span>
      <CopyButton text={text} />
    </span>
  );
}

/** A step's number, or its tick once done. */
export function Mark({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold',
        done ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground',
      )}
    >
      {done ? <Check className="size-3.5" /> : n}
    </span>
  );
}
