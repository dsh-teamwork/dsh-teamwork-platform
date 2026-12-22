import { describe, expect, it } from 'vitest';

import type { TeamConfig } from '@/lib/api';

import { keyVariable, openCodeSettings } from './gateway-keys';

const model = (modelId: string, data: Record<string, unknown>) => ({ id: modelId, kind: 'model', name: modelId, modelId, data }) as unknown as TeamConfig;

describe('openCodeSettings', () => {
  it('points OpenCode at the team gateway with each model inside its limits', () => {
    const settings = JSON.parse(openCodeSettings('https://tw.example', 'Ab_c1', 'Core', [
      model('deepseek-chat', { provider: 'p', model: 'm', contextWindow: 65536, maxTokens: 8192 }),
      model('wide', { provider: 'p', model: 'm', contextWindow: 200000 }),
      model('bare', { provider: 'p', model: 'm' }),
      { id: 'p1', kind: 'plugin', name: 'A plugin', data: { package: '@a/p', version: '1.0.0' } } as unknown as TeamConfig,
    ]));
    const provider = settings.provider['teamwork-Ab_c1'];
    expect(provider.options).toEqual({ baseURL: 'https://tw.example/api/llm/teams/Ab_c1', apiKey: '{env:DSH_TEAMWORK_AB_C1_KEY}' });
    expect(provider.models).toEqual({
      'deepseek-chat': { name: 'deepseek-chat', limit: { context: 65536, output: 8192 } },
      // OpenCode would ask for 32000 output tokens; it never asks past the window.
      wide: { name: 'wide', limit: { context: 200000, output: 32000 } },
      bare: { name: 'bare' },
    });
    expect(settings.model).toBe('teamwork-Ab_c1/deepseek-chat');
    expect(keyVariable('Ab_c1')).toBe('DSH_TEAMWORK_AB_C1_KEY');
  });
});
