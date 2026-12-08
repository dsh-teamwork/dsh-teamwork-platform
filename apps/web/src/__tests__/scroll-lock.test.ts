import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const dialog = readFileSync(new URL('../components/ui/dialog.tsx', import.meta.url), 'utf8');

it('dims the reserved root gutter only while a dialog overlay is mounted', () => {
  expect(dialog).toContain('data-slot="dialog-overlay"');
  expect(css).toMatch(/html:has\(\[data-slot='dialog-overlay'\]\)\s*\{\s*background-color:\s*color-mix\(in srgb, var\(--foreground\) 30%, var\(--background\)\);/);
});

const css = readFileSync(new URL('../globals.css', import.meta.url), 'utf8');

it('does not reserve a second scrollbar gap when Radix locks a stable-gutter page', () => {
  // jsdom cannot measure classic scrollbars. Pin the CSS integration contract:
  // the browser keeps the gutter, Radix keeps the lock, and its extra margin is removed.
  expect(css).toMatch(/html:has\(\.page-column\)\s*\{\s*scrollbar-gutter:\s*stable;/);
  const rule = css.match(/@supports\s*\(scrollbar-gutter:\s*stable\)\s*\{\s*html:has\(\.page-column\)\s+body\[data-scroll-locked\]\s*\{([^}]+)\}/)?.[1];
  expect(rule).toBeDefined();
  expect(rule).toMatch(/margin-right:\s*0\s*!important/);
  expect(rule).toMatch(/--removed-body-scroll-bar-size:\s*0px\s*!important/);
  expect(rule).not.toMatch(/overflow\s*:/);
});

it('shows the viewport scrollbar only for overflowing pages without removing the body scroll lock', () => {
  expect(css).toMatch(/html:has\(\.page-column\):has\(body\[data-scroll-locked\]\)\s*\{\s*overflow-y:\s*auto;/);
  const bodyRule = css.match(/html:has\(\.page-column\)\s+body\[data-scroll-locked\]\s*\{([^}]+)\}/)?.[1];
  expect(bodyRule).not.toMatch(/overflow(?:-y)?:\s*(?:auto|scroll|visible)/);
});
