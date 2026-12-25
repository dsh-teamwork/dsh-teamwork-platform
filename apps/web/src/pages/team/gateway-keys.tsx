/**
 * Gateway keys (`/teams/{teamId}/gateway-keys`), an admin's page under Team
 * management (docs/adr/0101-gateway-keys-belong-to-the-team.md): the team's
 * keys to its model gateway for a harness other than DSH, made and revoked
 * here, each secret shown once with the settings OpenCode reads. A key belongs
 * to the team, not a member: its calls are metered on their own line, on the
 * usage page, and may carry their own budget.
 */

import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { CopyButton } from '@/components/copy-button';
import { PageHeader } from '@/components/team/console-shell';
import { Field } from '@/components/team/field';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api, type Schemas, type TeamConfig } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { personName } from '@/lib/utils';

import { useTeam } from './layout';

type GatewayKey = Schemas['GatewayKey'];
type Created = GatewayKey & { secret: string };
const LIFETIMES = [7, 30, 90, 365] as const;

/** The environment variable OpenCode reads a team's key from. */
export function keyVariable(teamId: string) {
  return `DSH_TEAMWORK_${teamId.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_KEY`;
}

/**
 * OpenCode's settings for a team's models (opencode.json): the team's gateway
 * as an OpenAI-compatible provider, its key read from the environment, and
 * each model's limits, without which OpenCode asks for 32000 output tokens
 * and a model with a lower ceiling refuses the call.
 */
export function openCodeSettings(origin: string, teamId: string, teamName: string, models: TeamConfig[]) {
  const entries = models.filter((m) => m.kind === 'model' && m.modelId).map((m) => {
    const data = m.data as { contextWindow?: number; maxTokens?: number };
    const context = data.contextWindow ?? data.maxTokens;
    const output = data.maxTokens ?? (data.contextWindow ? Math.min(32000, data.contextWindow) : undefined);
    return [m.modelId!, { name: m.name, ...(context && output ? { limit: { context, output } } : {}) }] as const;
  });
  const provider = `teamwork-${teamId}`;
  return JSON.stringify({
    $schema: 'https://opencode.ai/config.json',
    provider: {
      [provider]: {
        npm: '@ai-sdk/openai-compatible',
        name: `Teamwork · ${teamName}`,
        options: { baseURL: `${origin}/api/llm/teams/${teamId}`, apiKey: `{env:${keyVariable(teamId)}}` },
        models: Object.fromEntries(entries),
      },
    },
    ...(entries[0] ? { model: `${provider}/${entries[0][0]}` } : {}),
  }, null, 2);
}

/** Keyed by the team, so a secret shown for one team never stays under another's settings. */
export function GatewayKeysPage() {
  const { team } = useTeam();
  return <TeamGatewayKeys key={team.id} />;
}

function TeamGatewayKeys() {
  const { team } = useTeam();
  const t = useTranslations('team.gatewayKeys');
  const word = useTeamError();
  const keys = useApi<GatewayKey[]>(`teams/${team.id}/gateway-keys`);
  const configs = useApi<TeamConfig[]>(`teams/${team.id}/configs`);
  const { pending, run } = useMutation(keys.reload);
  const [name, setName] = useState('');
  const [days, setDays] = useState('90');
  const [created, setCreated] = useState<Created | null>(null);
  return <>
    <PageHeader title={t('title')} description={t('description')} />
    <Card>
      <CardHeader>
        <CardTitle>{t('create')}</CardTitle>
        <CardDescription>{t('createHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            setCreated(await api<Created>(`teams/${team.id}/gateway-keys`, { body: { name, expiresInDays: Number(days) } }));
            setName('');
          }, t('created'));
        }}>
          <div className="min-w-56 flex-1">
            <Field id="key-name" label={t('name')}>
              <Input id="key-name" required maxLength={64} value={name} placeholder={t('namePlaceholder')} onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
          <Field id="key-life" label={t('expires')}>
            <Select id="key-life" label={t('expires')} value={days} options={LIFETIMES.map((d) => ({ value: String(d), label: t('days', { count: d }) }))} change={setDays} />
          </Field>
          <Button type="submit" disabled={pending || !name.trim()}>{t('createButton')}</Button>
        </form>
      </CardContent>
    </Card>
    {created && <Card>
      <CardHeader>
        <CardTitle>{t('secretTitle', { name: created.name })}</CardTitle>
        <CardDescription>{t('secretHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <Snippet label={t('environment')} text={`export ${keyVariable(team.id)}=${created.secret}`} />
        {configs.data && <Snippet label={t('openCode')} text={openCodeSettings(location.origin, team.id, team.name, configs.data)} />}
        <p className="text-muted-foreground">{t('openCodeHint')}</p>
      </CardContent>
    </Card>}
    {!!keys.error && <p role="alert" className="text-sm text-destructive">{word(keys.error)}</p>}
    {keys.data && <GatewayKeyList keys={keys.data} reload={keys.reload} onRevoked={(id) => { if (created?.id === id) setCreated(null); }} />}
  </>;
}

function Snippet({ label, text }: { label: string; text: string }) {
  return <div className="flex flex-col gap-1.5">
    <div className="flex items-center justify-between gap-2"><span className="text-muted-foreground">{label}</span><CopyButton text={text} /></div>
    <pre className="overflow-x-auto rounded-md border bg-muted p-3 font-mono text-xs">{text}</pre>
  </div>;
}

/** The team's keys with who made them, their dates and a revoke button. */
function GatewayKeyList({ keys, reload, onRevoked }: { keys: GatewayKey[]; reload: () => Promise<unknown>; onRevoked?: (id: string) => void }) {
  const { team } = useTeam();
  const t = useTranslations('team.gatewayKeys');
  const format = useFormatter();
  const { pending, run } = useMutation(reload);
  const names = new Map(team.members.map((m) => [m.userId, personName(m)]));
  const date = (at: string) => format.dateTime(new Date(at), { dateStyle: 'medium' });
  // Read once at mount: a key that expires while the page stays open shows so on the next load.
  const [now] = useState(Date.now);
  return <Card className="overflow-hidden">
    {keys.length === 0 ? <p className="p-6 text-sm text-muted-foreground">{t('empty')}</p> : <ul className="divide-y">
      {keys.map((k) => <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-medium">{k.name}</span>
          <span className="text-xs text-muted-foreground">
            {[t('createdBy', { at: date(k.createdAt), name: names.get(k.createdBy) ?? t('formerMember') }),
              Date.parse(k.expiresAt) > now ? t('expiresAt', { at: date(k.expiresAt) }) : t('expired'),
              k.usedAt ? t('usedAt', { at: date(k.usedAt) }) : t('neverUsed')].join(' · ')}
          </span>
        </div>
        {/* A revoked key stops every harness that uses it at once, and cannot be brought back: ask first. */}
        <Button size="sm" variant="danger" disabled={pending} onClick={async () => {
          if (!(await confirmAction(t('revokeConfirm', { name: k.name }), { action: t('revoke'), destructive: true }))) return;
          void run(async () => {
            await api(`teams/${team.id}/gateway-keys/${k.id}`, { method: 'DELETE' });
            onRevoked?.(k.id);
          }, t('revoked'));
        }}>{t('revoke')}</Button>
      </li>)}
    </ul>}
  </Card>;
}
