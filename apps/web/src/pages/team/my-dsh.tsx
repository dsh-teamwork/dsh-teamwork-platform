/**
 * My DSH (`/teams/{teamId}/my-dsh[/{hostId}[/{sessionId}]]`, docs/tech/relay.md, "My DSH in the web console"): the
 * member's own computers enabled for the current team, in Workspace. The computers fold out under My DSH in the console's
 * sidebar (`MyDshNav` in console-shell.tsx); the page is the one open. Its column beside the sidebar names it, opens its
 * settings (`/teams/{teamId}/my-dsh/{hostId}/settings`: its name, its native DSH Web, every phone and browser of the
 * member's paired with it, each removable, ADR 0048, the open team's plugins and skills as the computer has them,
 * each installed or removed there alone, ADR 0098, and removing the computer), and lists its sessions once this
 * browser is paired with it, grouped as DSH's own sidebar groups them. The column beside that pairs this browser (the code from the
 * computer's Teamwork panel, then the safety code), asks for the computer's PIN, and holds the conversation. An offline
 * computer can be removed itself, with every device paired to it. The computer's id in the address is its host id; the
 * relay is spoken to through this browser's pairing. With no computer in the address the page opens the one this
 * browser opened last, else the first online, else the first.
 *
 * The alarm clock beside the settings button opens the computer's automation tasks in the right column
 * (`/teams/{teamId}/my-dsh/{hostId}/tasks[/{taskId}]`, docs/tech/automation-tasks.md).
 *
 * The right column follows the computer's state, one at a time: offline (nothing else is possible), online but not
 * paired with this browser (pair), paired and connecting (its encrypted channel and PIN state not heard yet), the
 * channel failed (retry), its PIN asked (the gate), and only then a session, or a new one with the composer centred;
 * until then the column of sessions says which. The list of computers is read again every few seconds, so a computer
 * coming online or going away moves the page along by itself.
 */

import { AlarmClock, ArrowLeft, Check, ExternalLink, Laptop, Loader, Monitor, MonitorSmartphone, RotateCw, Settings, ShieldCheck, Smartphone, Trash2, WifiOff, type LucideIcon } from 'lucide-react';
import { useCallback, useMemo, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { HOST_OS_NAMES, normalizePairingCode, PAIRING_CODE_LENGTH, RelayError, type CatalogueItem, type Pairing } from '@dsh-teamwork/relay-client';
import { confirmAction } from '@/components/confirm';
import { twinOf } from '@/components/team/console-shell';
import { Button } from '@/components/ui/button';
import { CodePrompt, CodeSlots } from '@/components/ui/code-entry';
import { Input } from '@/components/ui/input';
import { browserCanJoin, desktopWebAddress, myComputers, relayFor, removeComputer, removeDevice, renameComputer, useComputersChanged, type MyComputer } from '@/lib/relay';
import { dshNavigationStart } from '@/lib/dsh-timing';
import { cn } from '@/lib/utils';

import { NoEnabledComputer, SignInSteps } from './connect-dsh';
import { Conversation, DshColumns, PageConfigurationContext, PinGate, Presence, SessionList, useComputer, useConfiguration, useWorkspaceProjection, useRelayError } from './dsh-session';
import { TasksPanel } from './dsh-tasks';
import { savePreview, workspacePreview } from '@/lib/session-preview';
import { teamWorkspaceIndex, ungroupedWorkspaceIndex } from '@/lib/team-workspaces';
import { computerInTeam } from '@/lib/computer-team';
import { useTeam } from './layout';

/** Where this browser keeps the computer it opened last, for My DSH opened with none in the address. */
const LAST_KEY = 'dsh-teamwork:my-dsh:last';

/**
 * One computer of the member's: its sessions in the column, beside the conversation or, with `settings`, its settings,
 * or with `tasks`, its automation tasks (dsh-tasks.tsx).
 */
export function MyDshPage({ settings = false, tasks = false }: { settings?: boolean; tasks?: boolean }) {
  const { team, me } = useTeam();
  const { hostId = '', sessionId = '', taskId = '' } = useParams();
  const t = useTranslations('team.myDsh');
  const navigate = useNavigate();
  const base = `/teams/${team.id}/my-dsh`;
  const [visit, setVisit] = useState(() => ({ hostId, start: dshNavigationStart() }));
  if (visit.hostId !== hostId) {
    // The automatic first-host redirect belongs to the original visit. Picking a different host starts a new one.
    setVisit({ hostId, start: visit.hostId ? dshNavigationStart() : visit.start });
  }
  const [allHosts, setHosts] = useState<MyComputer[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setHosts(await myComputers(me));
      setFailed(null);
    } catch {
      setFailed(t('loadFailed'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` is stable for a locale.
  }, [me]);
  useEffect(() => void load(), [load]);
  // Whether each computer is online changes on its own: read the list again when one comes or goes.
  useComputersChanged(me, load);

  const hosts = useMemo(() => allHosts?.filter(h => computerInTeam(h, team.id)) ?? null, [allHosts, team.id]);
  const disabledHere = allHosts?.some(h => h.id === hostId && !computerInTeam(h, team.id));
  const host = hosts?.find((h) => h.id === hostId);
  // No computer in the address: open the one opened here last, else the first online, else the first, keeping what
  // the address asks of a new session there (`?model=`).
  const { search, state } = useLocation();
  useEffect(() => {
    if (hostId || !hosts?.length) return;
    let last: string | null = null;
    try {
      last = localStorage.getItem(LAST_KEY);
    } catch {
      // A browser that keeps nothing opens the first online.
    }
    const ready = state?.question ? hosts.filter(h => h.online && h.pairings.some(p => p.current && p.status === 'confirmed')) : [];
    const choices = ready.length ? ready : hosts;
    const pick = choices.find((h) => h.id === last) ?? choices.find((h) => h.online) ?? choices[0]!;
    navigate(`${base}/${pick.id}${search}`, { replace: true, state });
  }, [hostId, hosts, base, navigate, search, state]);
  useEffect(() => {
    if (!host) return;
    try {
      localStorage.setItem(LAST_KEY, host.id);
    } catch {
      // Nothing to remember it in.
    }
  }, [host]);

  if (disabledHere) return <section className="m-auto max-w-lg px-4 py-10 text-center"><p role="status" className="text-sm text-muted-foreground">{t('teamDisabled', { team: team.name })}</p></section>;
  // No computer has signed in yet: no column of sessions, only how to sign one in, the same steps as Home's
  // (./connect-dsh.tsx). The list is read again meanwhile, so the page opens the computer once it signs in.
  if (allHosts?.length && hosts?.length === 0) return <section className="m-auto max-w-lg px-4 py-10 text-center"><NoEnabledComputer /></section>;
  if (hosts?.length === 0) {
    return (
      <section className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-10 md:py-16">
        {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
        <Laptop className="size-8 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">{t('introTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('none')}</p>
        </div>
        <SignInSteps />
      </section>
    );
  }

  if (!host) return <section className="m-auto flex max-w-lg flex-col items-center gap-3 py-10 text-center">
    {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
    <Laptop className="size-8 text-muted-foreground" aria-hidden /><h2 className="text-xl font-semibold tracking-tight">{t('introTitle')}</h2>
    <p className="text-sm text-muted-foreground">{t('intro')}</p>
  </section>;
  return <ComputerPage key={JSON.stringify([me, team.id, hostId])} {...{settings,tasks,host,hosts,failed,base,load,sessionId,taskId,visit}} />;
}

function ComputerPage({settings,tasks,host,hosts,failed,base,load,sessionId,taskId,visit}: {
  settings:boolean; tasks:boolean; host:MyComputer; hosts:MyComputer[] | null; failed:string | null; base:string;
  load:()=>Promise<void>; sessionId:string; taskId:string; visit:{ start:number };
}) {
  const { team, teams } = useTeam();
  const location = useLocation();
  const t = useTranslations('team.myDsh');
  const tt = useTranslations('team.dsh');
  const navigate = useNavigate();
  // This browser's own confirmed pairing with the computer; the relay is spoken to through it, and only while the
  // computer is online, since nothing on the other side could answer otherwise.
  const paired = host?.pairings.find((p) => p.current && p.status === 'confirmed')?.id ?? '';
  const computerId = host?.online ? paired : '';
  const { sessions: allSessions, preview: allPreview, cachedWorkspaces, cacheScope, completionUnread, pin, failed: unreachable, canRetry, reload, locked } = useComputer(computerId, settings || tasks ? '' : sessionId);
  // The relay saying the computer cannot be reached is news the list may not have yet: read it again now.
  useEffect(() => {
    if (unreachable) void load();
  }, [unreachable, load]);
  // Ready once the computer answered: its sessions read, or its PIN state says unlocked. Until then it is connecting.
  const ready = computerId !== '' && !locked && (allSessions !== null || pin?.kind === 'unlocked');
  const showConversation = ready && !unreachable && !settings && !tasks;
  const [attempt, retry] = useState(0);
  const active = ready && !unreachable;
  // An online listing alone does not mean this browser reached the computer.
  const [answeredPairing, setAnsweredPairing] = useState('');
  if (active && answeredPairing !== computerId) setAnsweredPairing(computerId);
  const interrupted = paired !== '' && paired === answeredPairing;
  const configurationSession = settings || tasks ? '' : sessionId;
  const pageConfig = useConfiguration(computerId, configurationSession, active, attempt, true);
  const [,, inventoryFailed, inventory] = pageConfig;
  // Team assignments belong to this computer, not to a session. This page is keyed by account/team/host;
  // also discard its in-memory evidence on disconnect, lock, or a change of browser pairing.
  const evidenceKey = active ? computerId : '';
  const scope = useMemo(() => inventory && ({teamDirectories:inventory.teamDirectories, dedicatedDirectories:inventory.dedicatedDirectories}), [inventory]);
  const [evidence, setEvidence] = useState<{key:string; signature?:string; directories?:NonNullable<typeof scope>; created?:{id:string;path:string}}>({key:evidenceKey});
  const signature = scope && JSON.stringify(scope);
  if (evidence.key !== evidenceKey) setEvidence({key:evidenceKey});
  else if (active && scope && signature !== evidence.signature) setEvidence({...evidence,signature:signature!,directories:scope});
  const sameComputer = active && evidence.key === evidenceKey ? evidence : undefined;
  const directories = active ? scope ?? sameComputer?.directories : undefined;
  const created = sameComputer?.created?.id === sessionId ? sameComputer.created : undefined;
  const liveRegistry = useWorkspaceProjection(active ? computerId : '');
  useEffect(() => {
    if (cacheScope && liveRegistry) savePreview(cacheScope, liveRegistry, workspacePreview);
  }, [cacheScope, liveRegistry]);
  const index = useMemo(() => directories && teamWorkspaceIndex(liveRegistry, directories, team.id), [directories, liveRegistry, team.id]);
  const listIndex = useMemo(() => index ?? ungroupedWorkspaceIndex(liveRegistry), [index, liveRegistry]);
  const previewIndex = useMemo(() => !liveRegistry && cacheScope && cachedWorkspaces
    ? directories ? teamWorkspaceIndex(cachedWorkspaces, directories, team.id) : ungroupedWorkspaceIndex(cachedWorkspaces)
    : listIndex, [directories, liveRegistry, cacheScope, cachedWorkspaces, team.id, listIndex]);
  const sessions = useMemo(() => allSessions?.filter(listIndex.allowed) ?? null, [listIndex, allSessions]);
  const preview = useMemo(() => allPreview?.filter(previewIndex.allowed) ?? null, [previewIndex, allPreview]);
  const session = sessions?.find(s => s.id === sessionId);
  const workspace = index?.workspaceFor(sessionId, allSessions?.find(s => s.id === sessionId)?.marks);
  const needSessionPath = !!(showConversation && sessionId && index?.hasForeign && !workspace);
  const path = workspace?.path ?? (inventory?.current?.sessionId === sessionId ? inventory.current.cwd : created?.path);
  const foreign = index?.owners(path) ?? [];
  const owner = teams?.find(t => foreign.includes(t.id));
  const blocked = !!sessionId && foreign.length > 0;
  const resolving = !directories || (needSessionPath && !path);
  const twin = host ? twinOf(hosts ?? [], host) : null;
  // Why the column lists no sessions yet; the right column says what to do about it.
  const unavailable = !host.online
      ? t('offlineList')
      : !computerId
        ? t('pairList')
        : locked
          ? tt('locked')
          : unreachable
            ? t('unreachableList')
            : !ready
              ? t('connectingList')
              : undefined;


  return (
    <DshColumns
      contained={!showConversation}
      header={<ColumnHeader host={host} twin={twin} paired={paired !== ''} settings={settings} tasks={unavailable ? null : tasks} base={base} />}
      list={(onPick) =>
          <SessionList directories={directories} preview={preview} scopedProjection={(preview ? previewIndex : listIndex).projection} cacheScope={cacheScope} startedAt={visit.start} computerId={computerId} base={`${base}/${host.id}`} unavailable={unavailable} sessions={sessions} completionUnread={completionUnread} sessionId={settings || tasks ? '' : sessionId} onPick={onPick} />
      }
    >
      {!showConversation && failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
      {settings ? (
        <SettingsView
          host={host}
          computerId={ready && !unreachable ? computerId : ''}
          back={`${base}/${host.id}`}
          changed={() => void load()}
          removed={() => {
            void load();
            navigate(base);
          }}
        />
      ) : ready && !unreachable && tasks ? (
        <TasksPanel computerId={computerId} base={`${base}/${host.id}/tasks`} sessionsBase={`${base}/${host.id}`} taskId={taskId} sessions={sessions} />
      ) : showConversation && blocked ? (
        <section className="m-auto max-w-lg px-4 py-10 text-center text-sm">
          <p role="status">{owner ? t('sessionOtherTeam', {team:owner.name}) : t('sessionOtherTeamUnknown')}</p>
          {owner && <Link className="mt-3 inline-block font-medium text-brand hover:underline" to={`/teams/${encodeURIComponent(owner.id)}/my-dsh/${encodeURIComponent(host.id)}/${encodeURIComponent(sessionId)}${location.search}${location.hash}`}>{t('openTeam', {team:owner.name})}</Link>}
        </section>
      ) : showConversation && resolving ? (
        <section className="m-auto max-w-lg px-4 py-10 text-center text-sm" role="status">
          {inventoryFailed || (!!inventory && needSessionPath && !path) ? <>{t('scopeUnavailable')} <Button size="sm" variant="ghost" onClick={() => retry(a => a+1)}>{t('retry')}</Button></> : <Loader className="size-4 animate-spin" aria-label={t('checkingWorkspace')} />}
        </section>
      ) : showConversation ? (
        <PageConfigurationContext.Provider value={{computerId, sessionId:configurationSession, value:pageConfig}}><Conversation
          key={computerId}
          cacheScope={cacheScope}
          computerId={computerId}
          sessionId={sessionId}
          title={session?.title || tt('untitled')}
          name={host.name}
          notice={failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
          sessions={sessions}
          tasks={`${base}/${host.id}/tasks`}
          started={(id, path, detached) => {
            if (path) setEvidence(old => old.key === evidenceKey ? {...old,created:{id,path}} : old);
            void reload(true); navigate(`${base}/${host.id}/${id}`, { state: detached ? null : location.state });
          }}
        /></PageConfigurationContext.Provider>
      ) : (
        <>
          <HostHeader host={host} twin={twin} />
          {!host.online ? (
            <State icon={WifiOff} title={t(interrupted ? 'interruptedTitle' : 'offlineTitle', { name: host.name })} body={t(paired ? 'offlineHelp' : 'offlineUnpairedHelp')}>
              <RemoveComputer
                host={host}
                removed={() => {
                  void load();
                  navigate(base);
                }}
              />
            </State>
          ) : !computerId ? (
            <Pair
              host={host}
              paired={(pairedHost) => {
                void load();
                // The code may have come from another record of the member's (one with the same name): open that one.
                if (pairedHost && pairedHost !== host.id) navigate(`${base}/${pairedHost}`);
              }}
            />
          ) : locked ? (
            <PinGate computerId={computerId} state={pin} lockedHint={t('lockedHint')} />
          ) : unreachable ? (
            <State icon={WifiOff} title={t('unreachableTitle', { name: host.name })} body={unreachable}>
              {canRetry && <Button variant="outline" onClick={() => void reload()}>
                <RotateCw className="size-4" aria-hidden />
                {t('retry')}
              </Button>}
            </State>
          ) : (
            <State icon={Loader} spin title={t('connecting', { name: host.name })} body={t('connectingHelp')} />
          )}
        </>
      )}
    </DshColumns>
  );
}

/** One of the square buttons at the end of the column's header; `open` marks the page it opens as the one shown. */
const headerButton = (open: boolean) => cn(
  'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
  open && 'border-brand text-foreground',
);

/**
 * The open computer atop its column of sessions: its name, and under it whether it is online, its system and whether
 * this browser is paired with it; at its end, its automation tasks while the computer can be reached (`tasks` null
 * otherwise, true while they are shown) and its settings.
 */
function ColumnHeader({ host, twin, paired, settings, tasks, base }: { host: MyComputer; twin: string | null; paired: boolean; settings: boolean; tasks: boolean | null; base: string }) {
  const t = useTranslations('team.myDsh');
  const tt = useTranslations('team.tasks');
  const note = [host.os ? HOST_OS_NAMES[host.os] : null, paired ? null : t('notPairedShort')].filter(Boolean).join(' · ');
  return (
    <div className="flex items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h1 className="flex min-w-0 items-baseline gap-1.5 text-lg font-semibold tracking-tight">
          <span className="truncate">{host.name}</span>
          {twin && <span className="shrink-0 font-mono text-xs font-normal text-muted-foreground">{twin}</span>}
        </h1>
        <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <Presence online={host.online} />
          {note && <span aria-hidden>·</span>}
          {note && <span className="truncate">{note}</span>}
        </p>
      </div>
      {tasks !== null && (
        <Link
          to={tasks ? `${base}/${host.id}` : `${base}/${host.id}/tasks`}
          aria-label={tt('title')}
          title={tt('title')}
          aria-current={tasks ? 'page' : undefined}
          className={headerButton(tasks)}
        >
          <AlarmClock className="size-4" aria-hidden />
        </Link>
      )}
      <Link
        to={settings ? `${base}/${host.id}` : `${base}/${host.id}/settings`}
        aria-label={t('settings')}
        title={t('settings')}
        aria-current={settings ? 'page' : undefined}
        className={headerButton(settings)}
      >
        <Settings className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

/**
 * Opens the computer's native DSH Web in a new tab through a one-time ticket (platform ADR 0064). The tab opens on the
 * click itself, since a browser blocks one opened after the ticket's request; it is pointed at the ticket once it
 * comes, without a way back to this page, and closed if none does.
 */
function OpenNativeWeb({ host, returnTo }: { host: MyComputer; returnTo: string }) {
  const t = useTranslations('team.myDsh');
  const [opening, setOpening] = useState(false);
  async function open() {
    setOpening(true);
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    try {
      const address = await desktopWebAddress(host.id, returnTo);
      if (tab) tab.location.replace(address);
      else window.location.assign(address);
    } catch {
      tab?.close();
      toast.error(t('openWebFailed'));
    } finally {
      setOpening(false);
    }
  }
  return (
    <Button variant="outline" disabled={opening} onClick={() => void open()}>
      <ExternalLink className="size-4" aria-hidden />
      {t('openWeb')}
    </Button>
  );
}

/** A state of the open computer in which nothing can be done here but wait, or what `children` offers. */
function State({ icon: Icon, spin, title, body, children }: { icon: LucideIcon; spin?: boolean; title: string; body: string; children?: ReactNode }) {
  return (
    <section role="status" className="m-auto flex max-w-md flex-col items-center gap-3 py-10 text-center">
      <Icon className={cn('size-8 text-muted-foreground', spin && 'animate-spin')} aria-hidden />
      <h3 className="text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h3>
      <p className="text-sm text-muted-foreground">{body}</p>
      {children}
    </section>
  );
}

/**
 * Signs a computer out and forgets it with every device paired to it, connected or not (ADR 0060): one lost or no
 * longer used, or a record left by signing in again.
 */
function RemoveComputer({ host, removed }: { host: MyComputer; removed: () => void }) {
  const { me } = useTeam();
  const t = useTranslations('team.myDsh');
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!(await confirmAction(t('removeComputerConfirm', { name: host.name }), { destructive: true }))) return;
    setBusy(true);
    try {
      await removeComputer(me, host);
      toast.success(t('computerRemoved'));
      removed();
    } catch {
      toast.error(t('removeComputerFailed'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="outline" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => void remove()}>
      <Trash2 className="size-4" aria-hidden />
      {t('removeComputer')}
    </Button>
  );
}

/** The open computer: its name, and under it its system and DSH, on the left; whether it is online on the right. */
function HostHeader({ host, twin }: { host: MyComputer; twin: string | null }) {
  const t = useTranslations('team.myDsh');
  const format = useFormatter();
  const facts = [
    host.os ? HOST_OS_NAMES[host.os] : null,
    host.dshVersion ? t('version', { version: host.dshVersion }) : null,
    host.pluginVersion ? t('pluginVersion', { version: host.pluginVersion }) : null,
    twin,
  ].filter(Boolean);
  return (
    <header className="flex items-start justify-between gap-4 border-b pb-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">{host.name}</h2>
        {facts.length > 0 && <p className="text-xs text-muted-foreground">{facts.join(' · ')}</p>}
      </div>
      <span className={cn('mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-medium', host.online ? 'bg-success/10' : 'bg-muted')}>
        <Presence
          online={host.online}
          label={host.online ? undefined : t('lastSeenShort', { time: format.relativeTime(new Date(host.lastSeenAt), new Date()) })}
        />
      </span>
    </header>
  );
}

/**
 * The computer's settings: its name, its native DSH Web while it offers it, every phone and browser of the member's
 * paired with it, each removable (ADR 0048), and the computer itself, which removing signs out of Teamwork (ADR 0060).
 */
function SettingsView({ host, computerId, back, changed, removed }: { host: MyComputer; computerId: string; back: string; changed: () => void; removed: () => void }) {
  const { me } = useTeam();
  const t = useTranslations('team.myDsh');
  const format = useFormatter();
  const [busy, setBusy] = useState(false);
  async function remove(device: MyComputer['pairings'][number]) {
    if (!(await confirmAction(t('revokeConfirm', { device: device.deviceName, name: host.name }), { destructive: true }))) return;
    setBusy(true);
    try {
      // This browser's own pairing tells the desktop first; any other goes through the relay alone.
      if (device.current) await relayFor(me).revokeComputer(device.id);
      else await removeDevice(device.id);
      toast.success(t('revoked'));
      changed();
    } catch {
      toast.error(t('revokeFailed'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-4 text-sm">
      <header className="flex flex-col gap-1.5">
        <Link to={back} className="flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden />
          <span className="[overflow-wrap:anywhere]">{host.name}</span>
        </Link>
        <h2 className="text-xl font-semibold tracking-tight">{t('settings')}</h2>
      </header>
      <Rename host={host} renamed={changed} />
      <section className="flex flex-col items-start gap-2 border-t pt-4">
        <h3 className="font-semibold">{t('webTitle')}</h3>
        <p className="text-muted-foreground">{host.webOnline ? t('webHelp') : t('webOff')}</p>
        {host.webOnline && <OpenNativeWeb host={host} returnTo={back} />}
      </section>
      <TeamCatalogue computerId={computerId} />
      <header className="flex flex-col gap-1 border-t pt-4">
        <h3 className="font-semibold">{t('devicesTitle')}</h3>
        <p className="text-muted-foreground">{t('devicesHelp')}</p>
      </header>
      {host.pairings.length === 0 && <p className="text-muted-foreground">{t('noDevices')}</p>}
      <ul className="flex flex-col rounded-lg border px-4 empty:hidden">
        {host.pairings.map((device) => {
          const Icon = device.current ? Monitor : Smartphone;
          return (
            <li key={device.id} className="flex items-center gap-3 border-b py-2 last:border-b-0">
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">
                  {device.deviceName}
                  {device.current && <span className="ml-2 text-xs text-muted-foreground">{t('thisBrowser')}</span>}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {[
                    device.status === 'pending' ? t('pending') : null,
                    device.lastUsedAt ? t('lastUsed', { time: format.relativeTime(new Date(device.lastUsedAt), new Date()) }) : t('neverUsed'),
                    device.push ? t('push') : null,
                  ].filter(Boolean).join(' · ')}
                </span>
              </span>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void remove(device)}>{t('revoke')}</Button>
            </li>
          );
        })}
      </ul>
      <section className="flex flex-col items-start gap-2 border-t pt-4">
        <p className="text-muted-foreground">{t('removeComputerHelp')}</p>
        <RemoveComputer host={host} removed={removed} />
      </section>
    </div>
  );
}

/**
 * The open team's plugins and skills installed on this computer (ADR 0098), read through the
 * computer's own plugin. The browser only shows them: installing, following and removing are done in the computer's
 * Teamwork panel in DSH (ADR 0106). `computerId` is empty until this browser reaches the computer, paired and unlocked.
 */
function TeamCatalogue({ computerId }: { computerId: string }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.myDsh');
  const tn = useTranslations('team.nav');
  const word = useRelayError();
  const [items, setItems] = useState<CatalogueItem[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!computerId) return;
    try {
      setItems(await relayFor(me).listCatalogue(computerId, team.id));
      setFailed(null);
    } catch (error) {
      // A plugin from before per-computer installs refuses the call.
      setFailed(error instanceof RelayError && error.code === 'configuration_unsupported' ? t('catalogueTooOld') : word(error, 'read'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `word` and `t` are fresh closures each render.
  }, [computerId, me, team.id]);

  useEffect(() => {
    setItems(null);
    setFailed(null);
    void load();
  }, [load]);

  const installed = items?.filter((item) => item.installed);

  return (
    <section className="flex flex-col gap-2 border-t pt-4">
      <h3 className="font-semibold">{t('catalogueTitle', { team: team.name })}</h3>
      <p className="text-muted-foreground">{computerId ? t('catalogueHelp') : t('catalogueClosed')}</p>
      {failed && <p role="alert" className="text-destructive">{failed}</p>}
      {computerId && !failed && items === null && <Loader className="size-4 animate-spin text-muted-foreground" aria-hidden />}
      {installed?.length === 0 && <p className="text-muted-foreground">{t('catalogueEmpty')}</p>}
      {/* One list per kind, in the order the console and the DSH panel give each its own page. */}
      {KIND_ORDER.map((kind) => {
        const ofKind = installed?.filter((item) => item.kind === kind) ?? [];
        return ofKind.length === 0 ? null : (
          <div key={kind} className="flex flex-col gap-1.5">
            <h4 className="text-sm font-medium text-muted-foreground">{tn(KIND_LABEL[kind])}</h4>
            <ul className="flex flex-col rounded-lg border px-4">
              {ofKind.map((item) => {
                const pinned = item.installed?.mode === 'pinned' ? item.installed.version : 0;
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 border-b py-2 last:border-b-0">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{item.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {[
                          item.author || null,
                          item.recommended > 0 ? t('catalogueRecommended', { version: item.recommended }) : null,
                          pinned ? t('cataloguePinned', { version: pinned }) : t('catalogueLatest'),
                          item.withdrawn ? t('catalogueWithdrawn') : null,
                          t('catalogueUsers', { count: item.users }),
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

const KIND_ORDER = ['plugin', 'skill'] as const;
const KIND_LABEL = { plugin: 'plugins', skill: 'skills' } as const;

/** The computer's name, as the console, the phones and native DSH Web's bar show it; it holds when it reconnects. */
function Rename({ host, renamed }: { host: MyComputer; renamed: () => void }) {
  const t = useTranslations('team.myDsh');
  const [name, setName] = useState(host.name);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(host.name), [host.name]);
  const next = name.trim();
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await renameComputer(host.id, next);
      toast.success(t('renamed'));
      renamed();
    } catch {
      toast.error(t('renameFailed'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="flex flex-col gap-2" onSubmit={(event) => void submit(event)}>
      <label htmlFor="computer-name" className="font-semibold">{t('nameLabel')}</label>
      <div className="flex max-w-md gap-2">
        <Input id="computer-name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
        <Button type="submit" variant="outline" disabled={busy || next === '' || next === host.name}>{t('saveName')}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('nameHelp')}</p>
    </form>
  );
}

/**
 * Pairs this browser with the computer as the phone app pairs (docs/tech/relay.md, "Pairing"): the code its Teamwork
 * panel shows, then the safety code both screens show, compared by the member, then the desktop's approval.
 */
function Pair({ host, paired }: { host: MyComputer; paired: (hostId: string | undefined) => void }) {
  const { me } = useTeam();
  const t = useTranslations('team.myDsh');
  const word = useRelayError();
  const relay = relayFor(me);
  const [code, setCode] = useState('');
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [matched, setMatched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const pending = pairing?.status === 'pending' ? pairing.id : null;

  // While the pairing waits, read it again: its safety code arrives, then the desktop's answer.
  useEffect(() => {
    if (!pending) return;
    let live = true;
    const check = async () => {
      try {
        const next = await relay.getPairing(pending);
        if (!live) return;
        if (!next || next.verificationError) {
          // Refused, or the encrypted channel to the computer failed before it accepted: start again with a new code.
          setPairing(null);
          setMatched(false);
          setCode('');
          setFailed(t(next ? 'pairFailed' : 'refused'));
        } else {
          setPairing(next);
          if (next.status === 'confirmed') paired((await relay.listComputers()).find((c) => c.id === next.id)?.hostId);
        }
      } catch (error) {
        if (live) setFailed(word(error, 'read'));
      }
    };
    void check();
    const timer = setInterval(() => void check(), 2000);
    return () => {
      live = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `t`, `word` and `paired` are fresh closures each render.
  }, [relay, pending]);

  // A full code is sent at once, as the phone app does; the button sends it again after a failure.
  async function submit(value: string) {
    if (busy || value.length !== PAIRING_CODE_LENGTH) return;
    if (!(await browserCanJoin())) return setFailed(t('browserUnsupported'));
    setBusy(true);
    setFailed(null);
    try {
      setPairing(await relay.pair(value, t('deviceName')));
    } catch (error) {
      setFailed(error instanceof RelayError && error.code === 'not_found' ? t('invalidCode') : word(error, 'write'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmMatch(id: string) {
    try {
      await relay.confirmPairing(id);
      setMatched(true);
    } catch (error) {
      setFailed(word(error, 'write'));
    }
  }

  const error = failed && <p role="alert" className="text-sm text-destructive">{failed}</p>;
  if (!pairing)
    return (
      <CodePrompt icon={MonitorSmartphone} title={t('pairTitle', { name: host.name })} hint={t('pairHelp')}>
        <form
          className="flex w-full flex-col items-center gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(code);
          }}
        >
          <CodeSlots
            label={t('code')}
            length={PAIRING_CODE_LENGTH}
            // The panel shows the code in two halves ("PQP WGG"): the boxes split where it does.
            group={PAIRING_CODE_LENGTH / 2}
            value={code}
            disabled={busy}
            // The space a pasted code keeps goes first, then the length is held.
            onChange={(raw) => {
              const next = normalizePairingCode(raw).slice(0, PAIRING_CODE_LENGTH);
              setCode(next);
              setFailed(null);
              if (next.length === PAIRING_CODE_LENGTH && next !== code) void submit(next);
            }}
          />
          {error}
          <Button type="submit" className="h-11 w-full" disabled={busy || code.length !== PAIRING_CODE_LENGTH}>
            {busy && <Loader className="size-4 animate-spin" aria-hidden />}
            {busy ? t('pairing') : t('pair')}
          </Button>
        </form>
      </CodePrompt>
    );
  if (!pairing.safetyCode)
    return (
      <CodePrompt icon={MonitorSmartphone} title={t('pairTitle', { name: host.name })} hint={t('connectingHelp')}>
        <Loader className="size-5 animate-spin text-muted-foreground" role="status" aria-label={t('pairing')} />
        {error}
      </CodePrompt>
    );
  return (
    <CodePrompt icon={ShieldCheck} title={t('safetyTitle')} hint={t('safetyHelp')}>
      <div className="flex w-full flex-col gap-4 rounded-2xl border bg-card p-5 shadow-xs">
        <p className="font-mono text-3xl font-semibold tracking-widest select-all">{pairing.safetyCode}</p>
        {matched ? (
          <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader className="size-4 animate-spin" aria-hidden />
            {t('waitingApproval')}
          </p>
        ) : (
          <Button className="h-11" onClick={() => void confirmMatch(pairing.id)}>
            <Check className="size-4" aria-hidden />
            {t('matches')}
          </Button>
        )}
      </div>
      {error}
    </CodePrompt>
  );
}
