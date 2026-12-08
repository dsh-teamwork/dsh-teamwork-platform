import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import { CodeSlots } from '@/components/ui/code-entry';

it('uses four staggered motion-safe rings while keeping the busy PIN field read-only', () => {
  const html = renderToStaticMarkup(<CodeSlots label="PIN" length={4} value="1234" secret disabled onChange={() => {}} />);
  expect(html.match(/motion-safe:animate-pulse/g)).toHaveLength(4);
  for (const delay of [0, 150, 300, 450]) expect(html).toContain(`animation-delay:${delay}ms`);
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('readOnly=""');
  expect(html).not.toContain('opacity-60');
  expect(html).not.toContain('animate-spin');
});

it('does not animate ordinary entry or a disabled pairing code', () => {
  for (const props of [{ secret: true, disabled: false }, { secret: false, disabled: true }]) {
    const html = renderToStaticMarkup(<CodeSlots label="Code" length={4} value="1234" {...props} onChange={() => {}} />);
    expect(html).not.toContain('animate-pulse');
    expect(html).not.toContain('animation-delay');
  }
});
