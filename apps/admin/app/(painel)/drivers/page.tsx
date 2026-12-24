'use client';
import { DRIVER_STATUS_LABEL, formatPlate, formatRating } from '@carona/shared';
import Link from 'next/link';
import { DriverBadge, options, Person } from '@/components/status';
import { PagedTable } from '@/components/ui/data-table';
import { Badge, PageHeader } from '@/components/ui/display';
import type { DriverRow } from '@/lib/api';

export default function Drivers() {
  return (
    <>
      <PageHeader title="Motoristas" />
      <PagedTable<DriverRow>
        path="drivers" rowKey={(d) => d.user.id} href={(d) => `/drivers/${d.user.id}`} search="Nome, e-mail ou telefone" filters={[{ value: 'ONLINE', label: 'Disponíveis' }, ...options(DRIVER_STATUS_LABEL)]} empty="Nenhum motorista ainda" noun={['motorista', 'motoristas']}
        columns={[
          { head: 'Nome', cell: (d) => <Link href={`/drivers/${d.user.id}`}><Person name={d.user.name} detail={d.user.email} demo={d.user.isDemo} /></Link> },
          { head: 'Veículo', cell: (d) => (d.vehicle ? <div className="whitespace-nowrap">{d.vehicle.make} {d.vehicle.model}<div className="text-muted">{formatPlate(d.vehicle.plate)}</div></div> : <span className="text-muted">Sem veículo</span>) },
          { head: 'Corridas', cell: (d) => d.rides }, { head: 'Nota', cell: (d) => formatRating(d.user.ratingAvg) }, { head: 'Cadastro', cell: (d) => <DriverBadge status={d.status} /> },
          { head: 'Agora', cell: (d) => (d.online ? <Badge tone="primary">Disponível</Badge> : <span className="text-muted">Indisponível</span>) },
        ]}
      />
    </>
  );
}
