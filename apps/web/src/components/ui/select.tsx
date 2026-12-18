import { Check, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Select as Primitive } from 'radix-ui';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * The one way to pick from a list, everywhere in the console: a trigger in the
 * outline button's dress and a menu on the card surface, keyboard-accessible
 * (Radix). Options are addressed by their position, so an empty value (such as
 * "All members") is an ordinary choice rather than Radix's reserved "nothing".
 * The public pages, which run no React, draw the same look in
 * `src/public/controls.tsx`.
 */
export function Select({ label, value, options, change, id, disabled, className, menuClassName, open, onOpenChange }: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Names the control for assistive technology, and shows while nothing is chosen. */
  label: string;
  value: string;
  /** An option `disabled` shows and cannot be chosen; its label says why. `icon` leads its label, in the menu and once chosen. */
  options: { value: string; label: string; detail?: string; title?: string; disabled?: boolean; icon?: ReactNode }[];
  change: (value: string) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  menuClassName?: string;
}) {
  const selected = options.findIndex((option) => option.value === value);
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange} value={selected < 0 ? '' : String(selected)} disabled={disabled} onValueChange={(key) => {
      const option = options[Number(key)];
      if (option) change(option.value);
    }}>
      <Primitive.Trigger asChild>
        <Button id={id} type="button" variant="outline" aria-label={label} className={cn('min-w-0 justify-between font-normal', className)}>
          <span className="truncate"><Primitive.Value placeholder={label} /></span>
          <Primitive.Icon><ChevronDown className="size-4 text-muted-foreground" /></Primitive.Icon>
        </Button>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content position="popper" sideOffset={5} className={cn('z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) rounded-lg border bg-card p-1 text-card-foreground shadow-lg', menuClassName)}>
          <Primitive.Viewport className="max-h-72 overflow-y-auto">
            {options.map((option, index) => (
              <Primitive.Item key={`${index}:${option.value}`} value={String(index)} title={option.title} disabled={option.disabled} className="relative rounded-md py-1.5 pr-8 pl-2.5 text-sm outline-none data-[disabled]:text-muted-foreground data-[highlighted]:bg-accent">
                <Primitive.ItemText>{option.icon ? <span className="flex min-w-0 items-center gap-2">{option.icon}<span className="truncate">{option.label}</span></span> : option.label}</Primitive.ItemText>
                {option.detail && <span className="block truncate pl-6 text-xs text-muted-foreground" title={option.title ?? option.detail}>{option.detail}</span>}
                <Primitive.ItemIndicator className="absolute top-1/2 right-2 -translate-y-1/2"><Check className="size-4" /></Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
