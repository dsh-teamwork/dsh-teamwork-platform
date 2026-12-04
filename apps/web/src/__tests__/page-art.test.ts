import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

import { PAGE_COVERS } from '@dsh-teamwork/shared/page-art';

// A page names a cover by id; the console serves its artwork from public/, and a missing file is a blank band.
it('serves the artwork of every Teamwork cover', () => {
  for (const { id } of PAGE_COVERS) expect(existsSync(fileURLToPath(new URL(`../../public/knowledge-covers/${id}.svg`, import.meta.url))), id).toBe(true);
});
