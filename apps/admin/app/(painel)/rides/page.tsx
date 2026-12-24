'use client';
import { formatDateTime, formatMoney, RIDE_STATUS_LABEL, type RideView } from '@carona/shared';
import Link from 'next/link';
import { options, RideBadge } from '@/components/status';
import { PagedTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/display';

export default function Rides() {
  return (
    <>
      <PageHeader title="Corridas" />
      <PagedTable<RideView>
        path="rides" rowKey={(r) => r.id} href={(r) => `/rides/${r.id}`} filters={options(RIDE_STATUS_LABEL)} search="Código ou nome" empty="Nenhuma corrida ainda" noun={['corrida', 'corridas']}
        columns={[
          { head: 'Corrida', cell: (r) => <Link href={`/rides/${r.id}`} className="font-semibold text-primary">{r.code}</Link> },
          { head: 'Pedida em', cell: (r) => formatDateTime(r.requestedAt), className: 'whitespace-nowrap' },
          { head: 'Passageiro', cell: (r) => r.passenger.name }, { head: 'Motorista', cell: (r) => r.driver?.name ?? <span className="text-muted">Sem motorista</span> },
          { head: 'Destino', cell: (r) => <span className="line-clamp-1 max-w-52">{r.destination.label}</span> }, { head: 'Situação', cell: (r) => <RideBadge status={r.status} /> },
          { head: 'Valor', cell: (r) => formatMoney(r.totalCents), className: 'text-right whitespace-nowrap' },
        ]}
      />
    </>
  );
}
