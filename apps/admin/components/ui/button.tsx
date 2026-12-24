import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const variants = cva('inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition active:scale-[.985] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4', {
  variants: {
    variant: {
      primary: 'bg-primary text-on-primary hover:bg-primary/90', secondary: 'border bg-surface text-ink hover:bg-sunken', ghost: 'text-primary hover:bg-primary-soft', 
      danger: 'bg-danger-fill text-on-danger hover:opacity-90', success: 'bg-success-fill text-on-success hover:opacity-90', warning: 'bg-warning-fill text-on-warning hover:opacity-90', info: 'bg-info-fill text-on-info hover:opacity-90',
    },
    size: { md: 'h-10 px-4 text-sm', sm: 'h-8 rounded-lg px-3 text-sm', lg: 'h-12 px-5', icon: 'size-10' },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
});
type Props = ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild, loading, disabled, children, type = 'button', ...props }: Props) {
  if (asChild) return <Slot.Root className={cn(variants({ variant, size }), className)} {...props}>{children}</Slot.Root>;
  return <button type={type} className={cn(variants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading} {...props}>{loading && <LoaderCircle className="animate-spin" />}{children}</button>;
}
