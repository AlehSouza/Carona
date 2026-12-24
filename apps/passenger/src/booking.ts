import type { CategoryCode, CouponCheckView, PlaceView, RideView } from '@carona/shared';
import { create } from 'zustand';

/** O pedido em montagem. Some quando a corrida é criada. */
interface BookingState {
  origin: PlaceView | null;
  destination: PlaceView | null;
  category: CategoryCode;
  paymentMethodId: string | null;
  coupon: CouponCheckView['coupon'] | null;
  /** Horário da reserva; nulo para ir agora. */
  scheduledFor: string | null;
  /** Com o mapa em uso, a barra inferior sai da frente. */
  mapInUse: boolean;
  /** Corrida que acabou de terminar, à espera do recibo e da avaliação. */
  finished: RideView | null;
  set: (patch: Partial<Omit<BookingState, 'set' | 'reset'>>) => void;
  reset: () => void;
}
export const useBooking = create<BookingState>((set) => ({
  origin: null, destination: null, category: 'ECONOMICO', paymentMethodId: null, coupon: null, scheduledFor: null, mapInUse: false, finished: null,
  set: (patch) => set(patch),
  reset: () => set({ destination: null, coupon: null, scheduledFor: null }),
}));
