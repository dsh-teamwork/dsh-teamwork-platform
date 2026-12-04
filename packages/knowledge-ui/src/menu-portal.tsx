import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';

/**
 * A menu's portal, its content inside a `.kui` box that lays nothing out: the stylesheet the plugin loads scopes
 * every rule to `.kui` (scripts/build.mjs), and a portal leaves the editor's own box for the end of the page.
 */
export function MenuPortal({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu.Portal>
      <div className="kui contents">{children}</div>
    </DropdownMenu.Portal>
  );
}
