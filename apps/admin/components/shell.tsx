'use client';
import { useQueryClient } from '@tanstack/react-query';
import { Car, ChartNoAxesColumn, CircleDollarSign, ClipboardList, Headset, IdCard, LayoutDashboard, LogOut, type LucideIcon, Map, Menu, Receipt, Palette, ScrollText, Siren, TicketPercent, Users, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useState } from 'react';
import { type AdminEmergencyView, firstName, formatTime, type Page } from '@carona/shared';
import { request, useAdmin } from '@/lib/api';
import { RealtimeProvider, useRealtime } from '@/lib/realtime';
import { cn } from '@/lib/utils';
import { Logo } from './logo';
import { Badge } from './ui/display';

const NAV: [string, [string, string, LucideIcon][]][] = [
  ['Operação', [['/', 'Visão geral', LayoutDashboard], ['/live', 'Ao vivo', Map], ['/rides', 'Corridas', ClipboardList], ['/emergencies', 'Emergências', Siren], ['/tickets', 'Suporte', Headset]]],
  ['Cadastros', [['/passengers', 'Passageiros', Users], ['/drivers', 'Motoristas', IdCard], ['/vehicles', 'Veículos', Car]]],
  ['Dinheiro', [['/finance', 'Relatórios', ChartNoAxesColumn], ['/transactions', 'Transações', Receipt], ['/categories', 'Tarifas', CircleDollarSign], ['/coupons', 'Cupons', TicketPercent]]],
  ['Sistema', [['/audit', 'Histórico', ScrollText], ['/settings', 'Aparência', Palette]]],
];

function Navigation() {
  const path = usePathname();
  const router = useRouter();
  const client = useQueryClient();
  const { user, connected } = useRealtime();
  const logout = async () => { await request('/api/session', { method: 'DELETE' }).catch(() => undefined); client.clear(); router.replace('/login'); };
  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-5">
      <Logo />
      <nav className="grid gap-5">
        {NAV.map(([group, items]) => (
          <div key={group} className="grid gap-0.5">
            <p className="px-3 pb-1 text-sm text-muted">{group}</p>
            {items.map(([href, label, Icon]) => {
              const active = href === '/' ? path === '/' : path.startsWith(href);
              return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn('flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors hover:bg-surface', active && 'bg-primary-soft text-primary hover:bg-primary-soft')}><Icon className="size-4.5" />{label}</Link>;
            })}
          </div>
        ))}
      </nav>
      <div className="mt-auto grid gap-3">
        <div className="px-3"><Badge tone={connected ? 'success' : 'warning'}>{connected ? 'Tempo real ligado' : 'Reconectando'}</Badge></div>
        <div className="flex items-center justify-between gap-2 px-3 text-sm"><span className="truncate font-medium">{user?.name ?? ' '}</span><button onClick={() => void logout()} aria-label="Sair" title="Sair" className="rounded-lg p-2 text-muted hover:bg-surface hover:text-ink"><LogOut className="size-4.5" /></button></div>
      </div>
    </div>
  );
}

/** Fica no topo de qualquer tela até alguém encerrar. */
function OpenEmergencies() {
  const { data } = useAdmin<Page<AdminEmergencyView>>('emergencies?status=OPEN&pageSize=5', { refetchInterval: 20_000 });
  const path = usePathname();
  const last = data?.items[0];
  if (!last || path === '/emergencies') return null;
  return (
    <Link href="/emergencies" role="alert" className="mx-auto mb-6 flex max-w-7xl items-center gap-3 rounded-card bg-danger-fill px-5 py-4 text-on-danger">
      <Siren className="size-6 shrink-0" />
      <span className="flex-1"><strong>{data.total === 1 ? 'Emergência aberta' : `${data.total} emergências abertas`}</strong><span className="block text-sm">{firstName(last.person.name)}, às {formatTime(last.createdAt)}{last.ride && `, corrida ${last.ride.code}`}</span></span>
      <span className="font-semibold">Ver</span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <RealtimeProvider>
      <aside className="fixed inset-y-0 left-0 hidden w-60 lg:block"><Navigation /></aside>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-background/95 px-4 py-3 lg:hidden">
        <Logo />
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger aria-label="Abrir menu" className="rounded-xl bg-surface p-2.5"><Menu className="size-5" /></Dialog.Trigger>
          <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" /><Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-72 bg-background shadow-2xl"><Dialog.Title className="sr-only">Menu</Dialog.Title><Dialog.Close aria-label="Fechar menu" className="absolute top-4 right-4 z-10 rounded-lg p-2"><X className="size-5" /></Dialog.Close><Navigation /></Dialog.Content></Dialog.Portal>
        </Dialog.Root>
      </header>
      <main className="px-4 pt-3 pb-12 lg:ml-60 lg:px-8 lg:pt-8"><OpenEmergencies /><div className="mx-auto max-w-7xl animate-enter" key={path}>{children}</div></main>
    </RealtimeProvider>
  );
}
