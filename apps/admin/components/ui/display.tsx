import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
const TONES: Record<Tone, string> = { neutral: 'bg-sunken text-muted', primary: 'bg-primary-soft text-primary', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning', danger: 'bg-danger-soft text-danger', info: 'bg-info-soft text-info' };
export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', TONES[tone])}>{children}</span>;
export const Card = ({ className, children }: { className?: string; children: ReactNode }) => <section className={cn('rounded-card bg-surface p-5', className)}>{children}</section>;
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-xl bg-line/70', className)} />;

export function PageHeader({ title, detail, children }: { title: ReactNode; detail?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="grid gap-1"><h1 className="text-3xl font-bold tracking-tight">{title}</h1>{detail && <div className="text-muted">{detail}</div>}</div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
export function EmptyState({ icon: Icon = Inbox, title, detail }: { icon?: LucideIcon; title: string; detail?: string }) {
  return <div className="grid justify-items-center gap-2 px-6 py-14 text-center"><Icon className="size-7 text-primary" /><p className="font-semibold">{title}</p>{detail && <p className="max-w-sm text-sm text-muted">{detail}</p>}</div>;
}
export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return <div role="alert" className="grid justify-items-center gap-3 px-6 py-14 text-center"><CircleAlert className="size-7 text-danger" /><p className="font-semibold">Não foi possível carregar</p><p className="text-sm text-muted">{error.message}</p><Button variant="secondary" onClick={onRetry}>Tentar de novo</Button></div>;
}
/** Os três estados de qualquer consulta: carregando, erro e dados. */
export function Loaded<T>({ query, children, skeleton }: { query: { data: T | undefined; error: Error | null; refetch: () => unknown }; children: (data: T) => ReactNode; skeleton?: ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <Card><ErrorState error={query.error} onRetry={() => void query.refetch()} /></Card>;
  return <div role="status" aria-label="Carregando">{skeleton ?? <div className="grid gap-4"><Skeleton className="h-28 rounded-card" /><Skeleton className="h-72 rounded-card" /></div>}</div>;
}
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid gap-3 text-sm">{items.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-6"><dt className="text-muted">{k}</dt><dd className={cn('text-right font-medium', typeof v === 'string' && v.length < 16 && 'whitespace-nowrap')}>{v}</dd></div>)}</dl>;
}
