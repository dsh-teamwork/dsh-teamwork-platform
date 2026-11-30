import { afterEach, expect, it, vi } from 'vitest';

import { api, ApiError } from '@/lib/api';

afterEach(() => vi.unstubAllGlobals());

it('keeps server field issues with the failed request', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    error: 'invalid_request',
    issues: [{ path: ['data', 'modelConfigId'], message: 'Choose one model mode' }],
  }, { status: 400 })));
  const request = api('teams/team/configs', { method: 'POST', body: {} });
  await expect(request).rejects.toMatchObject({
    code: 'invalid_request',
    issues: [{ path: ['data', 'modelConfigId'], message: 'Choose one model mode' }],
  } satisfies Partial<ApiError>);
});
