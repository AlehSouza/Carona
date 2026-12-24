import type { MessageView, PublicConfigView, RideView, TicketView, TrackingView } from '@carona/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from './client';

export const keys = {
  config: ['config'] as const,
  contacts: ['contacts'] as const,
  activeRide: ['ride', 'active'] as const,
  ride: (id: string) => ['ride', id] as const,
  rides: ['rides'] as const,
  reservations: ['reservations'] as const,
  categories: ['categories'] as const,
  messages: (rideId: string) => ['messages', rideId] as const,
  tickets: ['tickets'] as const,
  ticket: (id: string) => ['tickets', id] as const,
  paymentMethods: ['payment-methods'] as const,
  coupons: ['coupons'] as const,
  driver: ['driver', 'me'] as const,
  driverCurrent: ['driver', 'current'] as const,
};

/** Uma consulta lenta pode chegar depois de posições mais novas do socket: o carro nunca anda para trás no tempo. */
export function keepNewestTracking(next: RideView, known: RideView | null | undefined): RideView {
  const seen = known?.id === next.id && known.status === next.status ? known.tracking : null;
  return seen && next.tracking && seen.updatedAt > next.tracking.updatedAt ? { ...next, tracking: seen } : next;
}
export const withTracking = (ride: RideView, tracking: TrackingView): RideView => (ride.tracking && ride.tracking.updatedAt > tracking.updatedAt ? ride : { ...ride, tracking });

export const useConfig = () => useQuery({ queryKey: keys.config, queryFn: () => api<PublicConfigView>('GET', '/config', { anonymous: true }), staleTime: Infinity });
export const useMessages = (rideId: string) => useQuery({ queryKey: keys.messages(rideId), queryFn: () => api<MessageView[]>('GET', `/rides/${rideId}/messages`) });
export const useTickets = () => useQuery({ queryKey: keys.tickets, queryFn: () => api<TicketView[]>('GET', '/support/tickets') });
export const useTicket = (id: string) => useQuery({ queryKey: keys.ticket(id), queryFn: () => api<TicketView>('GET', `/support/tickets/${id}`) });
export const useRide = (id: string, side: 'passenger' | 'driver') =>
  useQuery({ queryKey: keys.ride(id), queryFn: () => api<RideView>('GET', side === 'driver' ? `/driver/rides/${id}` : `/rides/${id}`) });
