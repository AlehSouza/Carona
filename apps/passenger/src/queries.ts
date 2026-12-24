import type { CategoryView, CouponView, Page, PaymentMethodView, PlaceView, QuoteView, ReservationView, RideView } from '@carona/shared';
import { api, keepNewestTracking, keys, toast, useSocketEvent, withTracking } from '@carona/mobile';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useBooking } from './booking';

const isOver = (r: RideView) => r.status === 'COMPLETED' || r.status === 'CANCELLED' || r.status === 'NO_DRIVERS';

/** Corrida em andamento: o socket atualiza na hora e a consulta periódica cobre eventos perdidos. */
export function useActiveRide() {
  const client = useQueryClient();
  const setBooking = useBooking((s) => s.set);
  const query = useQuery({
    queryKey: keys.activeRide, queryFn: () => api<{ ride: RideView | null }>('GET', '/rides/active').then(({ ride: r }) => r && keepNewestTracking(r, client.getQueryData<RideView | null>(keys.activeRide))), refetchInterval: (q) => (q.state.data ? 12_000 : 45_000),
  });
  const ride = query.data ?? null;
  const last = useRef<string | null>(null);

  useSocketEvent('ride:updated', (r) => {
    client.setQueryData(keys.ride(r.id), r);
    if (isOver(r)) {
      // Atualizações tardias de uma corrida antiga (como nova tentativa de pagamento) não abrem o recibo.
      if (last.current !== r.id) return;
      last.current = null;
      client.setQueryData(keys.activeRide, null);
      setBooking({ finished: r });
      void client.invalidateQueries({ queryKey: keys.rides });
    } else client.setQueryData<RideView | null>(keys.activeRide, (known) => keepNewestTracking(r, known));
  });
  useSocketEvent('reservation:updated', (r) => {
    void client.invalidateQueries({ queryKey: keys.reservations });
    if (r.status === 'STARTED') { toast.success('Chegou a hora da sua reserva. Estamos procurando motorista.'); void client.invalidateQueries({ queryKey: keys.activeRide }); }
    if (r.status === 'FAILED') toast.error(`Sua reserva não aconteceu. ${r.failureReason ?? ''}`);
  });
  useSocketEvent('ride:tracking', ({ rideId, tracking }) => {
    client.setQueryData<RideView | null>(keys.activeRide, (r) => (r?.id === rideId ? withTracking(r, tracking) : r));
  });

  useEffect(() => {
    if (ride) { last.current = ride.id; return; }
    const id = last.current;
    if (!id || query.isFetching) return;
    // A corrida terminou enquanto o app estava sem conexão: busca o desfecho.
    last.current = null;
    api<RideView>('GET', `/rides/${id}`).then((r) => { if (isOver(r)) setBooking({ finished: r }); }, () => undefined);
  }, [ride, query.isFetching, setBooking]);
  return { ride, isPending: query.isPending, error: query.error, refetch: query.refetch };
}

export const usePaymentMethods = () => useQuery({ queryKey: keys.paymentMethods, queryFn: () => api<PaymentMethodView[]>('GET', '/payment-methods') });
export const useCoupons = () => useQuery({ queryKey: keys.coupons, queryFn: () => api<CouponView[]>('GET', '/coupons') });
export const useQuote = (origin: PlaceView | null, destination: PlaceView | null) => useQuery({
  queryKey: ['quote', origin, destination], enabled: origin !== null && destination !== null, queryFn: () => api<QuoteView>('POST', '/rides/quote', { body: { origin, destination } }),
  // O preço vale 10 minutos na API; renova antes disso.
  staleTime: 4 * 60_000, refetchInterval: 4 * 60_000, gcTime: 0,
});
export const usePlaceSearch = (q: string, near: { lat: number; lng: number } | null) => useQuery({
  queryKey: ['places', q, near && [near.lat.toFixed(1), near.lng.toFixed(1)]], enabled: q.length >= 3, staleTime: Infinity, retry: false, placeholderData: keepPreviousData,
  queryFn: () => api<PlaceView[]>('GET', `/geo/search?${new URLSearchParams({ q, ...(near && { lat: String(near.lat), lng: String(near.lng) }) }).toString()}`),
});
export const useNearbyDrivers = (p: { lat: number; lng: number } | null, enabled: boolean) => useQuery({
  queryKey: ['nearby', p && [p.lat.toFixed(3), p.lng.toFixed(3)]], enabled: enabled && p !== null, refetchInterval: 5000, placeholderData: keepPreviousData,
  queryFn: () => api<{ id: string; lat: number; lng: number; heading: number | null; type: 'CAR' | 'MOTO' }[]>('GET', `/drivers/nearby?lat=${p!.lat}&lng=${p!.lng}`),
});
const recentRides = { queryKey: [...keys.rides, 'recent'], queryFn: () => api<Page<RideView>>('GET', '/rides?pageSize=30') };
/** Destinos recentes, sem repetir. */
export const useRecentPlaces = () => useQuery({
  ...recentRides,
  select: ({ items }) => {
    const seen = new Set<string>();
    return items.map((r) => r.destination).filter((p) => !seen.has(p.label) && seen.add(p.label)).slice(0, 5);
  },
});
/** Corrida com pagamento recusado: enquanto existir, não dá para pedir outra. */
export const useUnpaidRide = () => useQuery({ ...recentRides, select: ({ items }) => items.find((r) => r.payment?.status === 'FAILED') ?? null }).data ?? null;
export const useCategories = () => useQuery({ queryKey: keys.categories, queryFn: () => api<CategoryView[]>('GET', '/categories'), staleTime: 10 * 60_000 });
export const useReservations = () => useQuery({ queryKey: keys.reservations, queryFn: () => api<ReservationView[]>('GET', '/reservations'), refetchInterval: 60_000 });
export const reversePlace = (p: { lat: number; lng: number }) => api<PlaceView>('GET', `/geo/reverse?lat=${p.lat}&lng=${p.lng}`);
