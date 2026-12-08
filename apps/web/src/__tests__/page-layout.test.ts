import { expect, it } from 'vitest';

import { PAGE_COLUMN } from '@/components/page';

it('lets bounded content pages scroll rather than shrink and clip their sections', () => {
  // Statistics panels use overflow-hidden for rounded corners. Their automatic
  // minimum flex size is therefore zero; bounded page columns must opt out of shrinking.
  expect(PAGE_COLUMN.split(' ')).toContain('[&>*]:shrink-0');
});
