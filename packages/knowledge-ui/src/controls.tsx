/**
 * The console's text field and list picker (`apps/web/src/components/ui/input.tsx`, `select.tsx`), drawn alike here
 * so the package's views need nothing of the host's: a field in the input's dress, and a Radix select whose trigger
 * wears the outline button's.
 */

import { Check, ChevronDown } from 'lucide-react';
import { Select as Primitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from './utils';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

/** One choice from a list, addressed by position, so an empty value ("Any status") is an ordinary choice. */
export function Select({ label, value, options, change, id, disabled, className }: {
  /** Names the control for assistive technology, and shows while nothing is chosen. */
  label: string;
  value: string;
  options: { value: string; label: string; disabled?: boolean; icon?: ReactNode }[];
  change: (value: string) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
}) {
  const selected = options.findIndex((option) => option.value === value);
  return (
    <Primitive.Root value={selected < 0 ? '' : String(selected)} disabled={disabled} onValueChange={(key) => {
      const option = options[Number(key)];
      if (option) change(option.value);
    }}>
      <Primitive.Trigger
        id={id}
        type="button"
        aria-label={label}
        className={cn(
          'inline-flex h-9 min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-4 text-sm whitespace-nowrap transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
          className,
        )}
      >
        <span className="truncate"><Primitive.Value placeholder={label} /></span>
        <Primitive.Icon><ChevronDown className="size-4 shrink-0 text-muted-foreground" /></Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal>
        {/* In a `.kui` box, as every portal of the package's (`menu-portal.tsx`). */}
        <div className="kui contents">
        <Primitive.Content position="popper" sideOffset={5} className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) rounded-lg border bg-card p-1 text-card-foreground shadow-lg">
          <Primitive.Viewport className="max-h-72 overflow-y-auto">
            {options.map((option, index) => (
              <Primitive.Item key={`${index}:${option.value}`} value={String(index)} disabled={option.disabled} className="relative rounded-md py-1.5 pr-8 pl-2.5 text-sm outline-none data-[disabled]:text-muted-foreground data-[highlighted]:bg-accent">
                <Primitive.ItemText>{option.icon ? <span className="flex min-w-0 items-center gap-2">{option.icon}<span className="truncate">{option.label}</span></span> : option.label}</Primitive.ItemText>
                <Primitive.ItemIndicator className="absolute top-1/2 right-2 -translate-y-1/2"><Check className="size-4" /></Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
        </div>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
