import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

import { ModelRateSummary } from '@/pages/team/model-rate';
import { useApi } from '@/lib/use-api';

vi.mock('@/lib/use-api', () => ({ useApi: vi.fn() }));
vi.mock('@/components/team/use-mutation', () => ({ useTeamError: () => () => 'Request failed' }));
vi.mock('use-intl', () => ({ useLocale: () => 'en', useTranslations: () => (key: string) => key }));

const props = { teamId: 'team', configId: 'model', name: 'Model', admin: true, provider: 'provider', model: 'upstream' };

it('shows all four saved prices in points per million tokens, including zero', () => {
  vi.mocked(useApi).mockReturnValue({ data: { configured: true, input: '2.5', output: '10', cacheRead: '0', cacheWrite: '0.000001' }, reload: vi.fn(), error: undefined });
  const html = renderToStaticMarkup(<ModelRateSummary {...props} />);
  expect(html).not.toContain('pointsUnit');
  expect(html).toContain('grid-cols-[auto_auto_auto_auto]');
  expect(html.indexOf('pointBuckets.input')).toBeLessThan(html.indexOf('pointBuckets.cacheRead'));
  expect(html.indexOf('pointBuckets.cacheRead')).toBeLessThan(html.indexOf('pointBuckets.output'));
  expect(html.indexOf('pointBuckets.output')).toBeLessThan(html.indexOf('pointBuckets.cacheWrite'));
  expect(html).toContain('aria-label="rate"');
  for (const value of ['2,500', '10,000', '0', '0.001']) expect(html).toContain(`>${value}</dd>`);
  for (const key of ['input', 'output', 'cacheRead', 'cacheWrite']) expect(html).toContain(`pointBuckets.${key}`);
});

it('does not present an unconfigured or failed rate as a free model', () => {
  vi.mocked(useApi).mockReturnValue({ data: { configured: false, input: '0', output: '0' }, reload: vi.fn(), error: undefined });
  expect(renderToStaticMarkup(<ModelRateSummary {...props} />)).toContain('unpriced');
  vi.mocked(useApi).mockReturnValue({ data: undefined, reload: vi.fn(), error: new Error('failed') });
  const html = renderToStaticMarkup(<ModelRateSummary {...props} />);
  expect(html).toContain('Request failed');
  expect(html).not.toContain('<dd');
});
