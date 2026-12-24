'use client';
import { type AdminOverviewView, formatMoney } from '@carona/shared';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { BarChart, ShareBars } from '@/components/bar-chart';
import { Card, Loaded, PageHeader } from '@/components/ui/display';
import { useAdmin } from '@/lib/api';
import { plural } from '@/lib/utils';

const n = (v: number) => v.toLocaleString('pt-BR');

export default function Overview() {
  const query = useAdmin<AdminOverviewView>('overview', { refetchInterval: 30_000 });
  return (
    <>
      <PageHeader title="Visão geral" />
      <Loaded query={query}>
        {(d) => (
          <div className="grid gap-4">
            {(d.driversPending > 0 || d.openTickets > 0) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {d.driversPending > 0 && <Todo href="/drivers">{plural(d.driversPending, 'motorista espera análise', 'motoristas esperam análise')}</Todo>}
                {d.openTickets > 0 && <Todo href="/tickets">{plural(d.openTickets, 'atendimento em aberto', 'atendimentos em aberto')}</Todo>}
              </div>
            )}
            <div className="grid gap-4 lg:grid-cols-[1.1fr_2fr]">
              <section className="grid content-between gap-8 rounded-card bg-surface p-6">
                <div><p className="text-muted">Receita das corridas</p><p className="text-4xl font-bold text-primary tracking-tight">{formatMoney(d.grossCents)}</p><p className="mt-1 text-sm text-muted">Pagamentos simulados</p></div>
                <div><p className="text-muted">Comissão da plataforma</p><p className="text-2xl font-bold tracking-tight">{formatMoney(d.commissionCents)}</p></div>
              </section>
              <Card className="grid grid-cols-2 gap-x-6 gap-y-7 p-6 sm:grid-cols-3">
                <Stat label="Corridas em andamento" value={n(d.ridesActive)} href="/live" />
                <Stat label="Finalizadas hoje" value={n(d.ridesCompletedToday)} />
                <Stat label="Finalizadas no total" value={n(d.ridesCompleted)} href="/rides" />
                <Stat label="Motoristas disponíveis" value={`${n(d.driversOnline)} de ${n(d.drivers)}`} href="/drivers" />
                <Stat label="Passageiros" value={n(d.passengers)} href="/passengers" />
                <Stat label="Canceladas" value={n(d.ridesCancelled)} />
              </Card>
            </div>
            <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
              <Card className="grid gap-5 p-6"><h2 className="font-semibold">Receita por dia, últimos 14 dias</h2><BarChart label="Receita por dia" format={formatMoney} points={d.daily.map((p) => ({ date: p.date, value: p.grossCents, note: plural(p.rides, 'corrida', 'corridas') }))} /></Card>
              <Card className="grid content-start gap-5 p-6"><h2 className="font-semibold">Corridas por categoria</h2><ShareBars items={d.byCategory.map((c) => ({ name: c.name, value: c.rides, label: `${n(c.rides)}, ${formatMoney(c.grossCents)}` }))} /></Card>
            </div>
          </div>
        )}
      </Loaded>
    </>
  );
}
function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const body = <><span className="block text-sm text-muted">{label}</span><span className="block text-2xl font-bold tracking-tight">{value}</span></>;
  return href ? <Link href={href} className="rounded-lg hover:text-primary">{body}</Link> : <div>{body}</div>;
}
const Todo = ({ href, children }: { href: string; children: string }) => <Link href={href} className="flex items-center justify-between gap-3 rounded-card bg-warning-soft px-5 py-4 font-semibold text-warning transition hover:opacity-85">{children}<ArrowRight className="size-5" /></Link>;
