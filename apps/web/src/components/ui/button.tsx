import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import * as React from 'react';

import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4.5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        outline: 'border border-input bg-background hover:bg-accent hover:text-accent-foreground',
        ghost: 'hover:bg-accent active:bg-secondary-foreground/10 aria-pressed:bg-brand/10 aria-pressed:text-tool-selected data-[filtered=true]:bg-brand/10 data-[filtered=true]:text-tool-selected',
        danger: 'text-destructive hover:bg-destructive/10 active:bg-destructive/15',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 rounded-md px-2.5 [&_svg]:size-4',
        default: 'h-9 px-4',
        lg: 'h-10 px-6',
        icon: 'size-9 shrink-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({
  className,
  size,
  variant = size === 'icon' ? 'ghost' : 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'button';
  const title = props.title ?? (asChild ? undefined : props['aria-label']);
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} title={title} />;
}
