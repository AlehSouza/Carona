'use client';
import { ACTIVE_RIDE_STATUSES, formatDateTime, formatDistance, formatDuration, formatMoney, formatPlate, formatRating, formatTime, RIDE_STATUS_LABEL } from '@carona/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { LiveMap, type MapPoint } from '@/components/live-map';
import { PaymentBadge, RideBadge } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, ReasonDialog } from '@/components/ui/dialog';
import { Card, Facts, Loaded, PageHeader } from '@/components/ui/display';
import { type RideDetail, useAction, useAdmin } from '@/lib/api';
import { useRealtime } from '@/lib/realtime';

const ACTOR: Record<string, string> = { PASSENGER: 'Passageiro', DRIVER: 'Motorista', ADMIN: 'Administração', SYSTEM: 'Sistema' };
const OFFER: Record<string, string> = { SENT: 'Aguardando resposta', ACCEPTED: 'Aceitou', DECLINED: 'Recusou', EXPIRED: 'Não respondeu', CANCELLED: 'Cancelada' };

export default function Ride() {
  const { id } = useParams<{ id: string }>();
  return <Loaded query={useAdmin<RideDetail>(`rides/${id}`)}>{(d) => <Detail data={d} />}</Loaded>;
}

function Detail({ data: { ride, events, offers } }: { data: RideDetail }) {
  const { config } = useRealtime();
  const [dialog, setDialog] = useState<'cancel' | 'complete' | null>(null);
  const close = () => setDialog(null);
  const cancel = useAction((reason: string) => ({ path: `rides/${ride.id}/cancel`, body: { reason } }), 'Corrida cancelada.', close);
  const complete = useAction(() => ({ path: `rides/${ride.id}/complete` }), 'Corrida finalizada.', close);
  const active = (ACTIVE_RIDE_STATUSES as readonly string[]).includes(ride.status);
  const points = useMemo<MapPoint[]>(() => [
    { id: 'origin', kind: 'origin', at: ride.origin, label: 'Embarque' }, { id: 'destination', kind: 'destination', at: ride.destination, label: 'Destino' },
    ...(ride.tracking ? [{ id: 'car', kind: 'busy' as const, at: ride.tracking.position, heading: ride.tracking.heading, label: ride.driver?.name ?? 'Motorista' }] : []),
  ], [ride]);
  return (
    <>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">Corrida {ride.code} <RideBadge status={ride.status} /></span>} detail={formatDateTime(ride.requestedAt)}>
        {ride.status === 'IN_PROGRESS' && <Button variant="secondary" onClick={() => setDialog('complete')}>Finalizar corrida</Button>}
        {active && ride.status !== 'IN_PROGRESS' && <Button variant="danger" onClick={() => setDialog('cancel')}>Cancelar corrida</Button>}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid content-start gap-4">
          <div className="relative h-80 overflow-hidden rounded-card bg-map">{config && <LiveMap config={config} points={points} route={ride.polyline} className="size-full" />}</div>
          <Card><Facts items={[['Embarque', `${ride.origin.label}, ${ride.origin.address}`], ['Destino', `${ride.destination.label}, ${ride.destination.address}`], ['Percurso', `${formatDistance(ride.distanceM)}, ${formatDuration(ride.durationS)}`], ...(ride.cancelReason ? [['Motivo do cancelamento', ride.cancelReason] as [string, string]] : [])]} /></Card>
          <Card>
            <h2 className="mb-4 font-semibold">Histórico da corrida</h2>
            <ol className="grid gap-3 text-sm">{events.map((e) => <li key={e.id} className="grid grid-cols-[4rem_1fr] gap-3"><time className="text-muted" dateTime={e.createdAt}>{formatTime(e.createdAt)}</time><div><span className="font-medium">{RIDE_STATUS_LABEL[e.to]}</span> <span className="text-muted">por {ACTOR[e.actor] ?? e.actor}</span>{e.note && <p className="text-muted">{e.note}</p>}</div></li>)}</ol>
          </Card>
        </div>
        <div className="grid content-start gap-4">
          <Card><h2 className="mb-4 font-semibold">Pessoas</h2><Facts items={[
            ['Passageiro', `${ride.passenger.name}, ${formatRating(ride.passenger.ratingAvg)}`],
            ['Motorista', ride.driver ? <Link key="d" className="text-primary" href={`/drivers/${ride.driver.id}`}>{ride.driver.name}, {formatRating(ride.driver.ratingAvg)}</Link> : 'Sem motorista'],
            ...(ride.vehicle ? [['Veículo', `${ride.vehicle.make} ${ride.vehicle.model}, ${formatPlate(ride.vehicle.plate)}`] as [string, string]] : []),
          ]} /></Card>
          <Card><h2 className="mb-4 font-semibold">Valores</h2><Facts items={[
            [ride.category.name, formatMoney(ride.fareCents)], ...(ride.discountCents ? [['Desconto do cupom', `-${formatMoney(ride.discountCents)}`] as [string, string]] : []), ['Total do passageiro', formatMoney(ride.totalCents)],
            ['Comissão', formatMoney(ride.commissionCents ?? 0)], ['Repasse ao motorista', formatMoney(ride.driverEarningCents ?? 0)], ['Pagamento', ride.payment ? <span key="p" className="inline-flex flex-wrap items-center justify-end gap-2">{ride.payment.methodLabel}<PaymentBadge status={ride.payment.status} />{ride.payment.simulated && <span className="text-muted">simulado</span>}</span> : ride.paymentMethod.label],
          ]} /></Card>
          <Card><h2 className="mb-4 font-semibold">Motoristas chamados</h2>{offers.length === 0 ? <p className="text-sm text-muted">Nenhum motorista foi chamado.</p> : <Facts items={offers.map((o) => [`${o.driver}, a ${formatDistance(o.pickupDistanceM)}`, OFFER[o.status] ?? o.status])} />}</Card>
        </div>
      </div>
      {dialog === 'cancel' && <ReasonDialog open onClose={close} title="Cancelar esta corrida?" description="Passageiro e motorista são avisados na hora, com o motivo." confirm="Cancelar corrida" pending={cancel.isPending} onConfirm={(r) => cancel.mutate(r)} />}
      <Dialog open={dialog === 'complete'} onClose={close} title="Finalizar esta corrida?" description="Use quando o motorista não conseguir finalizar. O pagamento é cobrado."><div className="flex justify-end gap-2"><Button variant="secondary" onClick={close}>Voltar</Button><Button loading={complete.isPending} onClick={() => complete.mutate()}>Finalizar corrida</Button></div></Dialog>
    </>
  );
}
