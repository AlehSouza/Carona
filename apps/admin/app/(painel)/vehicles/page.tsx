'use client';
import { formatPlate, REVIEW_STATUS_LABEL } from '@carona/shared';
import Link from 'next/link';
import { options, ReviewBadge } from '@/components/status';
import { PagedTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/display';
import type { VehicleRow } from '@/lib/api';

export default function Vehicles() {
  return (
    <>
      <PageHeader title="Veículos" detail="A análise é feita na página do motorista." />
      <PagedTable<VehicleRow>
        path="vehicles" rowKey={(v) => v.id} href={(v) => `/drivers/${v.driver.id}`} search="Placa, modelo ou motorista" filters={options(REVIEW_STATUS_LABEL)} empty="Nenhum veículo ainda" noun={['veículo', 'veículos']}
        columns={[
          { head: 'Placa', cell: (v) => <span className="rounded-md border border-ink/60 px-2 py-0.5 font-semibold tracking-wide whitespace-nowrap">{formatPlate(v.plate)}</span> },
          { head: 'Modelo', cell: (v) => `${v.make} ${v.model}`, className: 'whitespace-nowrap' }, { head: 'Ano', cell: (v) => v.year }, { head: 'Cor', cell: (v) => v.color }, { head: 'Tipo', cell: (v) => (v.type === 'CAR' ? 'Carro' : 'Moto') },
          { head: 'Motorista', cell: (v) => <Link className="font-semibold text-primary" href={`/drivers/${v.driver.id}`}>{v.driver.name}</Link> }, { head: 'Situação', cell: (v) => <ReviewBadge status={v.status} /> },
        ]}
      />
    </>
  );
}
