'use client';
import { Switch as RadixSwitch } from 'radix-ui';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/utils';

const control = 'h-10 w-full rounded-xl border bg-surface px-3 text-sm outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15 aria-invalid:border-danger';

interface FieldProps { label: string; error?: string; hint?: string }
function Shell({ id, label, error, hint, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children}
      {(error ?? hint) && <p id={`${id}-note`} className={cn('text-sm text-muted', error && 'text-danger')}>{error ?? hint}</p>}
    </div>
  );
}
export function Field({ label, error, hint, className, ...props }: FieldProps & ComponentProps<'input'>) {
  const id = useId();
  return <Shell {...{ id, label, error, hint }}><input id={id} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} className={cn(control, className)} {...props} /></Shell>;
}
export function TextArea({ label, error, hint, className, ...props }: FieldProps & ComponentProps<'textarea'>) {
  const id = useId();
  return <Shell {...{ id, label, error, hint }}><textarea id={id} rows={3} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} className={cn(control, 'h-auto resize-y py-2.5', className)} {...props} /></Shell>;
}
export function SelectField({ label, error, hint, className, ...props }: FieldProps & ComponentProps<'select'>) {
  const id = useId();
  return <Shell {...{ id, label, error, hint }}><select id={id} className={cn(control, className)} {...props} /></Shell>;
}
export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <RadixSwitch.Root id={id} checked={checked} onCheckedChange={onChange} className="h-6 w-11 shrink-0 rounded-full bg-muted/50 p-0.5 transition data-[state=checked]:bg-primary"><RadixSwitch.Thumb className="block size-5 rounded-full bg-white shadow transition data-[state=checked]:translate-x-5" /></RadixSwitch.Root>
    </div>
  );
}
