import { api, Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorState, errorMessage, keys, radius, RatingForm, Screen, SkeletonList, Text, toast, useTheme, VehicleArt } from '@carona/mobile';
import { formatDay, formatMoney, formatSchedule, formatTime, type Page, type ReservationView, type RideView } from '@carona/shared';
import { type InfiniteData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CalendarClock, ReceiptText, RotateCcw, Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { useBooking } from '@/booking';
import { CATEGORY_PAINT, CategoryArt, useStartRide } from '@/category-tile';
import { useReservations } from '@/queries';

export default function Activity() {
  const t = useTheme();
  const router = useRouter();
  const start = useStartRide();
  const reservations = useReservations();
  const [rating, setRating] = useState<RideView | null>(null);
  const query = useInfiniteQuery<Page<RideView>, Error, InfiniteData<Page<RideView>, number>, readonly string[], number>({
    queryKey: [...keys.rides, 'all'], initialPageParam: 1, queryFn: ({ pageParam }) => api('GET', `/rides?page=${pageParam}`), getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const rides = query.data?.pages.flatMap((p) => p.items) ?? [];
  const refresh = () => { void query.refetch(); void reservations.refetch(); };
  const again = (ride: RideView) => { useBooking.getState().set({ origin: ride.origin, destination: ride.destination, category: ride.category.code, scheduledFor: null }); router.navigate('/'); };
  return (
    <Screen tab title="Atividade" refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={refresh} tintColor={t.primary} />}>
      <Text variant="heading" accessibilityRole="header">Próximas</Text>
      {reservations.isPending ? <SkeletonList rows={1} /> : reservations.error ? <ErrorState message={errorMessage(reservations.error)} onRetry={() => void reservations.refetch()} /> : reservations.data.length > 0 ? reservations.data.map((r) => <Reservation key={r.id} reservation={r} />) : (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <CalendarClock size={28} color={t.primary} strokeWidth={1.7} />
          <Text variant="small" color="muted" style={{ flex: 1 }}>Nenhuma viagem marcada.</Text>
          <Button label="Reservar" kind="secondary" size="medium" onPress={() => start(undefined, true)} />
        </Card>
      )}
      <Text variant="heading" accessibilityRole="header" style={{ marginTop: 8 }}>Anteriores</Text>
      {query.isPending ? <SkeletonList rows={4} /> : query.error ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        : rides.length === 0 ? <EmptyState icon={ReceiptText} title="Nada por aqui ainda" detail="Suas corridas aparecem aqui depois da primeira viagem." /> : null}
      {rides.map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', gap: 10 }}>
          <DayChip iso={r.requestedAt} />
          <View style={{ flex: 1, minWidth: 0, borderRadius: radius.large, borderWidth: 1, borderColor: t.line, padding: 14, gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Corrida para ${r.destination.label}, ${formatDay(r.requestedAt)} às ${formatTime(r.requestedAt)}`} onPress={() => router.push(`/rides/${r.id}`)} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 60, height: 60, borderRadius: radius.small, backgroundColor: t.sunken, alignItems: 'center', justifyContent: 'center' }}><VehicleArt type={r.vehicle?.type ?? (r.category.code === 'MOTO' ? 'MOTO' : 'CAR')} color={r.vehicle?.color ?? CATEGORY_PAINT[r.category.code]} width={48} /></View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text variant="small" color="muted">{r.category.name}, {formatTime(r.requestedAt)}</Text>
                <Text variant="strong" numberOfLines={2}>{r.destination.label}</Text>
                <Text variant="small">{formatMoney(r.totalCents)}{r.status === 'CANCELLED' ? ', cancelada' : ''}</Text>
              </View>
            </Pressable>
            {r.payment?.status === 'FAILED' && <Badge label="Pagamento recusado" tone="danger" />}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {r.payment?.status === 'FAILED' && <Button label="Pagar" size="medium" onPress={() => router.push(`/rides/${r.id}`)} />}
              {r.status === 'COMPLETED' && r.myRating === null && r.driver && <Button label="Avaliar" icon={Star} kind="secondary" size="medium" onPress={() => setRating(r)} />}
              <Button label="Pedir de novo" icon={RotateCcw} kind="secondary" size="medium" onPress={() => again(r)} />
            </View>
          </View>
        </View>
      ))}
      {query.hasNextPage && <Button label="Ver mais" kind="secondary" onPress={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} />}
      <Dialog visible={rating !== null} onClose={() => setRating(null)} title="Avaliar corrida">{rating?.driver && <RatingForm rideId={rating.id} person={rating.driver} side="passenger" onDone={() => { setRating(null); void query.refetch(); }} />}</Dialog>
    </Screen>
  );
}

function DayChip({ iso }: { iso: string }) {
  const t = useTheme();
  const [day, , month] = formatDay(iso).split(' ');
  return <View style={{ alignSelf: 'flex-start', width: 48, paddingVertical: 8, borderRadius: radius.small, backgroundColor: t.sunken, alignItems: 'center' }}><Text variant="small" color="muted">{month}</Text><Text variant="smallStrong">{day}</Text></View>;
}

function Reservation({ reservation: r }: { reservation: ReservationView }) {
  const t = useTheme();
  const client = useQueryClient();
  const [now] = useState(Date.now);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const failed = r.status === 'FAILED';
  const cancel = () => {
    setBusy(true);
    api('POST', `/reservations/${r.id}/cancel`).then(() => toast.success('Reserva cancelada sem custo.'), (e) => toast.error(errorMessage(e)))
      .finally(() => { setBusy(false); setAsking(false); void client.invalidateQueries({ queryKey: keys.reservations }); });
  };
  return (
    <View style={{ borderRadius: radius.large, borderWidth: 1, borderColor: failed ? t.danger : t.primary, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{formatSchedule(r.scheduledFor, now)}</Text>
          <Text numberOfLines={1}>{r.destination.label}</Text>
          <Text variant="small" color="muted" numberOfLines={1}>Embarque em {r.origin.label}</Text>
        </View>
        <CategoryArt category={{ code: r.category.code, vehicleType: r.category.code === 'MOTO' ? 'MOTO' : 'CAR' }} width={72} />
      </View>
      {failed ? <Text variant="small" color="danger">Não aconteceu. {r.failureReason}</Text> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text variant="small" color="muted" style={{ flex: 1 }}>{r.category.name}, {formatMoney(r.fareCents)}, {r.paymentMethod.label}</Text>
          <Button label="Cancelar" kind="secondary" size="medium" onPress={() => setAsking(true)} />
        </View>
      )}
      <ConfirmDialog visible={asking} onClose={() => setAsking(false)} title="Cancelar a reserva?" detail={`${formatSchedule(r.scheduledFor, now)}, para ${r.destination.label}. Não há custo.`} confirm="Cancelar reserva" danger loading={busy} onConfirm={cancel} />
    </View>
  );
}
