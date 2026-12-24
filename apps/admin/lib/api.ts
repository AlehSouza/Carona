'use client';
import type { ApiErrorBody, CategoryCode, CouponType, DriverMeView, DriverStatus, Page, PaymentStatus, RideStatus, RideView, TransactionType, UserView, VehicleType, VehicleView } from '@carona/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly fields: Record<string, string> = {}) { super(message); }
}
export async function request<T>(url: string, init?: { method: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, init && { method: init.method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body ?? {}) })
    .catch(() => { throw new ApiError('Sem conexão com o servidor.', 0, 'NETWORK'); });
  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body as T;
  const error = (body as ApiErrorBody | null)?.error;
  if (res.status === 401 && window.location.pathname !== '/login') window.location.assign('/login');
  throw new ApiError(error?.message ?? 'Algo deu errado. Tente de novo.', res.status, error?.code ?? 'UNKNOWN', error?.fields);
}

export function useAdmin<T>(path: string, options: { refetchInterval?: number; enabled?: boolean } = {}) {
  return useQuery({ queryKey: ['admin', ...path.split(/[/?]/)], queryFn: () => request<T>(`/api/admin/${path}`), placeholderData: keepPreviousData, ...options });
}
/** Toda ação do painel confirma, atualiza os dados na tela e mostra o erro devolvido pela API. */
export function useAction<V = void>(run: (v: V) => { method?: string; path: string; body?: unknown }, done: string, onDone?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => { const { method = 'POST', path, body } = run(v); return request(`/api/admin/${path}`, { method, body }); },
    onSuccess: async () => { toast.success(done); await client.invalidateQueries({ queryKey: ['admin'] }); onDone?.(); },
    onError: (e) => toast.error(e.message),
  });
}

export type Passenger = UserView & { rides: number };
export interface DriverRow { user: UserView; status: DriverStatus; online: boolean; rides: number; vehicle: VehicleView | null }
export interface DriverDetail { user: UserView; driver: DriverMeView; eligibleCategories: CategoryCode[] }
export type VehicleRow = VehicleView & { driver: { id: string; name: string } };
export interface RideDetail {
  ride: RideView; events: { id: string; from: RideStatus | null; to: RideStatus; actor: string; note: string | null; createdAt: string }[];
  offers: { id: string; driver: string; status: string; pickupDistanceM: number; sentAt: string }[];
}
export interface TransactionRow { id: string; type: TransactionType; amountCents: number; createdAt: string; rideId: string; rideCode: string; passenger: string; paymentStatus: PaymentStatus | null; simulated: boolean }
export interface Category {
  code: CategoryCode; name: string; description: string; vehicleType: VehicleType; baseFareCents: number; perKmCents: number; perMinuteCents: number; minimumFareCents: number; commissionBps: number; minVehicleYear: number; active: boolean;
}
export interface Coupon {
  id: string; code: string; description: string; type: CouponType; value: number; maxDiscountCents: number | null; minFareCents: number; startsAt: string; expiresAt: string; maxRedemptions: number | null; perUserLimit: number; active: boolean; redemptions: number;
}
export interface AuditRow { id: string; action: string; entity: string; entityId: string | null; actor: string; data: unknown; createdAt: string }
export type { Page };
