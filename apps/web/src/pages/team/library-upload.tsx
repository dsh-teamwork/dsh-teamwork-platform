/**
 * Sharing a preset, plugin, skill or MCP server: a preset exported as JSON, a plugin's npm archive inspected first, a
 * skill's archive, which the server reads (docs/tech/team-catalogue.md, "Skills"), or an MCP server's template, whose
 * secrets never leave the browser (lib/mcp-template.ts).
 */

import { Package } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';

import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError, uploadPackage, uploadSkillArchive, type ApiIssue, type Schemas, type TeamConfig } from '@/lib/api';
import { credentialsFor, headerLines, parseHeaderLines, parsePasted, serverNameFrom, withoutSecrets, type McpTemplate } from '@/lib/mcp-template';
import { inspectPluginArchive, PluginArchiveError, type PluginPreview } from '@/lib/plugin-archive';
import { droppedFolder, folderFiles, skillArchive, SkillPackError, type SkillFile } from '@/lib/skill-archive';
import { cn } from '@/lib/utils';
import { importedDraft, PresetImportError, type Draft } from './presets';

type PluginConfig = Extract<TeamConfig, { kind: 'plugin' }>;
type SkillConfig = Extract<TeamConfig, { kind: 'skill' }>;
type McpConfig = Extract<TeamConfig, { kind: 'mcp' }>;
type Reload = () => Promise<unknown>;

/** The portable shape shared by the console and the plugin's publication tool. */
export function presetExport(preset: Extract<TeamConfig, { kind: 'preset' }>) {
  return JSON.stringify({ kind: 'preset', name: preset.name, data: preset.data }, null, 2);
}

export function downloadPreset(preset: Extract<TeamConfig, { kind: 'preset' }>) {
  const url = URL.createObjectURL(new Blob([presetExport(preset)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `teamwork-preset-${preset.id}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** A file picked by click or dropped on the box; a dropped folder, where `folder` takes one. */
function DropZone({ accept, label, hint, pick, folder, children }: { accept: string; label: string; hint: string; pick: (file: File) => void; folder?: (entry: FileSystemDirectoryEntry) => void; children?: ReactNode }) {
  const [over, setOver] = useState(false);
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const entry = e.dataTransfer.items[0]?.webkitGetAsEntry?.();
        if (folder && entry?.isDirectory) return folder(entry as FileSystemDirectoryEntry);
        const file = e.dataTransfer.files[0];
        if (file) pick(file);
      }}
      className={cn('flex flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 py-8 text-center text-sm', over ? 'border-ring bg-accent' : 'hover:bg-accent')}
    >
      <Package className="size-5 text-muted-foreground" aria-hidden />
      <span className="font-medium">{label}</span>
      <span className="text-xs text-muted-foreground">{hint}</span>
      {children}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) pick(file);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/** Read a preset export, then hand its complete draft to the existing editor for review and publication. */
export function PresetDialog({ target, onImport, onClose }: { target?: Extract<TeamConfig, { kind: 'preset' }>; onImport: (draft: Draft) => void; onClose: () => void }) {
  const t = useTranslations('team.library.upload');
  const [reading, setReading] = useState(false);
  const [invalid, setInvalid] = useState<string | null>(null);

  async function read(file: File) {
    if (reading) return;
    setReading(true);
    setInvalid(null);
    try {
      if (file.size > 65536) throw Error('too large');
      const draft = importedDraft(JSON.parse(await file.text()));
      onImport(target ? { ...draft, name: target.name } : draft);
    } catch (error) {
      setInvalid(error instanceof PresetImportError ? error.path : '');
    } finally {
      setReading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !reading && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(target ? 'uploadVersion' : 'importPreset')}</DialogTitle>
          <DialogDescription>{t('importHint')}</DialogDescription>
          {target && <p className="text-sm font-medium">{target.name} · v{target.version}</p>}
        </DialogHeader>
        <DropZone accept=".json,application/json" label={t(reading ? 'readingPreset' : 'dropPreset')} hint={t('presetLimit')} pick={(file) => void read(file)} />
        {invalid !== null && (
          <p role="alert" className="text-sm text-destructive">
            {invalid ? t('invalidFieldAt', { path: invalid }) : t('invalidFile')}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={reading} onClick={onClose}>{t('cancel')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Inspect, upload and publish a plugin package to the current team. */
export function PluginDialog({ teamId, configs, initialTarget, reload, onClose }: { teamId: string; configs: TeamConfig[]; initialTarget?: string; reload: Reload; onClose: () => void }) {
  const t = useTranslations('team.library.upload');
  const { pending, run } = useMutation(reload);
  const initial = configs.find((c): c is PluginConfig => c.id === initialTarget && c.kind === 'plugin');
  const [plugin, setPlugin] = useState<{ file: File; preview: PluginPreview } | null>(null);
  const [target, setTarget] = useState(initial?.id ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [note, setNote] = useState(initial?.kind === 'plugin' ? initial.data.description : '');
  const [invalid, setInvalid] = useState<PluginArchiveError | null>(null);
  const [uploaded, setUploaded] = useState<Schemas['PluginPackage'] | null>(null);
  const [stage, setStage] = useState<'inspecting' | 'uploading' | 'publishing' | null>(null);
  const plugins = configs.filter((c): c is PluginConfig => c.kind === 'plugin');
  const existing = plugins.find((c) => c.id === target);
  const targetMissing = !!initialTarget && !existing;
  const busy = pending || stage !== null;

  const resetPreview = () => {
    setPlugin(null);
    setUploaded(null);
    setInvalid(null);
    setName(existing?.name ?? '');
    setNote(existing?.data.description ?? '');
  };
  const changeTarget = (id: string) => {
    const next = plugins.find((c) => c.id === id);
    setTarget(id);
    setName(next?.name ?? plugin?.preview.package ?? '');
    setNote(next?.data.description ?? '');
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initialTarget ? t('uploadVersion') : t('uploadPlugin')}</DialogTitle>
          <DialogDescription>{t('publicationHint')}</DialogDescription>
        </DialogHeader>
        {!plugin ? (
          <DropZone
            accept=".tgz,.gz"
            label={t(stage === 'inspecting' ? 'inspecting' : 'dropPlugin')}
            hint={t('pluginLimit')}
            pick={async (file) => {
              setStage('inspecting');
              setInvalid(null);
              try {
                const preview = await inspectPluginArchive(file);
                setPlugin({ file, preview });
                setUploaded(null);
                if (!existing) setName(preview.package);
              } catch (error) {
                setInvalid(error instanceof PluginArchiveError ? error : new PluginArchiveError('invalid'));
              } finally {
                setStage(null);
              }
            }}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-lg border p-3 text-sm">
              <p className="font-medium">
                {plugin.preview.package} <span className="text-muted-foreground">@ {plugin.preview.version}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{t('archiveSize', { size: (plugin.preview.size / 1048576).toFixed(2) })}</p>
              <p className="mt-1 font-mono text-xs break-all text-muted-foreground">SHA-256 {plugin.preview.sha256}</p>
              <details className="mt-2">
                <summary className="text-xs text-muted-foreground hover:text-foreground">{t('includedFiles', { count: plugin.preview.files.length })}</summary>
                <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-muted p-2.5 font-mono text-xs">{plugin.preview.files.join('\n')}</pre>
              </details>
            </div>
            <Label htmlFor="plugin-target">{t('target')}</Label>
            <Select
              id="plugin-target"
              label={t('target')}
              value={target}
              options={[{ value: '', label: t('newPlugin') }, ...plugins.map((c) => ({ value: c.id, label: `${c.name} · v${c.version}` }))]}
              change={changeTarget}
              className="w-full"
            />
            <Label htmlFor="plugin-name">{t('resourceName')}</Label>
            <Input id="plugin-name" value={name} maxLength={120} disabled={!!existing} onChange={(e) => setName(e.target.value)} />
            <Label htmlFor="plugin-note">{t('assetDescription')}</Label>
            <Textarea id="plugin-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        )}
        {invalid && (
          <p role="alert" className="text-sm text-destructive">
            {t(`archive_${invalid.problem}`, { file: invalid.file ?? '' })}
          </p>
        )}
        {targetMissing && <p role="alert" className="text-sm text-destructive">{t('targetUnavailable')}</p>}
        <DialogFooter>
          {plugin && <Button variant="outline" disabled={busy} onClick={resetPreview}>{t('replaceFile')}</Button>}
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button
            disabled={busy || !plugin || !name.trim() || targetMissing}
            onClick={async () => {
              if (!plugin) return;
              setStage('uploading');
              const ok = await run(async () => {
                const pkg = uploaded ?? await uploadPackage<Schemas['PluginPackage']>(teamId, plugin.file);
                if (pkg.sha256 !== plugin.preview.sha256) throw Error('Package mismatch');
                setUploaded(pkg);
                setStage('publishing');
                const config = {
                  kind: 'plugin',
                  name: existing?.name ?? name.trim(),
                  data: { package: pkg.package, version: pkg.version, packageId: pkg.id, sha256: pkg.sha256, description: note },
                };
                return api(existing ? `teams/${teamId}/configs/${existing.id}` : `teams/${teamId}/configs`, {
                  method: existing ? 'PATCH' : 'POST',
                  body: { ...config, memberAsset: true, ...(existing ? { version: existing.version } : {}) },
                });
              }, t('published'));
              setStage(null);
              if (ok) onClose();
            }}
          >
            {stage === 'uploading' ? t('uploading') : stage === 'publishing' ? t('publishing') : t('publish')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A skill from its archive: a gzipped tar with SKILL.md at its root, as `teamwork skill publish` packs a folder. The
 * server reads the archive as it is uploaded and refuses an unsafe one; its name and description are SKILL.md's, so
 * only what the team calls it is chosen here. `configs` are the skills the reader may publish a new version of.
 */
export function SkillDialog({ teamId, configs, initialTarget, memberAsset, reload, onClose }: {
  teamId: string;
  configs: TeamConfig[];
  initialTarget?: string;
  memberAsset: boolean;
  reload: Reload;
  onClose: () => void;
}) {
  const t = useTranslations('team.library.upload');
  const word = useTeamError();
  const { pending, run } = useMutation(reload);
  const skills = configs.filter((c): c is SkillConfig => c.kind === 'skill');
  const initial = skills.find((c) => c.id === initialTarget);
  const [archive, setArchive] = useState<Schemas['SkillArchive'] | null>(null);
  const [target, setTarget] = useState(initial?.id ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [failure, setFailure] = useState<unknown>(null);
  const [stage, setStage] = useState<'uploading' | 'publishing' | null>(null);
  const existing = skills.find((c) => c.id === target);
  const targetMissing = !!initialTarget && !initial;
  const busy = pending || stage !== null;
  // A .tgz goes up as it is; a .zip or a folder is packed into one here first (lib/skill-archive.ts).
  const upload = async (pick: File | Promise<SkillFile[]>) => {
    setStage('uploading');
    setFailure(null);
    try {
      const uploaded = await uploadSkillArchive(teamId, await skillArchive(pick instanceof File ? pick : await pick));
      setArchive(uploaded);
      if (!existing) setName(uploaded.name);
    } catch (error) {
      setFailure(error instanceof SkillPackError ? new ApiError(400, error.problem === 'too_large' ? 'payload_too_large' : error.problem === 'unsafe_zip' ? 'unsafe_skill' : 'invalid_skill_format') : error);
    } finally {
      setStage(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initialTarget ? t('uploadVersion') : t('uploadSkill')}</DialogTitle>
          <DialogDescription>{t('skillHint')}</DialogDescription>
        </DialogHeader>
        {!archive ? (
          <div className="flex flex-col gap-2">
            <DropZone
              accept=".tgz,.gz,.zip"
              label={t(stage === 'uploading' ? 'uploading' : 'dropSkill')}
              hint={t('skillLimit')}
              pick={(file) => void upload(file)}
              folder={(entry) => void upload(droppedFolder(entry))}
            />
            <label className={cn('self-center text-xs text-brand hover:underline', busy ? 'pointer-events-none opacity-50' : 'cursor-pointer')}>
              {t('pickSkillFolder')}
              <input
                type="file"
                className="sr-only"
                disabled={busy}
                // webkitdirectory picks a folder in every browser the console supports; React does not type it.
                {...{ webkitdirectory: '' }}
                onChange={(e) => {
                  const files = e.target.files;
                  if (files?.length) void upload(folderFiles(files));
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-lg border p-3 text-sm">
              <p className="font-mono font-medium">{archive.name}</p>
              <p className="mt-1 text-muted-foreground">{archive.description}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('archiveSize', { size: (archive.size / 1048576).toFixed(2) })}</p>
              <details className="mt-2">
                <summary className="text-xs text-muted-foreground hover:text-foreground">{t('includedFiles', { count: archive.files.length })}</summary>
                <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-muted p-2.5 font-mono text-xs">{archive.files.join('\n')}</pre>
              </details>
            </div>
            <Label htmlFor="skill-target">{t('target')}</Label>
            <Select
              id="skill-target"
              label={t('target')}
              value={target}
              options={[{ value: '', label: t('newSkill') }, ...skills.map((c) => ({ value: c.id, label: `${c.name} · v${c.version}` }))]}
              change={(id) => {
                setTarget(id);
                setName(skills.find((c) => c.id === id)?.name ?? archive.name);
              }}
              className="w-full"
            />
            <Label htmlFor="skill-name">{t('resourceName')}</Label>
            <Input id="skill-name" value={name} maxLength={120} disabled={!!existing} onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        {failure !== null && <p role="alert" className="text-sm text-destructive">{word(failure)}</p>}
        {targetMissing && <p role="alert" className="text-sm text-destructive">{t('targetUnavailable')}</p>}
        <DialogFooter>
          {archive && <Button variant="outline" disabled={busy} onClick={() => setArchive(null)}>{t('replaceFile')}</Button>}
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button
            disabled={busy || !archive || !name.trim() || targetMissing}
            onClick={async () => {
              if (!archive) return;
              setStage('publishing');
              const data = { archiveId: archive.id, sha256: archive.sha256, name: archive.name, description: archive.description };
              const ok = await run(
                () =>
                  api(existing ? `teams/${teamId}/configs/${existing.id}` : `teams/${teamId}/configs`, {
                    method: existing ? 'PATCH' : 'POST',
                    body: { kind: 'skill', name: existing?.name ?? name.trim(), data, memberAsset, ...(existing ? { version: existing.version } : {}) },
                  }),
                t('published'),
              );
              setStage(null);
              if (ok) onClose();
            }}
          >
            {stage === 'publishing' ? t('publishing') : t('publish')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Publishes a team MCP server, or a new version of one, as a template: its address and headers, each secret a
 * `${credential:REF}` every member fills in on their own computer. The address field also takes a configuration
 * pasted from an agent, which fills the form; a literal secret in it, or typed into a header, is taken out here and
 * never sent. Only the address and a name are asked for: the server name follows them, and each credential is asked
 * for by its reference until the admin words it under More options.
 */
export function McpDialog({ teamId, configs, initialTarget, memberAsset, reload, onClose }: {
  teamId: string;
  configs: TeamConfig[];
  initialTarget?: string;
  memberAsset: boolean;
  reload: Reload;
  onClose: () => void;
}) {
  const t = useTranslations('team.library.upload');
  const { pending, run } = useMutation(reload);
  const existing = configs.find((c): c is McpConfig => c.kind === 'mcp' && c.id === initialTarget);
  const targetMissing = !!initialTarget && !existing;
  const [name, setName] = useState(existing?.name ?? '');
  const [template, setTemplate] = useState<McpTemplate>(
    existing?.data ?? { serverName: '', transport: 'streamable-http', url: '', headers: {}, credentials: [], description: '' },
  );
  const [lines, setLines] = useState(headerLines(template.headers));
  const [notice, setNotice] = useState<string | null>(null);
  const [issues, setIssues] = useState<ApiIssue[]>([]);
  const [more, setMore] = useState(false);
  const set = <K extends keyof McpTemplate>(key: K, value: McpTemplate[K]) => setTemplate((d) => ({ ...d, [key]: value }));
  // Header lines become headers with no secret in them, and the credentials they name, whenever they are read.
  const readLines = (text: string) => {
    const { headers, removed } = withoutSecrets(parseHeaderLines(text));
    setLines(headerLines(headers));
    setTemplate((d) => ({ ...d, headers, credentials: credentialsFor(headers, d.credentials) }));
    if (removed > 0) setNotice(t('mcpSecretsRemoved', { count: removed }));
  };
  // A configuration pasted into the address field fills the form, and the field keeps only the address it named:
  // what was pasted may hold a secret, so it never reaches the field itself.
  const readPasted = (text: string) => {
    const read = parsePasted(text);
    if (!read) return setNotice(t('mcpPasteInvalid'));
    setTemplate((d) => ({ ...d, serverName: read.serverName || d.serverName, url: read.url, headers: read.headers, credentials: credentialsFor(read.headers, d.credentials) }));
    setLines(headerLines(read.headers));
    if (!existing && !name.trim()) setName(read.serverName);
    setNotice(read.removed > 0 ? t('mcpSecretsRemoved', { count: read.removed }) : t('mcpFilled'));
  };
  const credential = (ref: string, patch: Partial<McpTemplate['credentials'][number]>) =>
    set('credentials', template.credentials.map((c) => (c.ref === ref ? { ...c, ...patch } : c)));
  const title = existing?.name ?? name;
  const derived = serverNameFrom(title, template.url);

  async function publish() {
    setIssues([]);
    const { headers } = withoutSecrets(parseHeaderLines(lines));
    const data = { ...template, serverName: template.serverName || derived, headers, credentials: credentialsFor(headers, template.credentials) };
    const ok = await run(
      () =>
        api(existing ? `teams/${teamId}/configs/${existing.id}` : `teams/${teamId}/configs`, {
          method: existing ? 'PATCH' : 'POST',
          body: { kind: 'mcp', name: title.trim(), data, memberAsset, ...(existing ? { version: existing.version } : {}) },
        }),
      t('published'),
      (error) => {
        const found = error instanceof ApiError ? error.issues : [];
        setIssues(found);
        // A problem with what More options holds opens it, so the field at fault is in view.
        if (found.some((issue) => ['serverName', 'description', 'credentials'].includes(String(issue.path[1])))) setMore(true);
      },
    );
    if (ok) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-dvh max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{existing ? t('uploadVersion') : t('publishMcp')}</DialogTitle>
          <DialogDescription>{t('mcpHint')}</DialogDescription>
        </DialogHeader>
        <form
          id="mcp-editor"
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void publish();
          }}
        >
          <Label htmlFor="mcp-url">{t('mcpUrl')}</Label>
          <Input id="mcp-url" className="font-mono" placeholder="https://" value={template.url} maxLength={2000} autoFocus={!existing} onChange={(e) => set('url', e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text');
              if (!text.trim().startsWith('{')) return;
              e.preventDefault();
              readPasted(text);
            }}
          />
          {notice ? <p role="status" className="text-xs text-muted-foreground">{notice}</p> : <p className="text-xs text-muted-foreground">{t('mcpUrlHint')}</p>}
          <Label htmlFor="mcp-name">{t('resourceName')}</Label>
          <Input id="mcp-name" value={title} maxLength={120} disabled={!!existing} onChange={(e) => setName(e.target.value)} />
          <Label htmlFor="mcp-headers">{t('mcpHeaders')}</Label>
          <Textarea
            id="mcp-headers"
            className="min-h-16 font-mono text-xs"
            placeholder="Authorization: Bearer sk-…"
            value={lines}
            onChange={(e) => setLines(e.target.value)}
            onBlur={(e) => readLines(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">{t('mcpHeadersHint')}</p>
          <details className="rounded-lg border p-3 text-sm" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
            <summary className="cursor-pointer font-medium">{t('mcpMore')}</summary>
            <div className="mt-3 flex flex-col gap-3">
              <Label htmlFor="mcp-server">{t('mcpServerName')}</Label>
              <Input id="mcp-server" className="font-mono" value={template.serverName} placeholder={derived} maxLength={64} onChange={(e) => set('serverName', e.target.value)} />
              <Label htmlFor="mcp-description">{t('mcpDescription')}</Label>
              <Input id="mcp-description" value={template.description} maxLength={1000} onChange={(e) => set('description', e.target.value)} />
              {template.credentials.length > 0 && (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 font-medium">{t('mcpCredentials')}</legend>
                  <p className="text-xs text-muted-foreground">{t('mcpCredentialsHint')}</p>
                  {template.credentials.map((c) => (
                    <div key={c.ref} className="grid gap-2 sm:grid-cols-[7rem_1fr_1fr] sm:items-center">
                      <code className="truncate text-xs">{c.ref}</code>
                      <Input aria-label={t('mcpCredentialLabel', { ref: c.ref })} placeholder={t('mcpCredentialLabel', { ref: c.ref })} value={c.label} maxLength={80} onChange={(e) => credential(c.ref, { label: e.target.value })} />
                      <Input aria-label={t('mcpCredentialHelp', { ref: c.ref })} placeholder={t('mcpCredentialHelp', { ref: c.ref })} value={c.help ?? ''} maxLength={300} onChange={(e) => credential(c.ref, { help: e.target.value })} />
                    </div>
                  ))}
                </fieldset>
              )}
            </div>
          </details>
        </form>
        {issues.length > 0 && (
          <div role="alert" className="text-sm text-destructive">
            <p>{t('mcpInvalid')}</p>
            <ul className="mt-1 list-disc pl-5">
              {issues.map((issue, index) => (
                <li key={`${issue.path.join('.')}-${index}`}>
                  <code>{issue.path.slice(1).join('.') || 'data'}</code>
                </li>
              ))}
            </ul>
          </div>
        )}
        {targetMissing && <p role="alert" className="text-sm text-destructive">{t('targetUnavailable')}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" form="mcp-editor" disabled={pending || !title.trim() || !template.url || targetMissing}>
            {pending ? t('publishing') : t('publish')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
