import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { useTranslations } from 'use-intl';
import { createPreviewRead, parseReferences, referenceTeam, parseSlashInput, slashActionNames, slashCandidates, type CommandCatalog, type SessionConfiguration, type SkillContext, type SlashActionName, type SlashPort } from '@dsh-teamwork/relay-client';
import { Check, ChevronDown, LockKeyhole, Users } from 'lucide-react';
import { TeamIcon } from '@/components/team-icon';
import { DropdownMenu } from 'radix-ui';
import { cn } from '@/lib/utils';
import { CrossTeamDialog } from './session-cross-team';

function otherTeams(binding: SkillContext) {
  return binding.fixed && binding.teamId ? binding.crossTeams?.filter(item => item.id !== binding.teamId) ?? [] : [];
}

export interface SlashOptions {
  relay: Partial<SlashPort>;
  computerId: string;
  sessionId: string;
  config?: SessionConfiguration | null;
  running: boolean;
  prepare: () => Promise<boolean>;
  actions: Partial<Record<Exclude<SlashActionName, 'help'> | 'permission', () => void>>;
}

/** Only plain messages can reach the queue, file upload and prompt paths. A slash selection edits a draft, never sends it. */
export function useSlash(options: SlashOptions | undefined, text: string, setText: (value: string) => void,
  area: RefObject<HTMLTextAreaElement | null>, disabled: boolean, files: boolean) {
  const t = useTranslations('team.dsh.slash');
  const id = useId();
  const [highlight, setHighlight] = useState<string>();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [explicit, setExplicit] = useState(false);
  const [literal, setLiteral] = useState(false);
  const [chosen, setChosen] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [crossId, setCrossId] = useState('');
  const [refresh, setRefresh] = useState(0);
  const submitting = useRef(false);
  const request = useRef<{ key: string; requestId: string } | null>(null);
  const { relay, sessionId, computerId, config, actions, running } = options ?? {};
  const aliases = { compact: [t('alias.compact')], goal: [t('alias.goal')], plan: [t('alias.plan')], permission: [t('alias.permission')] };
  const input = explicit && text.startsWith('/teamwork ')
    ? parseSlashInput(text.slice('/teamwork '.length), { selectedSkill: 'teamwork' }) : parseSlashInput(text, { aliases });
  const special = !literal && input.kind !== 'message';
  const skill = special && input.kind === 'skill';
  const available = !!(config?.teamworkSkillV1 && relay?.skillContext && relay.selectSkillTeam && relay.invokeSkill);
  const native = !!(config?.nativeCommandsV1 && relay?.commandCatalog && relay.executeCommand);
  const { model, cwd, agentPreset } = config?.current ?? {};
  const readContext = skill && available;
  const scope = useMemo(() => ({ relay, computerId, sessionId, native, available, model: model?.model, provider: model?.provider,
    cwd, agentPreset,
    catalog: createPreviewRead<CommandCatalog['commands']>(), context: createPreviewRead<SkillContext>() }),
  [relay, computerId, sessionId, native, available, model?.model, model?.provider, cwd, agentPreset]);
  const [catalogPreview, setCatalogPreview] = useState<{ scope: typeof scope; names: CommandCatalog['commands'] }>();
  const commands = catalogPreview?.scope === scope ? catalogPreview.names : [];
  const opening = useMemo(() => ({ scope, readContext, refresh }), [scope, readContext, refresh]);
  const liveOpening = useRef<typeof opening | null>(null);
  useLayoutEffect(() => {
    liveOpening.current = opening;
    return () => { liveOpening.current = null; };
  }, [opening]);
  const [confirmed, setConfirmed] = useState<{ opening: typeof opening; context: SkillContext }>();
  const binding = confirmed?.opening === opening ? confirmed.context : undefined;
  const preview = confirmed?.opening.scope === scope && confirmed.context.fixed ? referenceTeam(confirmed.context) : undefined;
  const openAfterPrepare = useRef(false);
  async function prepareTeam() {
    if (submitting.current || !options || files) return;
    submitting.current = true;
    setPending(true);
    openAfterPrepare.current = true;
    try { await options.prepare(); }
    catch { setNotice(t('contextFailed')); openAfterPrepare.current = false; }
    finally { submitting.current = false; setPending(false); }
  }
  useEffect(() => {
    let active = true;
    setChoosing(false);
    setCrossId('');
    setChosen('');
    if (readContext && relay?.skillContext && computerId && sessionId) {
      void scope.context(() => relay.skillContext!(computerId, sessionId)).then(context => {
        if (!active) return;
        setConfirmed({ opening, context });
        if (openAfterPrepare.current && ((!context.fixed && context.teams.length > 1) ||
          (relay.crossTeamTask && otherTeams(context).length))) setChoosing(true);
        openAfterPrepare.current = false;
        setChosen(context.teamId ?? (!context.fixed && context.teams.length === 1 ? context.teams[0].id : ''));
      }, () => { if (active) { setConfirmed(undefined); setNotice(t('contextFailed')); } });
    }
    return () => { active = false; };
  }, [readContext, computerId, sessionId, relay, scope, opening, t]);
  useEffect(() => {
    let active = true;
    if (open && native && computerId && sessionId && relay?.commandCatalog) {
      void scope.catalog(async () => (await relay.commandCatalog!(computerId, sessionId)).commands).then(
        names => { if (active) setCatalogPreview({ scope, names }); },
        () => { if (active) setCatalogPreview(undefined); });
    }
    return () => { active = false; };
  }, [open, native, computerId, sessionId, relay, scope]);

  const catalog = [
    { name: 'teamwork', group: 'skills' },
    ...(native && sessionId ? commands.map(name => ({ name, group: 'native', aliases: aliases[name] })) : []),
    ...(actions?.permission ? [{ name: 'permission', group: 'native', aliases: aliases.permission }] : []),
    ...slashActionNames.filter(name => name === 'help' || actions?.[name]).map(name => ({ name, group: 'actions' })),
  ].map(item => ({ ...item, description: t(`names.${item.name}`) }));
  const matches = open ? slashCandidates(special && /^\/\S*$/.test(text) ? text : '/', catalog) : [];
  const selected = Math.max(0, matches.findIndex(item => item.name === highlight));
  useEffect(() => {
    if (open) document.getElementById(`${id}-${selected}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [id, open, selected]);
  function edit(value: string, selectedSkill = false) {
    setText(value);
    setLiteral(false);
    setExplicit(selectedSkill || (explicit && value.startsWith('/teamwork ')));
    setNotice('');
    setHighlight(undefined);
    setOpen(value !== '/teamwork' && /^\/[^\s/\\]*$/.test(value));
  }
  function pick(name: string) {
    const body = !special ? text : text.replace(/^\/\S*\s*/, '');
    edit(`/${name} ${body}`, name === 'teamwork');
    setOpen(false);
    area.current?.focus();
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return true;
    if (!open || event.shiftKey || disabled || pending) return false;
    if (event.key === 'Escape') setOpen(false);
    else if (!matches.length) return false;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') setHighlight(matches[(selected + (event.key === 'ArrowUp' ? -1 : 1) + matches.length) % matches.length].name);
    else if (event.key === 'Tab' || event.key === 'Enter') pick(matches[selected].name);
    else return false;
    event.preventDefault();
    return true;
  }
  const team = binding?.teams.find(item => item.id === chosen);
  async function submit() {
    if (disabled || pending || submitting.current || crossId) return;
    setOpen(false);
    if (input.kind === 'menu' || (input.kind === 'action' && input.name === 'help')) {
      edit('/');
      area.current?.focus();
      return;
    }
    if (input.kind === 'legacy' || input.kind === 'unknown' || input.kind === 'message') return;
    if (input.kind === 'action' || (input.kind === 'native' && input.name === 'permission')) {
      const action = input.kind === 'native' ? actions?.permission : input.name === 'help' ? undefined : actions?.[input.name];
      if (input.rawInput.trim()) return setNotice(t('noArgs'));
      if (!action) return setNotice(t('unavailable'));
      if (input.name === 'new' && files) return setNotice(t('files'));
      edit('');
      action();
      return;
    }
    if (input.kind === 'skill' && !input.prompt) { pick('teamwork'); return; }
    if (running) return setNotice(t('busy'));
    if (files) return setNotice(t('files'));
    if (!relay || !computerId || !options) return setNotice(t('unavailable'));
    setNotice('');
    submitting.current = true;
    setPending(true);
    let dispatched = false;
    try {
      const awaitingTeam = input.kind === 'skill' && !binding && preview;
      let verified = binding;
      if (sessionId && (awaitingTeam || parseReferences(text).some(ref => ref.kind === 'knowledge' || ref.kind === 'artifact'))) {
        const actual = awaitingTeam ? await scope.context(() => relay.skillContext!(computerId, sessionId))
          : await relay.skillContext?.(computerId, sessionId);
        if (liveOpening.current !== opening) return;
        if (!actual?.fixed || !referenceTeam(actual) || (input.kind === 'skill' && (team ?? preview)?.id !== actual.teamId) ||
            (awaitingTeam && (actual.modelLabel !== confirmed?.context.modelLabel || actual.requiresDisclosure))) return setNotice(t('changed'));
        if (awaitingTeam) verified = actual;
      }
      if (input.kind === 'skill') {
        const binding = verified;
        const team = binding?.teams.find(item => item.id === (awaitingTeam ? awaitingTeam.id : chosen));
        if (!available || !relay.invokeSkill || !relay.selectSkillTeam) return setNotice(t('unavailable'));
        if (!sessionId) { await options.prepare(); return; }
        if (!binding) { setRefresh(n => n + 1); return; }
        if (!team) {
          if (!binding.fixed && binding.teams.length) setChoosing(true);
          else setNotice(t('noTeam'));
          return;
        }
        const key = JSON.stringify([computerId, sessionId, team.id, input.prompt]);
        let receipt;
        if (request.current?.key === key) {
          // A lost acknowledgement must never turn a second click into a second write.
          dispatched = true;
          receipt = await relay.skillStatus?.(computerId, sessionId, request.current.requestId);
        } else {
          const current = binding.teamId === team.id && !binding.requiresDisclosure ? binding
            : await relay.selectSkillTeam(computerId, sessionId, team.id, binding.revision);
          if (current.teamId !== team.id || current.modelLabel !== binding.modelLabel || current.requiresDisclosure) {
            setRefresh(n => n + 1);
            return setNotice(t('changed'));
          }
          const requestId = crypto.randomUUID();
          request.current = { key, requestId };
          dispatched = true;
          receipt = await relay.invokeSkill(computerId, sessionId,
            { teamId: team.id, bindingRevision: current.revision, requestId, prompt: input.prompt })
            .catch(() => relay.skillStatus?.(computerId, sessionId, requestId));
        }
        if (!receipt || !['accepted', 'running', 'ended'].includes(receipt.state)) return setNotice(t('uncertain'));
        request.current = null;
        edit('');
      } else {
        const name = input.name;
        if (name === 'teamwork-cli') return setNotice(t('cli'));
        if (name === 'permission' || !native || !sessionId || !relay.commandCatalog || !relay.executeCommand) return setNotice(t('unavailable'));
        scope.catalog.clear();
        setCatalogPreview(undefined);
        const catalog = await relay.commandCatalog(computerId, sessionId);
        if (liveOpening.current !== opening) return;
        setCatalogPreview({ scope, names: catalog.commands });
        if (!catalog.commands.includes(name)) return setNotice(t('unavailable'));
        dispatched = true;
        const result = await relay.executeCommand(computerId, sessionId, { name, ticket: catalog.ticket, rawInput: input.rawInput });
        if (result.kind === 'success') edit('');
        setNotice(t(result.kind === 'success' ? 'complete' : 'failed', { name }));
      }
    } catch {
      setNotice(t(dispatched ? 'uncertain' : 'contextFailed'));
      setRefresh(n => n + 1);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  const locked = disabled || pending;
  const link = 'rounded px-1 font-medium text-brand hover:underline';
  const menu = open && matches.length > 0;
  const others = binding && relay?.crossTeamTask ? otherTeams(binding) : [];
  const target = others.find(item => item.id === crossId);
  const canChoose = binding && (binding.fixed ? others.length > 0 : binding.teams.length > 1);
  const displayed = binding ? team : preview;
  const caption = displayed?.name || t('choose');
  const teamLabel = <>{displayed ? <TeamIcon team={{ ...displayed, icon: displayed.icon ?? null }} className="size-4 rounded" /> : <Users className="size-4 shrink-0" aria-hidden />}<span className="truncate">{caption}</span></>;
  return {
    edit, special, pending, submit, keyDown, dismiss: () => setOpen(false),
    inline: readContext,
    teamControl: readContext && (!binding ? (
      <button type="button" disabled={locked || files} onClick={() => sessionId ? setRefresh(n => n + 1) : void prepareTeam()}
        className="flex h-7 items-center gap-1.5 rounded-lg bg-muted px-2 text-xs hover:bg-accent">
        {teamLabel}<ChevronDown className="size-3" aria-hidden />
      </button>
    ) : canChoose ? (
      <DropdownMenu.Root open={choosing} onOpenChange={setChoosing}>
        <DropdownMenu.Trigger disabled={locked} aria-label={team ? `${t('choose')}: ${caption}` : caption}
          className={cn('flex h-7 min-w-0 max-w-[58%] self-start rounded-lg bg-muted items-center gap-1.5 px-2 text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent',
            team ? 'text-muted-foreground hover:text-foreground' : 'bg-secondary font-medium text-foreground')}>
          {teamLabel}<ChevronDown className="size-3 shrink-0" aria-hidden />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" side="top" sideOffset={8} collisionPadding={12}
            onCloseAutoFocus={event => { event.preventDefault(); if (!document.querySelector('[role="dialog"]')) area.current?.focus(); }}
            className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-64 max-w-[90vw] overflow-y-auto rounded-xl border bg-card p-1 text-card-foreground shadow-lg">
            <DropdownMenu.Label className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{binding.fixed ? t('cross.team') : t('choose')}</DropdownMenu.Label>
            <DropdownMenu.RadioGroup value={chosen} onValueChange={value => { setChosen(value); setNotice(''); }} className="max-h-[min(36dvh,16rem)] overflow-y-auto">
              {binding.teams.filter(item => !binding.fixed || item.id === binding.teamId).map(item => <DropdownMenu.RadioItem key={item.id} value={item.id} textValue={item.name}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm outline-none data-[highlighted]:bg-accent data-[state=checked]:font-medium">
                <TeamIcon team={{ ...item, icon: item.icon ?? null }} className="size-5 rounded" />
                <span className="min-w-0 flex-1 break-words">{item.name}</span>
                <DropdownMenu.ItemIndicator><Check className="size-4" /></DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>)}
            </DropdownMenu.RadioGroup>
            {binding.fixed ? <>
              <DropdownMenu.Label className="mt-1 border-t px-2 py-2 text-xs font-medium text-muted-foreground">{t('cross.others')}</DropdownMenu.Label>
              {others.map(item => <DropdownMenu.Item key={item.id} textValue={item.name} onSelect={() => setCrossId(item.id)}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm outline-none data-[highlighted]:bg-accent">
                <TeamIcon team={{ ...item, icon: item.icon ?? null }} className="size-5 rounded" />
                <span className="min-w-0 flex-1 break-words">{item.name}</span>
              </DropdownMenu.Item>)}
            </> : <p className="mt-1 border-t px-2 py-2 text-xs leading-5 text-muted-foreground">{t('switch')}</p>}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    ) : <span className="flex h-7 min-w-0 max-w-[58%] self-start rounded-lg bg-muted items-center gap-1.5 px-2 text-xs text-muted-foreground" title={caption}>
      {teamLabel}{binding.fixed && <LockKeyhole className="size-3 shrink-0" aria-hidden />}
    </span>),
    hint: readContext ? t('hint') : undefined,
    aria: menu ? { 'aria-controls': id, 'aria-activedescendant': `${id}-${selected}`, 'aria-autocomplete': 'list' as const } : {},
    panel: <>
      {readContext && target && binding && computerId && sessionId && relay?.crossTeamTask && (
        <CrossTeamDialog key={JSON.stringify([computerId, sessionId, binding.revision, target.id])}
          team={target} revision={binding.revision} blocked={locked || !!running}
          execute={request => relay.crossTeamTask!(computerId, sessionId, request)}
          close={() => { setCrossId(''); area.current?.focus(); }} />
      )}
      {menu && <SlashMenu id={id} label={t('title')} matches={matches} selected={selected} locked={locked} above={!!sessionId}
        heading={(group) => t(group)} pick={pick} />}
      {special && input.kind === 'unknown' && !menu && <p className="text-xs" role="status">{t('unknown')} <button type="button" className={link} onClick={() => setLiteral(true)}>{t('literal')}</button></p>}
      {input.kind === 'legacy' && <p className="text-xs" role="status">{t('legacy')} <button type="button" className={link} onClick={() => edit(input.replacement)}>/teamwork-cli</button> <button type="button" className={link} onClick={() => edit(text.replace(/^\/teamwork\s+/, '/teamwork '), true)}>{t('asSkill')}</button></p>}
      {readContext && binding && !binding.teams.length && !notice && <p role="status" className="text-xs">{t('noTeam')}</p>}
      {notice && <p role="status" className="px-1 text-xs text-muted-foreground">{notice}</p>}
    </>,
  };
}

/** The palette's list: the matching commands under their groups' headings, `above` the field once a conversation fills the page. */
function SlashMenu({ id, label, matches, selected, locked, above, heading, pick }: {
  id: string; label: string; matches: readonly { name: string; group: string; description?: string }[]; selected: number; locked: boolean; above: boolean;
  heading: (group: string) => string; pick: (name: string) => void;
}) {
  return <div id={id} role="listbox" aria-label={label} className={cn('z-40 max-h-[min(36dvh,18rem)] overflow-y-auto rounded-xl border bg-card p-1 text-card-foreground shadow-lg', above && 'absolute inset-x-0 bottom-full mb-1')}>
    {matches.map((item, i) => <div key={item.name} role="presentation">
      {matches[i - 1]?.group !== item.group && <div className="px-2 py-1 text-xs font-medium text-muted-foreground">{heading(item.group)}</div>}
      <button type="button" role="option" id={`${id}-${i}`} aria-selected={i === selected} tabIndex={-1} disabled={locked}
        className={cn('flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent', i === selected && 'bg-accent')}
        onMouseDown={event => event.preventDefault()} onClick={() => pick(item.name)}>
        <span className="w-28 shrink-0 font-medium">/{item.name}</span><span className="text-muted-foreground">{item.description}</span>
      </button>
    </div>)}
  </div>;
}

/**
 * A page's own commands (an edition's assistant): the session's palette over the caller's catalogue, which names each
 * command's group heading and description in the page's words. A draft whose first word names none of them is a
 * message.
 */
export interface ComposerCommands {
  catalog: readonly { name: string; group: string; description: string }[];
  /** Runs a command with what follows its name; true clears the draft. */
  run: (name: string, rest: string) => boolean | Promise<boolean>;
}

/** The composer's palette for `ComposerCommands`, shaped as `useSlash`'s. */
export function useCommands(options: ComposerCommands | undefined, text: string, setText: (value: string) => void,
  area: RefObject<HTMLTextAreaElement | null>, disabled: boolean) {
  const t = useTranslations('team.dsh.slash');
  const id = useId();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const catalog = options?.catalog ?? [];
  const token = /^\/(\S+)/.exec(text)?.[1];
  const command = token === undefined ? undefined : catalog.find(item => item.name === token);
  const matches = open ? slashCandidates(text, catalog) : [];
  const selected = index < matches.length ? index : 0;
  useEffect(() => {
    if (open) document.getElementById(`${id}-${selected}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [id, open, selected]);
  function edit(value: string) {
    setText(value);
    setIndex(0);
    setOpen(!!options && /^\/[^\s/\\]*$/.test(value));
  }
  function pick(name: string) {
    edit(`/${name} ${text.replace(/^\/\S*\s*/, '')}`);
    setOpen(false);
    area.current?.focus();
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return true;
    if (!open || event.shiftKey || disabled || pending) return false;
    if (event.key === 'Escape') setOpen(false);
    else if (!matches.length) return false;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') setIndex((selected + (event.key === 'ArrowUp' ? -1 : 1) + matches.length) % matches.length);
    else if (event.key === 'Tab' || event.key === 'Enter') pick(matches[selected].name);
    else return false;
    event.preventDefault();
    return true;
  }
  async function submit() {
    if (!options || !command || disabled || pending) return;
    setOpen(false);
    setPending(true);
    try {
      if (await options.run(command.name, text.slice(command.name.length + 1).trim())) edit('');
    } finally {
      setPending(false);
    }
  }
  const menu = open && matches.length > 0;
  return {
    edit, special: !!command, pending, submit, keyDown, dismiss: () => setOpen(false), inline: false, teamControl: null, hint: undefined,
    aria: menu ? { 'aria-controls': id, 'aria-activedescendant': `${id}-${selected}`, 'aria-autocomplete': 'list' as const } : {},
    panel: menu && <SlashMenu id={id} label={t('title')} matches={matches} selected={selected} locked={disabled || pending} above heading={(group) => group} pick={pick} />,
  };
}
