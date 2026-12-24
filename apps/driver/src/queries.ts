import { api, keepNewestTracking, keys, useSocketEvent, withTracking } from '@carona/mobile';
import type { DriverMeView, EarningsView, OfferView, RatingView, RideView } from '@carona/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

type Me = { driver: DriverMeView | null };
type Current = { ride: RideView | null; offer: OfferView | null };

/** Corrida que acabou de terminar ou ser cancelada, à espera do resumo. */
export const useFinished = create<{ ride: RideView | null }>(() => ({ ride: null }));

export function useDriver() {
  const client = useQueryClient();
  useSocketEvent('driver:updated', () => void client.invalidateQueries({ queryKey: keys.driver }));
  return useQuery({ queryKey: keys.driver, queryFn: () => api<Me>('GET', '/driver/me') });
}

export function useCurrent(enabled: boolean) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: keys.driverCurrent, enabled, queryFn: async () => { const c = await api<Current>('GET', '/driver/current'); return { ...c, ride: c.ride && keepNewestTracking(c.ride, client.getQueryData<Current>(keys.driverCurrent)?.ride) }; }, refetchInterval: 15_000 });
  const patch = (fn: (c: Current) => Current) => client.setQueryData<Current>(keys.driverCurrent, (c) => fn(c ?? { ride: null, offer: null }));
  useSocketEvent('offer:new', (offer) => patch((c) => ({ ...c, offer })));
  useSocketEvent('offer:closed', ({ offerId }) => patch((c) => (c.offer?.id === offerId ? { ...c, offer: null } : c)));
  useSocketEvent('ride:updated', (ride) => {
    // Quem também é passageiro recebe por aqui as próprias corridas: só interessam as que dirige.
    if (ride.driverEarningCents === undefined) return;
    const over = ride.status === 'COMPLETED' || ride.status === 'CANCELLED';
    if (over && client.getQueryData<Current>(keys.driverCurrent)?.ride?.id !== ride.id) return;
    patch((c) => ({ offer: null, ride: over ? null : keepNewestTracking(ride, c.ride) }));
    if (over) {
      useFinished.setState({ ride });
      void client.invalidateQueries({ queryKey: ['earnings'] });
      void client.invalidateQueries({ queryKey: keys.rides });
    }
  });
  useSocketEvent('ride:tracking', ({ rideId, tracking }) => patch((c) => (c.ride?.id === rideId ? { ...c, ride: withTracking(c.ride, tracking) } : c)));
  return { ...query, patch };
}

export type Period = 'day' | 'week' | 'month';
export const useEarnings = (period: Period, offset = 0, enabled = true) => useQuery({
  queryKey: ['earnings', period, offset], enabled, placeholderData: keepPreviousData, queryFn: () => api<EarningsView>('GET', `/driver/earnings?period=${period}&offset=${offset}`),
});
export const useRatings = () => useQuery({ queryKey: ['ratings'], queryFn: () => api<{ average: number | null; count: number; distribution: number[]; items: RatingView[] }>('GET', '/driver/ratings') });
