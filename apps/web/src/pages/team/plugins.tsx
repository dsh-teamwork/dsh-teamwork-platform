/**
 * Pinning an npm package at an exact version as one of the team's plugins, so every member runs the same one (the
 * admin's "Pin a plugin" on the plugins page). The package and version are one field, `@scope/name@1.0.0`; the server
 * reads the icon, and the description when it is left empty, from that version's package.json. Pinning installs
 * nothing; each member confirms an install in DSH.
 */

import { useState, type ChangeEvent } from 'react';
import { useTranslations } from 'use-intl';

import { Field } from '@/components/team/field';
import { useMutation } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api, type ConfigOf } from '@/lib/api';

type Plugin = ConfigOf<'plugin'>;
type Reload = () => Promise<unknown>;

/** `@scope/name@1.0.0` as its package and version: the version follows the last `@` that does not start the name. */
export function splitSpec(spec: string) {
  const text = spec.trim();
  const at = text.lastIndexOf('@');
  return at > 0 ? { package: text.slice(0, at), version: text.slice(at + 1) } : { package: text, version: '' };
}

export function NpmPluginDialog({ teamId, reload, plugin, others = [], onClose }: { teamId: string; reload: Reload; plugin?: Plugin; others?: Plugin[]; onClose: () => void }) {
  const t = useTranslations('team.plugins');
  const { pending, run } = useMutation(reload);
  const [form, setForm] = useState({
    spec: plugin ? `${plugin.data.package}@${plugin.data.version}` : '',
    name: plugin?.name ?? '',
    description: plugin?.data.description ?? '',
    tools: plugin?.data.providesTools.join('\n') ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
  // The team's other entries of the same package, a member's shared or withdrawn one included: pinning it again
  // makes a second card, which the admin should choose knowingly.
  const twins = others.filter((p) => p.id !== plugin?.id && p.data.package === splitSpec(form.spec).package);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{plugin ? t('editTitle') : t('pin')}</DialogTitle>
          <DialogDescription>{t('dialogHint')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const spec = splitSpec(form.spec);
            if (!spec.package || !spec.version) return setError(t('specMissingVersion'));
            setError(null);
            const data = {
              package: spec.package,
              version: spec.version,
              description: form.description.trim(),
              providesTools: form.tools.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
            };
            // A new pin is named after its package unless the admin names it.
            const body = { kind: 'plugin', name: form.name.trim() || data.package.slice(0, 100), data, ...(plugin ? { version: plugin.version } : {}) };
            const path = plugin ? `teams/${teamId}/configs/${plugin.id}` : `teams/${teamId}/configs`;
            if (await run(() => api(path, { method: plugin ? 'PATCH' : 'POST', body }), t('saved'))) onClose();
          }}
        >
          <Field id="plugin-spec" label={t('spec')} hint={t('specHint')} error={error}>
            <Input id="plugin-spec" value={form.spec} onChange={set('spec')} placeholder="@scope/name@1.0.0" required autoFocus={!plugin} className="font-mono" />
          </Field>
          {twins.length > 0 && (
            <p role="status" className="border-l-[3px] border-signal bg-muted px-3 py-2 text-sm">
              {t('alreadyInTeam', { names: twins.map((p) => `${p.name} (${p.data.version}${p.assetArchived ? `, ${t('withdrawn')}` : ''})`).join(', ') })}
            </p>
          )}
          <details className="group rounded-lg border p-3 text-sm" open={!!plugin}>
            <summary className="cursor-pointer font-medium">{t('more')}</summary>
            <div className="mt-3 flex flex-col gap-4">
              <Field id="plugin-name" label={t('name')} hint={plugin ? undefined : t('nameHint')}>
                <Input id="plugin-name" value={form.name} onChange={set('name')} maxLength={100} placeholder={splitSpec(form.spec).package} />
              </Field>
              <Field id="plugin-description" label={t('about')} hint={t('aboutHint')}>
                <Textarea id="plugin-description" value={form.description} onChange={set('description')} maxLength={1000} />
              </Field>
              <Field id="plugin-tools" label={t('tools')} hint={t('toolsHint')}>
                <Textarea id="plugin-tools" value={form.tools} onChange={set('tools')} className="font-mono" />
              </Field>
            </div>
          </details>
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
