/**
 * A team's models page (`/teams/{teamId}/models`). An admin connects a
 * provider by picking it from `PROVIDER_CATALOG` and pasting its key, or by
 * entering an OpenAI-compatible address by hand, then reads the provider's
 * model list and publishes the ones the team should use: each with the limits
 * and reference rate its public reference states (`lookupReference`), so a
 * published model is ready to call without a second form. It is Team
 * management's (ADR 0043); a member reads the team's models, never an address
 * or a key, in Models and usage.
 */

import { catalogEntry, catalogVendors, PROVIDER_CATALOG, type CatalogProvider } from '@dsh-teamwork/shared';
import { Info, KeyRound, Plus, Tag, Trash2 } from 'lucide-react';
import { createElement, useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { useLocale, useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { CopyButton } from '@/components/copy-button';
import { ProviderMark } from '@/components/provider-mark';
import { ModelMetadataLookup } from '@/components/team/model-metadata';
import { Select } from '@/components/ui/select';
import { Failure } from '@/components/page';
import { PageHeader } from '@/components/team/console-shell';
import { Field } from '@/components/team/field';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { editionModels } from '@/lib/edition';
import { api, ApiError, type ConfigOf, type Provider, type Team, type TeamConfig } from '@/lib/api';
import { lookupReference, REASONING_EFFORTS, type Reference } from '@/lib/model-metadata';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

import { useTeam } from './layout';
import { ModelRateSummary, saveReferenceRates } from './model-rate';

type ModelConfig = ConfigOf<'model'>;
/** One model a provider lists at `/models`, with only the limits it states. */
interface CatalogModel {
  id: string;
  name: string;
  contextWindow?: number;
  maxTokens?: number;
}
type Reload = () => Promise<unknown>;

/** 131072 → "131K", 1048576 → "1M": a model's limits at a glance. */
function tokens(n: number | undefined) {
  if (!n) return '—';
  if (n >= 999_500) return `${Number((n / 1_000_000).toFixed(1))}M`;
  return n >= 1000 ? `${Math.round(n / 1000)}K` : String(n);
}

/** The first of `id`, `id-2`, `id-3`… no provider of the team is called yet: a second account of a listed provider. */
function freeProviderName(id: string, taken: Set<string>) {
  let name = id;
  for (let n = 2; taken.has(name); n++) name = `${id}-${n}`;
  return name;
}

/**
 * A team model name not taken yet, within the 100 characters a name may have.
 * Names are unique per team; a second provider's model of the same name says whose it is.
 */
function freeModelName(name: string, provider: string, taken: Set<string>) {
  const fit = (suffix: string) => (name.slice(0, Math.max(0, 100 - suffix.length)).trim() + suffix).slice(0, 100);
  let label = fit('');
  for (let n = 1; taken.has(label); n++) label = fit(n === 1 ? ` (${provider})` : ` (${provider} ${n})`);
  return label;
}

export function TeamModelsPage() {
  const { team, reloadTeamSummary } = useTeam();
  const word = useTeamError();
  const configs = useApi<TeamConfig[]>(`teams/${team.id}/configs`);
  const providers = useApi<Provider[]>(`teams/${team.id}/providers`);
  const failed = (!configs.data && configs.error) || (!providers.data && providers.error);
  if (failed) return <Failure message={word(failed)} />;
  if (!configs.data || !providers.data) return null;
  // A model pointed elsewhere leaves its rate behind, which the team's summary lists.
  const reload = () => Promise.all([configs.reload(), providers.reload(), reloadTeamSummary()]);
  return <Models team={team} configs={configs.data} providers={providers.data} reload={reload} />;
}

interface Props {
  team: Team;
  configs: TeamConfig[];
  /** The team's providers, with their addresses and whether a key is set. */
  providers: Provider[];
  reload: Reload;
}

function Models({ team, configs, providers, reload }: Props) {
  const t = useTranslations('team.models');
  // Set once before the first render (mountWeb), so it is the same component on every render.
  const editionAction = editionModels();
  const models = configs.filter((c): c is ModelConfig => c.kind === 'model');
  const providerOf = (m: ModelConfig) => providers.find((p) => p.name === m.data.provider);
  const referenceOf = (m: ModelConfig) => {
    const provider = providerOf(m);
    return (provider && catalogEntry(provider)?.id) ?? m.data.provider;
  };
  // Which provider the dialog connects or adds models to: `true` for a new one.
  const [adding, setAdding] = useState<Provider | true | null>(null);

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        action={
          <div className="flex flex-wrap gap-2">
            {/* Keyed by the team's models, so the edition reads its own list again when one is added or removed here. */}
            {editionAction && createElement(editionAction, { key: models.map((m) => m.id).join(), teamId: team.id, reload })}
            {/* Beside an edition's own models, bringing a key is the second way in. */}
            <Button variant={editionAction ? 'outline' : 'default'} onClick={() => setAdding(true)}>
              <Plus />
              {t('addProvider')}
            </Button>
          </div>
        }
      />

      <UnpricedNotice teamId={team.id} models={models} referenceOf={referenceOf} reload={reload} />

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-semibold">{t('teamModels')}</h2>
          <span className="text-xs text-muted-foreground">{t('count', { count: models.length })}</span>
        </div>
        {models.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-muted-foreground">
            {t('empty')}
            <Button variant="outline" onClick={() => setAdding(true)}>
              <Plus />
              {t('addProvider')}
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">{t('name')}</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">{t('context')}</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">{t('maxOutput')}</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">{t('pointsPrice')}<span className="ml-2 font-normal">({t('pointsUnit')})</span></th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <ModelRow key={m.id} teamId={team.id} reload={reload} model={m} baseUrl={providerOf(m)?.baseUrl} referenceProvider={referenceOf(m)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {adding && <Dialog open onOpenChange={(open) => { if (!open) setAdding(null); }}>
        <DialogContent className={providers.length > 0 ? 'max-w-6xl' : 'max-w-2xl'}>
          <DialogHeader>
            <DialogTitle>{t('byokTitle')}</DialogTitle>
            <DialogDescription>{t(providers.length > 0 ? 'byokManageHint' : 'pickHint')}</DialogDescription>
          </DialogHeader>
          <div className={cn('grid min-h-0 gap-6', providers.length > 0 && 'lg:grid-cols-2')}>
            <section className="flex min-w-0 flex-col gap-4" aria-label={t('newProvider')}>
              {adding !== true && <Button variant="outline" className="self-start" onClick={() => setAdding(true)}><Plus />{t('newProvider')}</Button>}
              <ConnectPanel
                key={adding === true ? 'new' : adding.id}
                teamId={team.id}
                reload={reload}
                existing={adding === true ? null : adding}
                providers={providers}
                published={models}
                onClose={() => setAdding(null)}
              />
            </section>
            {providers.length > 0 && <section className="flex min-w-0 flex-col gap-3 border-t pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6" aria-labelledby="byok-services">
              <h2 id="byok-services" className="text-sm font-semibold">{t('currentProviders', { count: providers.length })}</h2>
              <ul className="flex flex-col gap-3">
                {providers.map((p) => <ProviderCard key={p.id} teamId={team.id} reload={reload} provider={p} count={models.filter((m) => m.data.provider === p.name).length} onAddModels={() => setAdding(p)} />)}
              </ul>
            </section>}
          </div>
        </DialogContent>
      </Dialog>}
    </>
  );
}

function ProviderCard({ teamId, reload, provider, count, onAddModels }: { teamId: string; reload: Reload; provider: Provider; count: number; onAddModels: () => void }) {
  const t = useTranslations('team.models');
  const tc = useTranslations('team.catalog');
  const { pending, run } = useMutation(reload);
  const [rekey, setRekey] = useState(false);
  const entry = catalogEntry(provider);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-lg border bg-card p-4">
      <div className="flex min-w-0 items-center gap-3">
        <ProviderMark hints={[entry?.id, provider.name, provider.baseUrl]} name={provider.name} size="md" />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{entry && entry.id === provider.name ? tc(entry.vendor) : provider.name}</span>
          <span className="truncate font-mono text-xs text-muted-foreground" title={provider.baseUrl}>
            {provider.baseUrl}
          </span>
        </div>
      </div>
      <div className="order-3 col-span-2 flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{t('count', { count })}</span>
        {entry && <OfferingChips entry={entry} />}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button size="icon" variant="ghost" aria-label={t('addModels')} title={t('addModels')} onClick={onAddModels}>
          <Plus className="size-4" aria-hidden />
        </Button>
        <Button size="icon" variant="ghost" aria-label={t('rekey')} title={t('rekey')} onClick={() => setRekey(true)}>
          <KeyRound className="size-4" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('remove')}
          title={t('remove')}
          disabled={pending}
          onClick={async () => {
            if (await confirmAction(t('removeProviderConfirm', { name: provider.name }), { destructive: true })) void run(() => api(`teams/${teamId}/providers/${provider.id}`, { method: 'DELETE' }), t('providerRemoved'));
          }}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>
      {rekey && <RekeyDialog teamId={teamId} reload={reload} provider={provider} onClose={() => setRekey(false)} />}
    </li>
  );
}

/**
 * The team's models no member can call yet for want of a rate (ADR 0050), and
 * one click that sets each from its public reference, as publishing does. A
 * model with no agreeing reference keeps waiting for its admin's rate.
 */
function UnpricedNotice({ teamId, models, referenceOf, reload }: { teamId: string; models: ModelConfig[]; referenceOf: (m: ModelConfig) => string; reload: Reload }) {
  const t = useTranslations('team.models');
  const { teamSummary } = useTeam();
  const { pending, run } = useMutation(reload);
  const unpriced = models.filter((m) => !m.owner && teamSummary?.unpricedModels.includes(m.id));
  if (unpriced.length === 0) return null;
  async function fill() {
    let priced = 0;
    const ok = await run(async () => {
      for (const m of unpriced) {
        const reference = await lookupReference(teamId, referenceOf(m), m.data.model);
        if (reference?.rates && (await saveReferenceRates(teamId, m.id, reference.rates))) priced++;
      }
    });
    if (ok) toast[priced === unpriced.length ? 'success' : 'warning'](t('ratesFilled', { priced, left: unpriced.length - priced }));
  }
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-signal" />
      <span className="min-w-0 flex-1">{t('unpricedNotice', { count: unpriced.length })}</span>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => void fill()}>
        <Tag />
        {t(pending ? 'fillingRates' : 'fillRates')}
      </Button>
    </div>
  );
}

function ModelRow({ teamId, reload, model, referenceProvider, baseUrl }: { teamId: string; reload: Reload; model: ModelConfig; referenceProvider: string; baseUrl?: string }) {
  const t = useTranslations('team.models');
  const { teamSummary } = useTeam();
  const { pending, run } = useMutation(reload);
  const [editing, setEditing] = useState(false);
  const unpriced = teamSummary?.unpricedModels.includes(model.id) ?? false;
  return (
    <tr className="border-b last:border-b-0">
      <td className="px-4 py-3 whitespace-nowrap">
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3">
          <span className="row-span-2 flex items-center">
            <ProviderMark hints={[model.data.model, model.name, model.data.provider, baseUrl]} name={model.name} size="md" />
          </span>
          <span className="font-medium">{model.name}</span>
          {/* What DSH and a usage tool call it (ADR 0080). */}
          <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            {model.modelId}
            {model.modelId && <CopyButton text={model.modelId} iconOnly />}
            {model.data.offline && <Info className="size-3 shrink-0" aria-label={t('offline')}><title>{t('offline')}</title></Info>}
            {unpriced && <span role="img" aria-label={t('unpriced')} title={t('unpriced')} className="size-1.5 shrink-0 rounded-full bg-signal" />}
          </span>
        </div>
      </td>
      <td className="px-4 py-3 tabular-nums">{tokens(model.data.contextWindow)}</td>
      <td className="px-4 py-3 tabular-nums">{tokens(model.data.maxTokens)}</td>
      <td className="px-4 py-3">
        <ModelRateSummary key={`${model.data.provider}/${model.data.model}/${unpriced}`} teamId={teamId} configId={model.id} name={model.name} admin provider={referenceProvider} model={model.data.model} missing={unpriced} />
      </td>
      <td className="px-4 py-3 text-right whitespace-nowrap">
        <>
          {!model.owner && <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            {t('edit')}
          </Button>}
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={async () => {
              if (await confirmAction(t('removeModelConfirm', { name: model.name }), { destructive: true })) void run(() => api(`teams/${teamId}/configs/${model.id}`, { method: 'DELETE' }), t('modelRemoved'));
            }}
          >
            {t('remove')}
          </Button>
          {editing && <EditModelDialog teamId={teamId} reload={reload} model={model} referenceProvider={referenceProvider} onClose={() => setEditing(false)} />}
        </>
      </td>
    </tr>
  );
}

/**
 * Connect a provider and publish some of its models: pick from the catalog or
 * enter an address, paste the key, read the provider's `/models`, tick. Each
 * ticked model's public reference is read at once and shown beside it; it is
 * published with the limits the provider or the reference states and, when the
 * reference prices it, with that reference rate, so no second form is needed.
 * With `existing`, the provider is already connected and the dialog starts at
 * the model list. A provider that does not list its models takes a model id
 * typed by hand.
 */
function ConnectPanel({
  teamId,
  reload,
  existing,
  providers,
  published,
  onClose,
}: {
  teamId: string;
  reload: Reload;
  existing: Provider | null;
  providers: Provider[];
  published: ModelConfig[];
  onClose: () => void;
}) {
  const t = useTranslations('team.models');
  const tc = useTranslations('team.catalog');
  const tp = useTranslations('team.catalogPlans');
  const te = useTranslations('teamErrors');
  const { pending, run } = useMutation(reload);
  const [pick, setPick] = useState<string | null>(existing ? existing.name : null);
  const [name, setName] = useState(existing?.name ?? '');
  const [baseUrl, setBaseUrl] = useState(existing?.baseUrl ?? '');
  const [apiKey, setApiKey] = useState('');
  // The connected provider's name, once it is saved; then its model list.
  const [connected, setConnected] = useState<string | null>(existing?.name ?? null);
  const [listed, setListed] = useState<CatalogModel[] | null>(null);
  const [manual, setManual] = useState(false);
  // Why the list could not be read (a wrong key, an unreachable provider), as a `teamErrors` code.
  const [listError, setListError] = useState<string | null>(null);
  // A refusal of what was typed, as a `teamErrors` code beside the field it is about; the form stays open.
  const [refusal, setRefusal] = useState<{ field: 'key' | 'url'; code: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState({ id: '', name: '' });
  // A typed model's limits, as the admin fills them; a listed model's come from the provider and its reference.
  const [typedDetails, setTypedDetails] = useState<Partial<ModelConfig['data']>>({});
  // Each ticked model's public reference: undefined while it is read, null when there is none.
  const [references, setReferences] = useState<Record<string, Reference | null | undefined>>({});
  const referenceProvider = catalogEntry({ name: connected ?? name, baseUrl })?.id ?? connected ?? '';
  const locale = useLocale();
  const offering = PROVIDER_CATALOG.find((p) => p.id === pick);
  const offerings = offering ? PROVIDER_CATALOG.filter((p) => p.vendor === offering.vendor) : [];
  // Picking an offering fills its name and address; a name or address the admin changed by hand is kept.
  function choose(next: CatalogProvider) {
    if (!offering || name === freeProviderName(offering.id, taken)) setName(freeProviderName(next.id, taken));
    if (!offering || baseUrl === offering.baseUrl) setBaseUrl(next.baseUrl);
    setPick(next.id);
  }
  const taken = new Set(providers.map((p) => p.name));
  const custom = pick === 'custom';

  // Reading the list never fails the dialog: a provider without `/models` is filled in by hand, and the reason is shown.
  async function readModels(provider: string) {
    setListError(null);
    try {
      const catalog = await api<{ models: CatalogModel[] }>(`teams/${teamId}/model-catalog?provider=${encodeURIComponent(provider)}`);
      showModels(provider, catalog.models);
    } catch (error) {
      unlisted(error instanceof ApiError ? error.code : 'internal_error');
    }
  }

  function showModels(provider: string, models: CatalogModel[]) {
    setListed(models.filter((m) => !published.some((p) => p.data.provider === provider && p.data.model === m.id)));
    setManual(models.length === 0);
  }

  function unlisted(code: string) {
    setListError(code);
    setListed([]);
    setManual(true);
  }

  // Opened for a connected provider: go straight to its list, once.
  const existingName = existing?.name;
  useEffect(() => {
    if (existingName) void readModels(existingName);
    // readModels is recreated each render; the list is read once per opened dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingName]);

  // The typed key is read with first, and only saved once the provider has not refused it: a wrong key or a refused
  // address stays on this form, beside its field. A provider that lists nothing is saved, and its models typed by hand.
  async function connect() {
    setRefusal(null);
    setChecking(true);
    let models: CatalogModel[] | null = null;
    let unread = 'internal_error';
    try {
      models = (await api<{ models: CatalogModel[] }>(`teams/${teamId}/providers/check`, { body: { baseUrl, apiKey } })).models;
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'internal_error';
      if (code === 'provider_key_rejected' || code.startsWith('provider_address_')) {
        setRefusal({ field: code === 'provider_key_rejected' ? 'key' : 'url', code });
        return;
      }
      unread = code;
    } finally {
      setChecking(false);
    }
    const saved = await run(() => api(`teams/${teamId}/providers`, { body: { name, baseUrl, apiKey } }), t('providerAdded'));
    if (!saved) return;
    setConnected(name);
    if (models) showModels(name, models);
    else unlisted(unread);
  }

  function tick(id: string, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setChosen(next);
    if (on && !(id in references)) {
      setReferences((all) => ({ ...all, [id]: undefined }));
      void lookupReference(teamId, referenceProvider, id).then((found) => setReferences((all) => ({ ...all, [id]: found })));
    }
  }

  async function publish() {
    const provider = connected!;
    const items: { id: string; name: string; contextWindow?: number; maxTokens?: number }[] = manual
      ? [{ id: typed.id.trim(), name: typed.name.trim() || typed.id.trim() }]
      : (listed ?? []).filter((m) => chosen.has(m.id));
    const names = new Set(published.map((m) => m.name));
    const sent = new Set<string>();
    let priced = 0;
    const ok = await run(async () => {
      for (const item of items) {
        const label = freeModelName(item.name.trim() || item.id, provider, names);
        names.add(label);
        // A reference still being read, or never read (a typed model), is read now.
        const reference = references[item.id] ?? (await lookupReference(teamId, referenceProvider, item.id));
        const known = reference?.details ?? {};
        const data = manual
          ? { provider, model: item.id, vision: known.vision, reasoningEfforts: known.reasoningEfforts, ...typedDetails }
          : {
              provider, model: item.id,
              contextWindow: item.contextWindow ?? known.contextWindow,
              maxTokens: item.maxTokens ?? known.maxTokens,
              vision: known.vision, reasoningEfforts: known.reasoningEfforts,
            };
        const created = await api<TeamConfig>(`teams/${teamId}/configs`, { body: { kind: 'model', name: label, data } });
        sent.add(item.id);
        if (reference?.rates && (await saveReferenceRates(teamId, created.id, reference.rates))) priced++;
      }
    });
    if (ok) toast.success(t('publishedPriced', { count: items.length, priced }));
    if (ok) return onClose();
    // A failure part-way leaves the earlier models published: drop them, so a retry sends only the rest.
    setListed((list) => list && list.filter((m) => !sent.has(m.id)));
    setChosen((set) => new Set([...set].filter((id) => !sent.has(id))));
  }

  return (
    <>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-base font-semibold">{connected ? t('chooseModels') : pick ? t('connect', { name: custom || !offering ? t('custom') : tc(offering.vendor) }) : t('newProvider')}</h2>
          <p className="text-sm text-muted-foreground">{connected ? t('chooseModelsHint') : pick ? (custom ? t('customHint') : t('keyHint')) : t('pickHint')}</p>
        </div>

        {!pick && (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {catalogVendors().map(({ vendor, offerings: all }) => (
              <li key={vendor}>
                <button
                  type="button"
                  // The interface language suggests where the account is held; metered billing is the default.
                  onClick={() => choose(all.find((p) => p.billing === 'metered' && p.region === (locale === 'zh-CN' ? 'cn' : 'global')) ?? all[0])}
                  className="flex h-full w-full flex-col items-start gap-2 rounded-lg border p-3 text-left text-sm hover:border-ring"
                >
                  <ProviderMark hints={[all[0].id, all[0].baseUrl]} name={all[0].id} size="md" />
                  <span className="font-medium">{tc(vendor)}</span>
                  {all.length > 1 && <span className="text-xs text-muted-foreground"><OfferingSummary offerings={all} plan={all.some((p) => p.billing === 'plan') ? tp(vendor) : null} /></span>}
                  {all.some((p) => taken.has(p.id)) && <span className="text-xs text-muted-foreground">{t('connected')}</span>}
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => {
                  setPick('custom');
                  setName('');
                  setBaseUrl('');
                }}
                className="flex w-full flex-col items-start gap-2 rounded-lg border border-dashed p-3 text-left text-sm hover:border-ring"
              >
                <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
                  <Plus className="size-4" />
                </span>
                <span className="font-medium">{t('custom')}</span>
                <span className="text-xs text-muted-foreground">{t('customShort')}</span>
              </button>
            </li>
          </ul>
        )}

        {pick && !connected && (
          <form
            id="connect-provider"
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void connect();
            }}
          >
            {custom && (
              <>
                <Field id="provider-name" label={t('providerName')} hint={t('providerNameHint')}>
                  <Input id="provider-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required placeholder="company-gateway" />
                </Field>
                <Field id="provider-url" label={t('baseUrl')} error={refusal?.field === 'url' ? te(refusal.code) : null}>
                  <Input id="provider-url" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required placeholder="https://llm.example.com/v1" />
                </Field>
              </>
            )}
            {offering && offerings.length > 1 && <OfferingChoice offering={offering} offerings={offerings} baseUrl={baseUrl} choose={choose} />}
            <Field id="provider-key" label={t('apiKey')} hint={offering?.billing === 'plan' ? t('planKeyHint', { plan: tp(offering.vendor) }) : t('apiKeyHint')} error={refusal?.field === 'key' ? te(refusal.code) : null}>
              <Input id="provider-key" type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} required autoFocus />
            </Field>
            {!custom && (
              // Open for a second account, whose name is not the provider's id.
              <details open={taken.has(pick) || refusal?.field === 'url'} className="rounded-md border px-3 py-2 text-sm">
                <summary className="text-muted-foreground">{t('advanced')}</summary>
                <div className="mt-3 flex flex-col gap-4">
                  <Field id="provider-name" label={t('providerName')} hint={t('secondAccountHint')}>
                    <Input id="provider-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
                  </Field>
                  <Field id="provider-url" label={t('baseUrl')} error={refusal?.field === 'url' ? te(refusal.code) : null}>
                    <Input id="provider-url" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required />
                  </Field>
                </div>
              </details>
            )}
          </form>
        )}

        {connected && listed === null && <p className="text-sm text-muted-foreground">{t('reading')}</p>}

        {connected && listed !== null && !manual && (
          listed.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('allPublished')}</p>
          ) : (
            <ul className="flex max-h-80 flex-col overflow-y-auto rounded-md border">
              {listed.map((m) => (
                <li key={m.id} className="border-b last:border-b-0">
                  <label className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <input type="checkbox" checked={chosen.has(m.id)} onChange={(e) => tick(m.id, e.target.checked)} />
                    <ProviderMark hints={[m.id, m.name, connected, baseUrl]} name={m.name} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{m.name}</span>
                      {m.name !== m.id && <span className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{m.id}</span>}
                      {chosen.has(m.id) && <ReferenceLine reference={references[m.id]} />}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">{tokens(m.contextWindow ?? references[m.id]?.details.contextWindow)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )
        )}

        {connected && manual && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {listError ? t('listFailed', { reason: te.has(listError) ? te(listError) : te('internal_error') }) : t('noList')}
            </p>
            <Field id="model-id" label={t('modelId')}>
              <Input id="model-id" value={typed.id} onChange={(e) => setTyped({ ...typed, id: e.target.value })} maxLength={100} required />
            </Field>
            <Field id="model-name" label={t('displayName')}>
              <Input id="model-name" value={typed.name} onChange={(e) => setTyped({ ...typed, name: e.target.value })} maxLength={100} placeholder={typed.id} />
            </Field>
          </div>
        )}

        {connected && manual && typed.id.trim() && <div className="flex flex-col gap-3">
          <ModelFields value={typedDetails} disabled={pending} change={setTypedDetails} />
          <ModelMetadataLookup key={typed.id.trim()} teamId={teamId} provider={referenceProvider} model={typed.id.trim()} current={{ contextWindow: typedDetails.contextWindow, maxTokens: typedDetails.maxTokens, vision: typedDetails.vision, reasoningEfforts: typedDetails.reasoningEfforts }} disabled={pending} apply={(values) => setTypedDetails((current) => ({ ...current, ...values }))} />
        </div>}

        <DialogFooter>
          {pick && !connected && !existing && (
            <Button variant="outline" onClick={() => setPick(null)}>
              {t('back')}
            </Button>
          )}
          {pick && !connected && (
            <Button type="submit" form="connect-provider" disabled={pending || checking}>
              {checking ? t('checking') : t('connectSubmit')}
            </Button>
          )}
          {connected && listed !== null && (manual || listed.length > 0) && (
            <Button disabled={pending || (manual ? !typed.id.trim() : chosen.size === 0)} onClick={() => void publish()}>
              {t('publish', { count: manual ? 1 : chosen.size })}
            </Button>
          )}
          {connected && listed !== null && !manual && listed.length === 0 && <Button onClick={onClose}>{t('done')}</Button>}
        </DialogFooter>
    </>
  );
}

/** What a ticked model's public reference says it will be published with: its context and reference rate, or that it has none. */
function ReferenceLine({ reference }: { reference: Reference | null | undefined }) {
  const t = useTranslations('team.models');
  if (reference === undefined) return <span className="text-xs text-muted-foreground">{t('referenceReading')}</span>;
  if (!reference?.rates) return <span className="text-xs text-muted-foreground">{t('referenceNoRate')}</span>;
  return <span className="text-xs text-muted-foreground">{t('referenceRate', { input: reference.rates.input, output: reference.rates.output, from: reference.from })}</span>;
}

/** Move a provider or replace its key; the name stays, since team models refer to it. */
function RekeyDialog({ teamId, reload, provider, onClose }: { teamId: string; reload: Reload; provider: Provider; onClose: () => void }) {
  const t = useTranslations('team.models');
  const { pending, run } = useMutation(reload);
  const te = useTranslations('teamErrors');
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [apiKey, setApiKey] = useState('');
  const [refusal, setRefusal] = useState<{ field: 'key' | 'url'; code: string } | null>(null);
  const [checking, setChecking] = useState(false);

  // A new key is read with before it replaces the old one, as on connecting; the stored key cannot be, so an
  // address change alone is checked only by the address rule when it is saved.
  async function refused(): Promise<boolean> {
    if (!apiKey) return false;
    setChecking(true);
    try {
      await api(`teams/${teamId}/providers/check`, { body: { baseUrl, apiKey } });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : '';
      if (code === 'provider_key_rejected' || code.startsWith('provider_address_')) {
        setRefusal({ field: code === 'provider_key_rejected' ? 'key' : 'url', code });
        return true;
      }
    } finally {
      setChecking(false);
    }
    return false;
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('rekeyTitle', { name: provider.name })}</DialogTitle>
          <DialogDescription>{t('rekeyHint')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setRefusal(null);
            if (await refused()) return;
            const body = { baseUrl, ...(apiKey ? { apiKey } : {}) };
            if (await run(() => api(`teams/${teamId}/providers/${provider.id}`, { method: 'PUT', body }), t('providerSaved'))) onClose();
          }}
        >
          <Field id="rekey-url" label={t('baseUrl')} error={refusal?.field === 'url' ? te(refusal.code) : null}>
            <Input id="rekey-url" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required />
          </Field>
          <Field id="rekey-key" label={t('apiKey')} hint={t('keepKeyHint')} error={refusal?.field === 'key' ? te(refusal.code) : null}>
            <Input id="rekey-key" type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={pending || checking}>
              {checking ? t('checking') : t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A team model's display name and limits; its provider and model id stay what they were published as. */
function EditModelDialog({ teamId, reload, model, referenceProvider, onClose }: { teamId: string; reload: Reload; model: ModelConfig; referenceProvider: string; onClose: () => void }) {
  const t = useTranslations('team.models');
  const { pending, run } = useMutation(reload);
  const [name, setName] = useState(model.name);
  const [modelId, setModelId] = useState(model.modelId ?? '');
  const [details, setDetails] = useState<Partial<ModelConfig['data']>>({ contextWindow: model.data.contextWindow, maxTokens: model.data.maxTokens, vision: model.data.vision, reasoningEfforts: model.data.reasoningEfforts });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="text-left">
        <DialogHeader>
          <DialogTitle>{t('editTitle')}</DialogTitle>
          <DialogDescription className="font-mono">
            {model.data.provider} / {model.data.model}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const body = {
              kind: 'model',
              name,
              modelId,
              data: { provider: model.data.provider, model: model.data.model, ...details },
              version: model.version,
            };
            if (await run(() => api(`teams/${teamId}/configs/${model.id}`, { method: 'PATCH', body }), t('modelSaved'))) onClose();
          }}
        >
          <Field id="edit-name" label={t('displayName')}>
            <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </Field>
          <Field id="edit-model-id" label={t('dshModelId')} hint={t('dshModelIdHint')}>
            <Input id="edit-model-id" className="font-mono" value={modelId} onChange={(e) => setModelId(e.target.value)} pattern="[A-Za-z0-9][A-Za-z0-9._:\-]{0,63}" maxLength={64} required />
          </Field>
          <ModelFields value={details} change={setDetails} disabled={pending} />
          <ModelMetadataLookup teamId={teamId} provider={referenceProvider} model={model.data.model} current={{ contextWindow: details.contextWindow, maxTokens: details.maxTokens, vision: details.vision, reasoningEfforts: details.reasoningEfforts }} disabled={pending} apply={(values) => setDetails((current) => ({ ...current, ...values }))} />
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ModelFields({ value, change, disabled }: { value: Partial<ModelConfig['data']>; change: (value: Partial<ModelConfig['data']>) => void; disabled: boolean }) {
  const t = useTranslations('team.models');
  const tm = useTranslations('modelMetadata');
  const fieldId = useId();
  return <div className="grid gap-3 sm:grid-cols-2">
    {(['contextWindow', 'maxTokens'] as const).map((key) => <Field key={key} id={`${fieldId}-${key}`} label={t(key === 'contextWindow' ? 'context' : 'maxOutput')} hint={key === 'maxTokens' ? t('limitsHint') : undefined}>
      <Input id={`${fieldId}-${key}`} type="number" min={1} max={10000000} disabled={disabled} value={value[key] ?? ''} onChange={(e) => change({ ...value, [key]: e.target.value ? Number(e.target.value) : undefined })} />
    </Field>)}
    <fieldset className="space-y-1 sm:col-span-2" disabled={disabled}>
      <legend className="text-sm font-medium">{tm('reasoningEfforts')}</legend>
      <p className="text-xs text-muted-foreground">{tm('reasoningEffortsHint')}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {REASONING_EFFORTS.map((effort) => <label key={effort} className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={value.reasoningEfforts?.includes(effort) ?? false} onChange={(e) => {
            const selected = new Set(value.reasoningEfforts);
            if (e.target.checked) selected.add(effort);
            else selected.delete(effort);
            change({ ...value, reasoningEfforts: REASONING_EFFORTS.filter((item) => selected.has(item)) });
          }} />
          {effort}
        </label>)}
      </div>
    </fieldset>
    <Field id={`${fieldId}-vision`} label={tm('vision')}>
      <Select id={`${fieldId}-vision`} label={tm('vision')} value={value.vision === undefined ? '' : String(value.vision)} disabled={disabled} options={[{ value: '', label: tm('unknown') }, { value: 'true', label: tm('yes') }, { value: 'false', label: tm('no') }]} change={(v) => change({ ...value, vision: v === '' ? undefined : v === 'true' })} />
    </Field>
  </div>;
}

/** What a maker offers, for its tile: "Mainland · International · Coding Plan". */
function OfferingSummary({ offerings, plan }: { offerings: CatalogProvider[]; plan: string | null }) {
  const t = useTranslations('team.models');
  const regions = (['cn', 'global'] as const).filter((r) => offerings.some((p) => p.region === r)).map((r) => t(`region.${r}`));
  return <>{[...(regions.length > 1 ? regions : []), ...(plan ? [plan] : [])].join(' · ')}</>;
}

/**
 * The account a maker's key belongs to, where it offers several: its region,
 * and metered billing or its subscription plan. Each is its own address and
 * its own Models.dev entry, so the choice decides what the models' limits and
 * prices are read from.
 */
function OfferingChoice({ offering, offerings, baseUrl, choose }: { offering: CatalogProvider; offerings: CatalogProvider[]; baseUrl: string; choose: (next: CatalogProvider) => void }) {
  const t = useTranslations('team.models');
  const tp = useTranslations('team.catalogPlans');
  const regions = (['cn', 'global'] as const).filter((r) => offerings.some((p) => p.region === r));
  const billings = (['metered', 'plan'] as const).filter((b) => offerings.some((p) => p.billing === b));
  // Switching one axis keeps the other where that offering exists.
  const pick = (region: CatalogProvider['region'], billing: CatalogProvider['billing']) =>
    choose(offerings.find((p) => p.region === region && p.billing === billing) ?? offerings.find((p) => p.region === region) ?? offering);
  const segment = <V extends string>(label: string, values: readonly V[], current: V, words: (v: V) => string, set: (v: V) => void) =>
    values.length > 1 && (
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <div role="radiogroup" aria-label={label} className="flex w-fit rounded-md border">
          {values.map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={current === v}
              onClick={() => set(v)}
              className={cn(
                'px-3.5 py-1.5 text-sm first:rounded-l-md last:rounded-r-md',
                current === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {words(v)}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border px-3 py-3">
      <legend className="px-1 text-sm font-medium">{t('offering')}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {segment(t('regionLabel'), regions, offering.region, (r) => t(`region.${r}`), (r) => pick(r, offering.billing))}
        {segment(t('billingLabel'), billings, offering.billing, (b) => (b === 'plan' ? tp(offering.vendor) : t('metered')), (b) => pick(offering.region, b))}
      </div>
      <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{baseUrl}</p>
      {offering.billing === 'plan' && (
        <p className="flex gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t('planPricing', { plan: tp(offering.vendor) })}
        </p>
      )}
    </fieldset>
  );
}

/** Which of its maker's offerings a connected provider is, where the maker has several. */
function OfferingChips({ entry }: { entry: CatalogProvider }) {
  const t = useTranslations('team.models');
  const tp = useTranslations('team.catalogPlans');
  const siblings = PROVIDER_CATALOG.filter((p) => p.vendor === entry.vendor);
  const chips = [
    ...(new Set(siblings.map((p) => p.region)).size > 1 ? [t(`region.${entry.region}`)] : []),
    ...(entry.billing === 'plan' ? [tp(entry.vendor)] : []),
  ];
  return chips.map((chip) => <span key={chip} className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{chip}</span>);
}
