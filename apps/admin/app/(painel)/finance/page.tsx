'use client';
import { type AdminFinanceView, formatMoney, PAYMENT_TYPE_LABEL } from '@carona/shared';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { BarChart, ShareBars } from '@/components/bar-chart';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/data-table';
import { Card, EmptyState, Facts, Loaded, PageHeader } from '@/components/ui/display';
import { useAdmin } from '@/lib/api';
import { cn, plural, spDay } from '@/lib/utils';

const RANGES = [['Hoje', 0], ['7 dias', 6], ['30 dias', 29], ['90 dias', 89]] as const;
const input = 'h-10 rounded-xl border bg-surface px-3 text-sm';

export default function Finance() {
  const [{ from, to }, setRange] = useState(() => ({ from: spDay(29), to: spDay() }));
  const valid = from !== '' && to !== '' && from <= to;
  const query = useAdmin<AdminFinanceView>(`finance?from=${from}&to=${to}`, { enabled: valid });
  return (
    <>
      <PageHeader title="Relatórios financeiros" detail="Valores de pagamentos simulados."><Button variant="secondary" asChild><a href={`/api/admin/finance.csv?from=${from}&to=${to}`} download><Download />Baixar planilha</a></Button></PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {RANGES.map(([label, days]) => { const on = from === spDay(days) && to === spDay(); return <button key={label} aria-pressed={on} onClick={() => setRange({ from: spDay(days), to: spDay() })} className={cn('h-10 rounded-xl px-4 text-sm font-medium text-muted transition hover:text-ink', on && 'bg-primary-soft text-primary hover:text-primary')}>{label}</button>; })}
        <label className="flex items-center gap-2 text-sm text-muted">De <input type="date" className={input} value={from} max={to} onChange={(e) => setRange({ from: e.target.value, to })} /></label>
        <label className="flex items-center gap-2 text-sm text-muted">até <input type="date" className={input} value={to} min={from} onChange={(e) => setRange({ from, to: e.target.value })} /></label>
      </div>
      <Loaded query={query}>
        {(d) => (d.rides === 0 && d.cancellationFeeCents === 0 ? <Card><EmptyState title="Nenhuma corrida neste período" /></Card> : (
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <Card className="grid gap-5 p-6">
              <div><p className="text-sm text-muted">Receita das corridas</p><p className="text-3xl font-bold tracking-tight">{formatMoney(d.grossCents)}</p></div>
              <BarChart label="Receita por dia" format={formatMoney} points={d.daily.map((p) => ({ date: p.date, value: p.grossCents, note: plural(p.rides, 'corrida', 'corridas') }))} />
            </Card>
            <Card className="p-6"><h2 className="mb-4 font-semibold">Resultado</h2><Facts items={[
              ['Corridas', d.rides.toLocaleString('pt-BR')], ['Receita', formatMoney(d.grossCents)], ['Repasse aos motoristas', `-${formatMoney(d.driverCents)}`], ['Comissão', formatMoney(d.commissionCents)], ['Cupons pagos pela plataforma', `-${formatMoney(d.discountCents)}`],
              ['Resultado da plataforma', <strong key="r">{formatMoney(d.netCents)}</strong>], ['Taxas de cancelamento', formatMoney(d.cancellationFeeCents)], ['Pagamentos recusados', d.failedPayments],
            ]} /></Card>
            <Card className="p-0"><h2 className="p-6 pb-2 font-semibold">Dia a dia</h2><div className="max-h-96 overflow-y-auto"><Table rows={d.daily.filter((p) => p.rides + p.cancelled > 0).reverse()} rowKey={(p) => p.date} columns={[
              { head: 'Data', cell: (p) => p.date.split('-').reverse().join('/') }, { head: 'Corridas', cell: (p) => p.rides }, { head: 'Canceladas', cell: (p) => p.cancelled }, { head: 'Receita', cell: (p) => formatMoney(p.grossCents), className: 'text-right' }, { head: 'Comissão', cell: (p) => formatMoney(p.commissionCents), className: 'text-right' },
            ]} /></div></Card>
            <div className="grid content-start gap-4">
              <Card className="p-6"><h2 className="mb-4 font-semibold">Por categoria</h2><ShareBars items={d.byCategory.map((c) => ({ name: c.name, value: c.grossCents, label: formatMoney(c.grossCents) }))} /></Card>
              <Card className="p-6"><h2 className="mb-4 font-semibold">Por forma de pagamento</h2><ShareBars items={d.byMethod.map((m) => ({ name: PAYMENT_TYPE_LABEL[m.type], value: m.amountCents, label: formatMoney(m.amountCents) }))} /></Card>
            </div>
          </div>
        ))}
      </Loaded>
    </>
  );
}
