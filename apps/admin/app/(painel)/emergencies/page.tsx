'use client';
import { type AdminEmergencyView, EMERGENCY_STATUS_LABEL, formatDateTime, formatPhone } from '@carona/shared';
import Link from 'next/link';
import { useState } from 'react';
import { EmergencyBadge, options } from '@/components/status';
import { Button } from '@/components/ui/button';
import { PagedTable } from '@/components/ui/data-table';
import { ReasonDialog } from '@/components/ui/dialog';
import { PageHeader } from '@/components/ui/display';
import { useAction } from '@/lib/api';

export default function Emergencies() {
  const [closing, setClosing] = useState<string | null>(null);
  const resolve = useAction<string>((reason) => ({ path: `emergencies/${closing}/resolve`, body: { reason } }), 'Emergência encerrada.', () => setClosing(null));
  return (
    <>
      <PageHeader title="Emergências" detail="Quem tocou no botão de emergência. A polícia só é avisada pela ligação da própria pessoa." />
      <PagedTable<AdminEmergencyView>
        path="emergencies" rowKey={(e) => e.id} filters={options(EMERGENCY_STATUS_LABEL)} empty="Nenhuma emergência" noun={['emergência', 'emergências']}
        columns={[
          { head: 'Quando', cell: (e) => formatDateTime(e.createdAt), className: 'whitespace-nowrap' },
          { head: 'Pessoa', cell: (e) => <div className="grid"><span className="font-semibold">{e.person.name}</span><span className="text-muted">{e.side === 'DRIVER' ? 'Motorista' : 'Passageiro(a)'}{e.person.phone && <>, <a href={`tel:${e.person.phone}`} className="underline">{formatPhone(e.person.phone)}</a></>}</span></div> },
          { head: 'Corrida', cell: (e) => e.ride && <Link href={`/rides/${e.ride.id}`} className="font-semibold text-primary">{e.ride.code}</Link> },
          { head: 'Lugar', cell: (e) => e.location && <a href={`https://www.google.com/maps/search/?api=1&query=${e.location.lat},${e.location.lng}`} target="_blank" rel="noreferrer" className="font-semibold text-primary">Abrir no mapa</a> },
          { head: 'Situação', cell: (e) => <div className="grid justify-items-start gap-1"><EmergencyBadge status={e.status} />{e.note && <span className="text-muted">{e.note}</span>}</div> },
          { head: '', cell: (e) => e.status === 'OPEN' && <Button size="sm" onClick={() => setClosing(e.id)}>Encerrar</Button> },
        ]}
      />
      {closing && <ReasonDialog open onClose={() => setClosing(null)} title="Encerrar esta emergência?" description="Conte como foi resolvida. O texto fica no histórico." confirm="Encerrar" pending={resolve.isPending} onConfirm={(reason) => resolve.mutate(reason)} />}
    </>
  );
}
