'use client';
import { useState } from 'react';
import { cn, shortDate } from '@/lib/utils';

export interface Point { date: string; value: number; note?: string }

/** Barras por dia, uma série só. O valor aparece ao passar o mouse, tocar ou navegar pelo teclado. */
export function BarChart({ points, format, label }: { points: Point[]; format: (v: number) => string; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...points.map((p) => p.value), 0);
  const step = Math.ceil(points.length / 7);
  const focus = active === null ? undefined : points[active];
  return (
    <div>
      <div className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col justify-between">{[1, 0.5, 0].map((f) => <div key={f} className="relative border-t border-line"><span className="absolute top-1 left-0 bg-surface/80 pr-1 text-xs text-muted">{f > 0 && max > 0 ? format(max * f) : ''}</span></div>)}</div>
        <ul aria-label={label} className="relative flex h-52 items-end pl-20" onMouseLeave={() => setActive(null)}>
          {points.map((p, i) => (
            <li key={p.date} tabIndex={0} aria-label={`${shortDate(p.date)}: ${format(p.value)}${p.note ? `, ${p.note}` : ''}`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} className="flex h-full min-w-0 flex-1 items-end justify-center px-px">
              <div className={cn('w-full max-w-6 rounded-t bg-primary transition-opacity', active !== null && active !== i && 'opacity-40')} style={{ height: p.value > 0 ? `max(3px, ${(p.value / max) * 100}%)` : 0 }} />
            </li>
          ))}
        </ul>
        {focus && active !== null && (
          <div className="pointer-events-none absolute -top-2 z-10 rounded-xl bg-ink px-3 py-2 text-sm whitespace-nowrap text-background shadow-lg" style={{ left: `calc(5rem + (100% - 5rem) * ${(active + 0.5) / points.length})`, transform: `translateX(-${(active / points.length) * 100}%)` }}>
            <span className="opacity-75">{shortDate(focus.date)}</span> <strong>{format(focus.value)}</strong>{focus.note && <div className="opacity-75">{focus.note}</div>}
          </div>
        )}
      </div>
      <div aria-hidden className="mt-2 flex pl-20 text-xs text-muted">{points.map((p, i) => <span key={p.date} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">{i % step === 0 ? shortDate(p.date) : ''}</span>)}</div>
    </div>
  );
}

/** Comparação entre categorias, com o valor sempre escrito. */
export function ShareBars({ items }: { items: { name: string; value: number; label: string }[] }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="grid gap-4 text-sm">
      {items.map((i) => (
        <li key={i.name} className="grid gap-1.5"><div className="flex justify-between gap-4"><span className="font-medium">{i.name}</span><span className="text-muted">{i.label}</span></div><div className="h-2 rounded bg-sunken"><div className="h-2 rounded bg-primary" style={{ width: `${(i.value / max) * 100}%` }} /></div></li>
      ))}
    </ul>
  );
}
