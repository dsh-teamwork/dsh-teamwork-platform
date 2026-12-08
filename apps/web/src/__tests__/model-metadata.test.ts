import { catalogEntry, catalogVendors, PROVIDER_CATALOG, providerMark } from '@dsh-teamwork/shared';
import { afterEach, expect, it, vi } from 'vitest';

import { api } from '@/lib/api';
vi.mock('@/lib/api', () => ({ api: vi.fn() }));
afterEach(() => vi.resetAllMocks());

import en from '@/messages/en.json';
import zh from '@/messages/zh-CN.json';
import { agreedValues, changedValues, completeRates, exactMatches, lookupReference, pricingProvider, referenceFrom, suggestedRates, type ModelMetadata } from '@/lib/model-metadata';

it('uses each plan vendor and region metered offering for reference pricing', () => {
  expect(pricingProvider('minimax-cn-coding-plan')).toBe('minimax-cn');
  expect(pricingProvider('minimax-coding-plan')).toBe('minimax');
  expect(pricingProvider('kimi-code-plan-cn')).toBe('moonshotai-cn');
  expect(pricingProvider('kimi-code-plan-global')).toBe('moonshotai');
  expect(pricingProvider('openrouter')).toBe('openrouter');
  expect(pricingProvider('custom')).toBe('custom');
});

it('imports metered rates while retaining plan capabilities and the actual pricing source', async () => {
  vi.mocked(api).mockResolvedValueOnce({ models: [{ id: 'MiniMax-M2.7', provider: 'minimax-cn-coding-plan', contextWindow: 205000, prices: { input: '0', output: '0' } }], usdToCny: '7' })
    .mockResolvedValueOnce({ models: [{ id: 'MiniMax-M2.7', provider: 'minimax-cn', contextWindow: 100000, prices: { input: '1', output: '2', cacheRead: '0.1' } }], usdToCny: '7' });
  const result = await lookupReference('team', 'minimax-cn-coding-plan', 'MiniMax-M2.7');
  expect(result?.details.contextWindow).toBe(205000);
  expect(result?.rates).toEqual({ input: '7', output: '14', cacheRead: '0.7', cacheWrite: '7' });
  expect(result?.from).toBe('minimax-cn / MiniMax-M2.7');
  expect(api).toHaveBeenLastCalledWith('teams/team/model-metadata/lookup', { body: { source: 'models_dev', provider: 'minimax-cn', query: 'MiniMax-M2.7', pricing: true } });
});

it('does not fall back to free plan rates when the metered reference is missing', async () => {
  vi.mocked(api).mockResolvedValueOnce({ models: [{ id: 'm', provider: 'minimax-coding-plan', prices: { input: '0', output: '0' } }], usdToCny: '7' })
    .mockResolvedValueOnce({ models: [], usdToCny: '7' });
  expect((await lookupReference('team', 'minimax-coding-plan', 'm'))?.rates).toBeNull();
});

it('converts automatically supplied FX to simple rates without floating point drift', () => {
  expect(suggestedRates({ input: '2.5', output: '10', cacheRead: '0' }, '6.6665')).toEqual({ input: '17', output: '67', cacheRead: '0' });
  expect(suggestedRates({ input: '0.035' }, '6.6665')).toEqual({ input: '0.24' });
});

it('retains unknown buckets and never rounds a positive supplier cost to free', () => {
  expect(suggestedRates({}, '7')).toEqual({});
  expect(suggestedRates({ input: '0.000000000001' }, '7')).toEqual({ input: '0.001' });
  expect(suggestedRates({ input: '1' }, '')).toBeNull();
  expect(suggestedRates({ input: '1' }, '0')).toBeNull();
  expect(suggestedRates({ input: '1000000000' }, '7')).toBeNull();
});

it('names each listed provider as Models.dev does, and finds it by name, then by address', () => {
  expect(PROVIDER_CATALOG.map((p) => p.id)).toEqual([
    'deepseek', 'openai', 'alibaba-cn', 'moonshotai-cn', 'moonshotai', 'kimi-code-plan-cn', 'kimi-code-plan-global', 'zhipuai', 'volcengine',
    'minimax-cn', 'minimax', 'minimax-cn-coding-plan', 'minimax-coding-plan', 'siliconflow-cn', 'openrouter',
  ]);
  const at = (baseUrl: string, name = 'renamed') => catalogEntry({ name, baseUrl })?.id;
  expect(at('https://dashscope.aliyuncs.com/compatible-mode/v1/')).toBe('alibaba-cn');
  expect(at('https://api.kimi.com/coding/v1')).toBe('kimi-code-plan-cn');
  expect(at('https://custom.example/v1')).toBeUndefined();
  // A plan shares its region's address with metered billing: only its name tells them apart.
  expect(at('https://api.minimaxi.com/v1', 'minimax-cn-coding-plan')).toBe('minimax-cn-coding-plan');
  expect(at('https://api.minimaxi.com/v1')).toBe('minimax-cn');
  // The name wins over a stale address, so an edited address keeps reading its entry.
  expect(at('https://api.minimax.io/v1', 'minimax-coding-plan')).toBe('minimax-coding-plan');
  // Every listed provider is drawn by its maker's mark, from its Models.dev id alone, and one tile holds one maker.
  expect(catalogVendors().map(({ vendor, offerings }) => [vendor, providerMark(offerings[0].id), offerings.length])).toEqual([
    ['deepseek', 'deepseek', 1], ['openai', 'openai', 1], ['alibaba', 'qwen', 1], ['kimi', 'kimi', 4], ['zhipuai', 'zhipu', 1],
    ['volcengine', 'doubao', 1], ['minimax', 'minimax', 4], ['siliconflow', 'siliconflow', 1], ['openrouter', 'openrouter', 1],
  ]);
  expect(PROVIDER_CATALOG.every((p) => providerMark(p.id) === providerMark(PROVIDER_CATALOG.find((q) => q.vendor === p.vendor)!.id))).toBe(true);
  // A maker with several offerings offers each region and billing at most once.
  for (const { offerings } of catalogVendors()) expect(new Set(offerings.map((p) => `${p.region}/${p.billing}`)).size).toBe(offerings.length);
});

it('words every maker and plan in both languages', () => {
  for (const messages of [en, zh]) {
    for (const { vendor, offerings } of catalogVendors()) {
      expect(messages.team.catalog[vendor as keyof typeof messages.team.catalog], vendor).toBeTruthy();
      if (offerings.some((p) => p.billing === 'plan')) expect(messages.team.catalogPlans[vendor as keyof typeof messages.team.catalogPlans], vendor).toBeTruthy();
    }
  }
});

it('fills only from exact ids, and from several only when they agree', () => {
  const m = (id: string, provider = 'p'): ModelMetadata => ({ id, name: id, provider, prices: {} });
  expect(exactMatches([m('qwen-max-latest'), m('Qwen-Max')], 'qwen-max ')).toEqual([m('Qwen-Max')]);
  expect(agreedValues([{ contextWindow: 204800, vision: undefined }, { vision: undefined, contextWindow: 204800 }])).toEqual({ contextWindow: 204800, vision: undefined });
  expect(agreedValues([{ contextWindow: 32768 }, { contextWindow: 131072 }])).toBeNull();
  expect(agreedValues([])).toBeNull();
});

it('never counts an unknown or an equal value as a change', () => {
  expect(changedValues<Record<string, number | boolean | undefined>>({ contextWindow: 128000, maxTokens: undefined, vision: false }, { contextWindow: 128000, maxTokens: 8192, vision: undefined })).toEqual({ maxTokens: 8192 });
});

it('saves a reference rate only with an input and an output price, charging a missing cache rate as input', () => {
  expect(completeRates({ input: '2', output: '8' })).toEqual({ input: '2', output: '8', cacheRead: '2', cacheWrite: '2' });
  expect(completeRates({ input: '2', output: '8', cacheRead: '0.2', cacheWrite: '0' })).toEqual({ input: '2', output: '8', cacheRead: '0.2', cacheWrite: '0' });
  expect(completeRates({ input: '2' })).toBeNull();
  expect(completeRates(null)).toBeNull();
});

it('reads a reference only from agreeing exact matches, and prices it only with an exchange rate', () => {
  const m = (provider: string, input: string, contextWindow = 128000): ModelMetadata => ({ id: 'deepseek-chat', name: 'DeepSeek', provider, contextWindow, prices: { input, output: '1.1', cacheRead: '0.07' } });
  expect(referenceFrom([m('deepseek', '0.27')], 'DeepSeek-Chat', '7')).toEqual({
    from: 'deepseek / deepseek-chat',
    details: { contextWindow: 128000, maxTokens: undefined, vision: undefined },
    rates: { input: '1.9', output: '7.7', cacheRead: '0.49', cacheWrite: '1.9' },
  });
  expect(referenceFrom([m('a', '0.27'), m('b', '0.27')], 'deepseek-chat', '7')?.from).toBe('deepseek-chat');
  // Disagreeing prices leave the rate to the admin; agreeing limits are still filled.
  const split = referenceFrom([m('a', '0.27'), m('b', '0.3')], 'deepseek-chat', '7');
  expect(split?.rates).toBeNull();
  expect(split?.details.contextWindow).toBe(128000);
  expect(referenceFrom([m('a', '0.27')], 'deepseek-chat', undefined)?.rates).toBeNull();
  expect(referenceFrom([m('a', '0.27')], 'deepseek-reasoner', '7')).toBeNull();
});
