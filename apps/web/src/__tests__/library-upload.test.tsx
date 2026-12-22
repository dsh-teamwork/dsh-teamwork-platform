// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TeamConfig } from '@/lib/api';
import { api, uploadPackage } from '@/lib/api';
import { inspectPluginArchive } from '@/lib/plugin-archive';
import { PluginDialog } from '@/pages/team/library-upload';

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
