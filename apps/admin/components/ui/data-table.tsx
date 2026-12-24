'use client';
import type { Page } from '@carona/shared';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useDeferredValue, useEffect, useState } from 'react';
import { useAdmin } from '@/lib/api';
import { cn, plural } from '@/lib/utils';
import { Button } from './button';
import { Card, EmptyState, ErrorState, Skeleton } from './display';

export interface Column<T> { head: string; cell: (row: T) => ReactNode; className?: string }

export function Table<T>({ columns, rows, rowKey, href }: { columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; href?: (r: T) => string }) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b text-muted">{columns.map((c) => <th key={c.head} scope="col" className={cn('px-5 py-3 font-medium whitespace-nowrap', c.className)}>{c.head}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={href && ((e) => { if (!(e.target as HTMLElement).closest('a,button')) router.push(href(r)); })} className={cn('border-b last:border-0', href && 'cursor-pointer transition-colors hover:bg-sunken')}>
              {columns.map((c) => <td key={c.head} className={cn('px-5 py-3.5 align-middle', c.className)}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Lista com busca, filtro e páginas, tudo resolvido pela API. */
export function PagedTable<T>({ path, columns, rowKey, href, filters, search, empty, noun }: {
  path: string; columns: Column<T>[]; rowKey: (r: T) => string; href?: (r: T) => string; filters?: { value: string; label: string }[]; search?: string; empty: string; noun: [string, string];
}) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const term = useDeferredValue(q.trim());
  const [query, setQuery] = useState(term);
  useEffect(() => { const t = setTimeout(() => setQuery(term), 250); return () => clearTimeout(t); }, [term]);
  const params = new URLSearchParams({ page: String(page), ...(query && { q: query }), ...(status && { status }) });
  const { data, error, refetch, isPlaceholderData } = useAdmin<Page<T>>(`${path}?${params}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Card className="p-0">
      {(filters || search) && (
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          {search && <label className="relative w-full sm:w-72"><Search className="absolute top-3 left-3 size-4 text-muted" /><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={search} aria-label={search} className="h-10 w-full rounded-xl bg-sunken pr-3 pl-9 text-sm outline-none placeholder:text-muted focus:ring-3 focus:ring-primary/15" /></label>}
          {filters && <div role="group" aria-label="Filtrar" className="flex max-w-full gap-1 overflow-x-auto">{[{ value: '', label: 'Todos' }, ...filters].map((f) => <button key={f.value} aria-pressed={status === f.value} onClick={() => { setStatus(f.value); setPage(1); }} className="h-9 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted transition hover:text-ink aria-pressed:bg-primary-soft aria-pressed:text-primary">{f.label}</button>)}</div>}
        </div>
      )}
      {!data ? (error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <div role="status" aria-label="Carregando" className="grid gap-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>)
        : data.items.length === 0 ? <EmptyState title={q || status ? 'Nada encontrado com este filtro' : empty} />
        : <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}><Table columns={columns} rows={data.items} rowKey={rowKey} {...(href && { href })} /></div>}
      {data && data.total > 0 && (
        <footer className="flex items-center justify-between gap-4 border-t px-5 py-3 text-sm text-muted">
          <span>{plural(data.total, ...noun)}</span>
          {pages > 1 && <div className="flex items-center gap-2"><Button variant="ghost" size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button><span>{page} de {pages}</span><Button variant="ghost" size="icon" aria-label="Próxima página" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight /></Button></div>}
        </footer>
      )}
    </Card>
  );
}
