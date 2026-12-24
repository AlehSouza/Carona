'use client';
import { type AdminLiveView, formatDuration, formatMoney, formatTime, ROAD_ALERT_LABEL, ROAD_ALERT_TONE } from '@carona/shared';
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { LiveMap, type MapPoint } from '@/components/live-map';
import { RideBadge } from '@/components/status';
import { Badge, EmptyState, Loaded, PageHeader, Skeleton } from '@/components/ui/display';
import { ReasonDialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAction, useAdmin } from '@/lib/api';
import { useRealtime } from '@/lib/realtime';
import { cn, plural } from '@/lib/utils';

export default function Live() {
  const query = useAdmin<AdminLiveView>('live', { refetchInterval: 30_000 });
  return (
    <>
      <PageHeader title="Ao vivo" detail={query.data && `${plural(query.data.rides.length, 'corrida', 'corridas')} e ${plural(query.data.drivers.length, 'motorista', 'motoristas')} no mapa`} />
      <Loaded query={query} skeleton={<Skeleton className="h-[70dvh] rounded-card" />}>{(d) => <Board data={d} />}</Loaded>
    </>
  );
}

function Board({ data }: { data: AdminLiveView }) {
  const { config } = useRealtime();
  const [selected, setSelected] = useState<string | null>(null);
  const ride = data.rides.find((r) => r.id === selected);
  const [removing, setRemoving] = useState<string | null>(null);
  const remove = useAction<string>((reason) => ({ path: `road-alerts/${removing}/remove`, body: { reason } }), 'Alerta removido.', () => setRemoving(null));
  const points = useMemo<MapPoint[]>(() => [
    ...data.alerts.filter((a) => a.published).map((a): MapPoint => ({ id: a.id, kind: 'alert', alert: a.type, at: a, label: ROAD_ALERT_LABEL[a.type] })),
    ...data.drivers.map((d): MapPoint => ({ id: ride?.driver?.id === d.id ? `${ride.id}-car` : d.id, kind: d.busy ? 'busy' : 'free', at: d.position, heading: d.heading, label: `${d.name}, ${d.busy ? 'em corrida' : 'disponível'}` })),
    ...(ride ? [{ id: `${ride.id}-origin`, kind: 'origin' as const, at: ride.origin, label: `Embarque: ${ride.origin.label}` }, { id: `${ride.id}-destination`, kind: 'destination' as const, at: ride.destination, label: `Destino: ${ride.destination.label}` }] : []),
  ], [data.alerts, data.drivers, ride]);
  const onSelect = useCallback((id: string) => setSelected(data.rides.find((r) => r.driver?.id === id)?.id ?? null), [data.rides]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="relative h-[55dvh] overflow-hidden rounded-card bg-map lg:h-[calc(100dvh-9.5rem)]">
        {config && <LiveMap config={config} points={points} route={ride?.tracking?.polyline ?? ride?.polyline ?? null} selected={ride?.id ?? null} onSelect={onSelect} className="size-full" />}
        <div className="absolute top-4 left-4 flex gap-2"><Badge tone="primary">Em corrida</Badge><Badge>Disponível</Badge></div>
      </div>
      <div className="grid max-h-[calc(100dvh-9.5rem)] content-start gap-2 overflow-y-auto">
        {data.rides.length === 0 && <div className="rounded-card bg-surface"><EmptyState title="Nenhuma corrida agora" detail="As corridas aparecem aqui assim que um passageiro pede." /></div>}
        {data.rides.map((r) => (
          <article key={r.id} className={cn('rounded-card border-2 border-transparent bg-surface transition-colors', selected === r.id && 'border-primary')}>
            <button aria-pressed={selected === r.id} onClick={() => setSelected(selected === r.id ? null : r.id)} className="grid w-full gap-2 p-4 text-left text-sm">
              <span className="flex items-center justify-between gap-2"><strong>{r.code}</strong><RideBadge status={r.status} /></span>
              <span>{r.passenger.name}{r.driver && <span className="text-muted"> com {r.driver.name}</span>}</span>
              <span className="text-muted">{r.origin.label} até {r.destination.label}</span>
              <span className="flex justify-between"><span>{r.tracking?.etaS != null ? `Faltam ${formatDuration(r.tracking.etaS)}` : ''}</span><strong>{formatMoney(r.totalCents)}</strong></span>
            </button>
            {selected === r.id && <Link href={`/rides/${r.id}`} className="block border-t px-4 py-3 text-sm font-semibold text-primary">Abrir corrida</Link>}
          </article>
        ))}
        {data.alerts.length > 0 && <h2 className="mt-3 px-1 text-sm font-semibold text-muted">Alertas de trânsito</h2>}
        {data.alerts.map((a) => (
          <article key={a.id} className="flex items-center justify-between gap-3 rounded-card bg-surface p-4 text-sm">
            <div className="grid justify-items-start gap-1.5"><Badge tone={ROAD_ALERT_TONE[a.type]}>{ROAD_ALERT_LABEL[a.type]}</Badge><span className="text-muted">{a.reporter}, {formatTime(a.createdAt)}. {a.published ? `No mapa, ${plural(a.reports, 'motorista', 'motoristas')}` : `Fora do mapa: ${a.reports} de ${data.alertReportsNeeded} motoristas`}</span></div>
            <Button size="sm" variant="danger" onClick={() => setRemoving(a.id)}>Remover</Button>
          </article>
        ))}
        {removing && <ReasonDialog open onClose={() => setRemoving(null)} title="Remover este alerta?" description="Ele deixa de valer para todos na hora. O motivo fica no histórico." confirm="Remover" pending={remove.isPending} onConfirm={(reason) => remove.mutate(reason)} />}
      </div>
    </div>
  );
}
