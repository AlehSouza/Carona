import { api, Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorState, errorMessage, keys, radius, RatingForm, RoutePlaces, Screen, SkeletonList, Text, toast, useTheme, VehicleArt } from '@carona/mobile';
import { formatDay, formatDayName, formatMoney, formatSchedule, formatTime, type Page, type ReservationView, type RideView } from '@carona/shared';
import { type InfiniteData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CalendarClock, CreditCard, type LucideIcon, ReceiptText, RotateCcw, Star, X } from 'lucide-react-native';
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
  const [now] = useState(Date.now);
  const days: { name: string; items: RideView[] }[] = [];
  for (const ride of rides) {
    const name = formatDayName(Date.parse(ride.requestedAt), now);
    const last = days.at(-1);
    if (last?.name === name) last.items.push(ride); else days.push({ name, items: [ride] });
  }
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
      {days.map(({ name, items }) => (
        <View key={name} style={{ gap: 10 }}>
          <Text variant="smallStrong" color="muted">{name}</Text>
          {items.map((r) => <RideCard key={r.id} ride={r} onOpen={() => router.push(`/rides/${r.id}`)} onRate={() => setRating(r)} onAgain={() => again(r)} />)}
        </View>
      ))}
      {query.hasNextPage && <Button label="Ver mais" kind="secondary" onPress={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} />}
      <Dialog visible={rating !== null} onClose={() => setRating(null)} title="Avaliar corrida">{rating?.driver && <RatingForm rideId={rating.id} person={rating.driver} side="passenger" onDone={() => { setRating(null); void query.refetch(); }} />}</Dialog>
    </Screen>
  );
}

interface RideCardProps { ride: RideView; onOpen: () => void; onRate: () => void; onAgain: () => void }
function RideCard({ ride: r, onOpen, onRate, onAgain }: RideCardProps) {
  const t = useTheme();
  const unpaid = r.payment?.status === 'FAILED';
  const cancelled = r.status === 'CANCELLED';
  const actions: CardAction[] = [
    ...(unpaid ? [{ label: 'Pagar', icon: CreditCard, onPress: onOpen }] : []),
    { label: 'Pedir de novo', icon: RotateCcw, onPress: onAgain },
    ...(r.status === 'COMPLETED' && r.myRating === null && r.driver ? [{ label: 'Avaliar', icon: Star, onPress: onRate }] : []),
  ];
  return (
    <View style={{ borderRadius: radius.large, backgroundColor: t.surface, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Corrida para ${r.destination.label}, ${formatDay(r.requestedAt)} às ${formatTime(r.requestedAt)}, ${formatMoney(r.totalCents)}`} onPress={onOpen} style={({ pressed }) => ({ padding: 16, gap: 14, backgroundColor: pressed ? t.sunken : 'transparent' })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text variant="title" color={cancelled ? 'muted' : 'ink'}>{cancelled ? 'Cancelada' : formatMoney(r.totalCents)}</Text>
            <Text variant="small" color="muted">{r.category.name}, {formatTime(r.requestedAt)}{cancelled ? (r.totalCents ? `, taxa de ${formatMoney(r.totalCents)}` : ', sem custo') : ''}</Text>
          </View>
          <View style={{ opacity: cancelled ? 0.45 : 1 }}><VehicleArt type={r.vehicle?.type ?? (r.category.code === 'MOTO' ? 'MOTO' : 'CAR')} color={r.vehicle?.color ?? CATEGORY_PAINT[r.category.code]} width={r.category.code === 'MOTO' ? 84 : 108} /></View>
        </View>
        <RoutePlaces origin={r.origin} destination={r.destination} compact />
        {unpaid && <Badge label="Pagamento recusado" tone="danger" />}
      </Pressable>
      <CardActions actions={actions} />
    </View>
  );
}
interface CardAction { label: string; icon: LucideIcon; onPress: () => void }
function CardActions({ actions }: { actions: CardAction[] }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: t.line }}>
      {actions.map(({ label, icon: Icon, onPress }, i) => (
        <Pressable key={label} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6, borderLeftWidth: i ? 1 : 0, borderLeftColor: t.line, backgroundColor: pressed ? t.sunken : 'transparent' })}>
          <Icon size={17} color={t.primary} /><Text variant="smallStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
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
    <View style={{ borderRadius: radius.large, backgroundColor: t.surface, overflow: 'hidden' }}>
      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text variant="title" color={failed ? 'ink' : 'primary'}>{formatSchedule(r.scheduledFor, now)}</Text>
            <Text variant="small" color="muted">{r.category.name}, {formatMoney(r.fareCents)}, {r.paymentMethod.label}</Text>
          </View>
          <CategoryArt category={{ code: r.category.code, vehicleType: r.category.code === 'MOTO' ? 'MOTO' : 'CAR' }} width={108} />
        </View>
        <RoutePlaces origin={r.origin} destination={r.destination} compact />
        {failed && <Text variant="small" color="danger">Não aconteceu. {r.failureReason}</Text>}
      </View>
      {!failed && <CardActions actions={[{ label: 'Cancelar reserva', icon: X, onPress: () => setAsking(true) }]} />}
      <ConfirmDialog visible={asking} onClose={() => setAsking(false)} title="Cancelar a reserva?" detail={`${formatSchedule(r.scheduledFor, now)}, para ${r.destination.label}. Não há custo.`} confirm="Cancelar reserva" danger loading={busy} onConfirm={cancel} />
    </View>
  );
}
