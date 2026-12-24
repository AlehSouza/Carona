import { firstName, formatDateTime, formatDistance, formatDuration, formatMoney, PAYMENT_STATUS_LABEL, type PersonView, type PlaceView, RIDE_STATUS_LABEL, type RideView } from '@carona/shared';
import { type InfiniteData, useInfiniteQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ReceiptText } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import type { Page } from '@carona/shared';
import { api, ApiError } from '../api/client';
import { keys } from '../api/queries';
import { errorMessage } from '../lib/form';
import { radius, useTheme } from '../theme';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Avatar, Badge, EmptyState, ErrorState, SkeletonList, StarPicker } from '../ui/feedback';
import { Choice, Field } from '../ui/field';
import { Card, Screen } from '../ui/layout';
import { Text } from '../ui/text';
import { toast } from '../ui/toast';

/** Origem e destino ligados por uma linha, o motivo visual da marca. */
export function RoutePlaces({ origin, destination, compact }: { origin: PlaceView; destination: PlaceView; compact?: boolean }) {
  const t = useTheme();
  const dot = (color: string) => <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 4, borderColor: color, backgroundColor: t.surface, marginTop: 4 }} />;
  const place = (p: PlaceView) => (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text variant={compact ? 'smallStrong' : 'strong'} numberOfLines={1}>{p.label}</Text>
      {!compact && !!p.address && <Text variant="small" color="muted" numberOfLines={1}>{p.address}</Text>}
    </View>
  );
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ alignItems: 'center' }}>{dot(t.primary)}<View style={{ flex: 1, width: 2, minHeight: 10, backgroundColor: t.line, marginTop: 4 }} /></View>
        <View style={{ flex: 1, paddingBottom: compact ? 8 : 14 }}>{place(origin)}</View>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>{dot(t.route)}{place(destination)}</View>
    </View>
  );
}

export function AmountRow({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'success' }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
      <Text variant={strong ? 'strong' : 'body'} color={strong ? 'ink' : 'muted'} style={{ flexShrink: 1 }}>{label}</Text>
      <Text variant={strong ? 'strong' : 'body'} color={tone ?? 'ink'}>{value}</Text>
    </View>
  );
}

export const rideTone = (s: RideView['status']) => (s === 'COMPLETED' ? 'success' : s === 'CANCELLED' || s === 'NO_DRIVERS' ? 'danger' : 'primary');

export function RideHistoryScreen({ side }: { side: 'passenger' | 'driver' }) {
  const router = useRouter();
  const t = useTheme();
  const query = useInfiniteQuery<Page<RideView>, Error, InfiniteData<Page<RideView>, number>, readonly string[], number>({
    queryKey: keys.rides, initialPageParam: 1,
    queryFn: ({ pageParam }) => api('GET', `${side === 'driver' ? '/driver/rides' : '/rides'}?page=${pageParam}`), getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const rides = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Screen title={side === 'driver' ? 'Viagens realizadas' : 'Suas corridas'} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={t.primary} />}>
      {query.isPending ? <SkeletonList rows={5} /> : query.error ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        : rides.length === 0 ? <EmptyState icon={ReceiptText} title="Nada por aqui ainda" detail={side === 'driver' ? 'Fique disponível para receber sua primeira corrida.' : 'Suas corridas aparecem aqui depois da primeira viagem.'} /> : null}
      {rides.map((r) => (
        <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`Corrida para ${r.destination.label}, ${formatDateTime(r.requestedAt)}`} onPress={() => router.push(`/rides/${r.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <Text variant="small" color="muted" style={{ flex: 1 }}>{formatDateTime(r.requestedAt)}, {r.category.name}</Text>
              {r.status === 'CANCELLED' ? <Badge label="Cancelada" tone="danger" /> : r.payment?.status === 'FAILED' && side === 'passenger' ? <Badge label="Pagamento recusado" tone="danger" /> : null}
              <Text variant="strong">{formatMoney(side === 'driver' ? (r.driverEarningCents ?? 0) : r.totalCents)}</Text>
            </View>
            <RoutePlaces origin={r.origin} destination={r.destination} compact />
          </Card>
        </Pressable>
      ))}
      {query.hasNextPage && <Button label="Ver mais" kind="secondary" onPress={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} />}
    </Screen>
  );
}

/** Resumo de valores, com a visão de quem paga ou de quem recebe. */
export function RideReceipt({ ride, side }: { ride: RideView; side: 'passenger' | 'driver' }) {
  const cancelled = ride.status === 'CANCELLED';
  return (
    <Card>
      {cancelled ? <AmountRow label="Taxa de cancelamento" value={formatMoney(ride.cancellationFeeCents)} strong /> : side === 'driver' ? (
        <>
          <AmountRow label="Valor da corrida" value={formatMoney(ride.fareCents)} />
          <AmountRow label="Taxa da plataforma" value={`- ${formatMoney(ride.commissionCents ?? 0)}`} />
          <AmountRow label="Seu ganho" value={formatMoney(ride.driverEarningCents ?? 0)} strong />
        </>
      ) : (
        <>
          <AmountRow label={`${ride.category.name}, ${formatDistance(ride.distanceM)}, ${formatDuration(ride.durationS)}`} value={formatMoney(ride.fareCents)} />
          {ride.discountCents > 0 && <AmountRow label="Cupom" value={`- ${formatMoney(ride.discountCents)}`} tone="success" />}
          <AmountRow label="Total" value={formatMoney(ride.totalCents)} strong />
        </>
      )}
      {ride.payment && (
        <Text variant="small" color={ride.payment.status === 'FAILED' ? 'danger' : 'muted'}>
          {ride.payment.methodLabel}: {PAYMENT_STATUS_LABEL[ride.payment.status].toLowerCase()}{ride.payment.failureReason ? `. ${ride.payment.failureReason}` : ''}{ride.payment.simulated && ride.payment.methodType !== 'CASH' ? ' (pagamento simulado, nenhum valor real foi cobrado)' : ''}
        </Text>
      )}
    </Card>
  );
}

const TAGS = {
  passenger: { good: ['Direção segura', 'Carro limpo', 'Simpatia', 'Boa rota'], bad: ['Direção perigosa', 'Carro sujo', 'Falta de educação', 'Rota ruim'] },
  driver: { good: ['Educação', 'Pontualidade', 'Local de embarque claro'], bad: ['Demorou no embarque', 'Falta de educação', 'Sujou o carro'] },
};
export function RatingForm({ rideId, person, side, onDone, onSkip }: { rideId: string; person: PersonView; side: 'passenger' | 'driver'; onDone: () => void; onSkip?: () => void }) {
  const t = useTheme();
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const options = stars >= 4 ? TAGS[side].good : TAGS[side].bad;
  const send = () => {
    setLoading(true);
    api('POST', `/rides/${rideId}/rating`, { body: { stars, tags, ...(comment.trim() && { comment }) } })
      .then(() => { toast.success('Obrigado pela avaliação.'); onDone(); }, (e) => { if (e instanceof ApiError && e.code === 'ALREADY_RATED') onDone(); else toast.error(errorMessage(e)); })
      .finally(() => setLoading(false));
  };
  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Avatar name={person.name} size={64} photoUrl={person.photoUrl} />
        <Text variant="heading" style={{ textAlign: 'center' }}>Como foi a corrida com {firstName(person.name)}?</Text>
      </View>
      <StarPicker value={stars} onChange={(v) => { setStars(v); setTags([]); }} />
      {stars > 0 && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {options.map((o) => {
              const on = tags.includes(o);
              return <Pressable key={o} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setTags(on ? tags.filter((x) => x !== o) : [...tags, o])} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? t.primary : t.line, backgroundColor: on ? t.primarySoft : 'transparent' }}><Text variant="smallStrong" color={on ? 'primary' : 'ink'}>{o}</Text></Pressable>;
            })}
          </View>
          <Field label="Comentário (opcional)" value={comment} onChangeText={setComment} maxLength={400} />
        </>
      )}
      <Button label="Enviar avaliação" onPress={send} loading={loading} disabled={stars === 0} />
      {onSkip && <Button label="Agora não" kind="ghost" size="medium" onPress={onSkip} />}
    </View>
  );
}

export function ReasonDialog({ visible, onClose, title, detail, reasons, confirm, onConfirm }: { visible: boolean; onClose: () => void; title: string; detail: string; reasons: string[]; confirm: string; onConfirm: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <Dialog visible={visible} onClose={onClose} title={title}>
      <Text color="muted">{detail}</Text>
      <Choice options={reasons.map((r) => ({ value: r, label: r }))} value={reason} onChange={setReason} />
      <Button label={confirm} kind="danger" disabled={!reason} loading={loading} onPress={() => { setLoading(true); onConfirm(reason!).then(onClose, (e) => toast.error(errorMessage(e))).finally(() => setLoading(false)); }} />
      <Button label="Voltar" kind="ghost" onPress={onClose} />
    </Dialog>
  );
}
export const rideStatusText = (r: RideView) => RIDE_STATUS_LABEL[r.status];

export const RidePlacesCard = ({ ride }: { ride: RideView }) => <Card><RoutePlaces origin={ride.origin} destination={ride.destination} /></Card>;
