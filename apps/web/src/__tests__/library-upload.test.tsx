// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TeamConfig } from '@/lib/api';
import { api, uploadPackage } from '@/lib/api';
import { inspectPluginArchive } from '@/lib/plugin-archive';
import { PluginDialog, PresetDialog, presetExport } from '@/pages/team/library-upload';
import { importedDraft, PresetImportError } from '@/pages/team/presets';

vi.mock('use-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: vi.fn(),
  uploadPackage: vi.fn(),
}));
vi.mock('@/lib/plugin-archive', () => ({ inspectPluginArchive: vi.fn() }));
vi.mock('@/components/team/use-mutation', () => ({
  useMutation: () => ({ pending: false, run: async (action: () => Promise<unknown>, _success?: string, failure?: (error: unknown) => void) => { try { await action(); return true; } catch (error) { failure?.(error); return false; } } }),
}));
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  DialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
}));
vi.mock('@/components/ui/select', () => ({
  Select: ({ id, value, options, change }: { id: string; value: string; options: { value: string; label: string }[]; change(value: string): void }) => (
    <select id={id} value={value} onChange={(event) => change(event.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  ),
}));

const target = {
  id: 'plugin-config', kind: 'plugin', name: 'Usage statistics', version: 7,
  data: { package: '@example/usage', version: '1.0.0', description: 'Existing description' },
} as TeamConfig;
const preview = {
  package: '@example/usage', version: '1.1.0', files: ['package/package.json'],
  sha256: 'a'.repeat(64), size: 100,
};

describe('PluginDialog', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    vi.mocked(inspectPluginArchive).mockResolvedValue(preview);
    vi.mocked(uploadPackage).mockResolvedValue({ id: 'package-id', ...preview });
    vi.mocked(api).mockResolvedValue({});
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('keeps the existing description when publishing an update without editing it', async () => {
    await act(async () => {
      root.render(<PluginDialog teamId="team" configs={[target]} initialTarget={target.id} reload={async () => {}} onClose={() => {}} />);
    });
    const input = container.querySelector('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File(['archive'], 'plugin.tgz')] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    const publish = [...container.querySelectorAll('button')].find((button) => button.textContent === 'publish')!;
    await act(async () => {
      publish.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });
    expect(api).toHaveBeenCalledWith('teams/team/configs/plugin-config', expect.objectContaining({
      method: 'PATCH',
      body: expect.objectContaining({ version: 7, data: expect.objectContaining({ description: 'Existing description' }) }),
    }));
  });

  it('retries publication without uploading the same bytes again', async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error('lost response')).mockResolvedValue({});
    await act(async () => {
      root.render(<PluginDialog teamId="team" configs={[target]} initialTarget={target.id} reload={async () => {}} onClose={() => {}} />);
    });
    const input = container.querySelector('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File(['archive'], 'plugin.tgz')] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    for (let attempt = 0; attempt < 2; attempt++) {
      const publish = [...container.querySelectorAll('button')].find((button) => button.textContent === 'publish')!;
      await act(async () => {
        publish.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await Promise.resolve();
      });
    }
    expect(uploadPackage).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledTimes(2);
  });
});

describe('preset import and export', () => {
  const preset = {
    id: 'preset-id', kind: 'preset', name: 'Reviewer', version: 3, updatedAt: '2026-11-30T00:00:00Z',
    data: {
      avatar: 'researcher', description: 'Review work', instructions: 'Start a session', outputDescription: 'Findings',
      systemPrompt: 'Inspect carefully', requiredTools: ['read'], optionalTools: ['bash'],
    },
  } as Extract<TeamConfig, { kind: 'preset' }>;

  it('round-trips the portable JSON through the complete editor draft', () => {
    const exported = JSON.parse(presetExport(preset));
    expect(exported).toEqual({ kind: 'preset', name: preset.name, data: preset.data });
    expect(exported.memberAsset).toBeUndefined();
    expect(importedDraft(exported)).toMatchObject({
      name: 'Reviewer', description: 'Review work', systemPrompt: 'Inspect carefully', required: ['read'], optional: ['bash'],
    });
  });

  it('reads a file from before presets depended on nothing, and refuses one that depends on anything', () => {
    // ADR 0105: empty lists are what an older export holds; a plugin, skill or MCP server listed is refused.
    const old = { kind: 'preset', name: 'Reviewer', data: { ...preset.data, pluginDependencies: [], skills: [], mcpServers: [] } };
    expect(importedDraft(old)).toMatchObject({ name: 'Reviewer', required: ['read'] });
    const pinned = { kind: 'preset', name: 'Reviewer', data: { ...preset.data, skills: [{ configId: 's1', version: 1 }] } };
    expect(() => importedDraft(pinned)).toThrow('data.skills');
  });

  it('hands a valid file to the editor without publishing it directly', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    const onImport = vi.fn();
    try {
      await act(async () => { root.render(<PresetDialog onImport={onImport} onClose={() => {}} />); });
      const input = container.querySelector('input[type=file]')!;
      Object.defineProperty(input, 'files', { value: [new File([presetExport(preset)], 'preset.json')] });
      await act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await Promise.resolve();
      });
      expect(onImport).toHaveBeenCalledWith(expect.objectContaining({ name: 'Reviewer', systemPrompt: 'Inspect carefully' }));
      expect(api).not.toHaveBeenCalled();
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it('names an unknown field instead of silently dropping it', () => {
    expect(() => importedDraft({ kind: 'preset', name: 'Broken', data: { unexpected: true } }))
      .toThrowError(expect.objectContaining({ path: 'data.unexpected' }) as PresetImportError);
    // A preset names no model (ADR 0079); a file exported when one could is refused by the field it names.
    expect(() => importedDraft({ kind: 'preset', name: 'Broken', data: { modelConfigId: 'model' } }))
      .toThrowError(expect.objectContaining({ path: 'data.modelConfigId' }) as PresetImportError);
  });
});
