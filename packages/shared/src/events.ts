import type { LocationUpdate } from './schemas.js';
import type { MessageView, OfferView, ReservationView, RideView, RoadAlertBase, TrackingView } from './views.js';

/** Eventos do servidor para o cliente (Socket.IO). */
export interface ServerEvents {
  'ride:updated': (ride: RideView) => void;
  'ride:tracking': (payload: { rideId: string; tracking: TrackingView }) => void;
  'ride:message': (message: MessageView) => void;
  'reservation:updated': (reservation: ReservationView) => void;
  'offer:new': (offer: OfferView) => void;
  'offer:closed': (payload: { offerId: string; reason: 'EXPIRED' | 'CANCELLED' | 'TAKEN' }) => void;
  'driver:updated': () => void;
  'ticket:updated': (payload: { ticketId: string }) => void;
  /** Vai para todas as conexões: não diz quem avisou. */
  'alert:updated': (alert: RoadAlertBase) => void;
  /** Aviso ainda sem motoristas suficientes: só o painel fica sabendo. */
  'admin:alert': () => void;
  'alert:removed': (payload: { id: string }) => void;
  'admin:driver-location': (payload: { id: string; lat: number; lng: number; heading: number | null }) => void;
  'admin:emergency': (payload: { id: string }) => void;
  'admin:ride': (payload: { id: string }) => void;
}

export type LocationAck = (result: { ok: boolean; error?: string }) => void;

/** Eventos do cliente para o servidor. */
export interface ClientEvents {
  'driver:location': (update: LocationUpdate, ack?: LocationAck) => void;
}
