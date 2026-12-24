import type { CouponType } from './enums.js';

/** Todos os valores monetários da plataforma são inteiros em centavos. */
export interface Tariff {
  baseFareCents: number;
  perKmCents: number;
  perMinuteCents: number;
  minimumFareCents: number;
  /** Comissão da plataforma em pontos-base (2000 = 20%). */
  commissionBps: number;
}

export interface CouponRule {
  type: CouponType;
  /** Percentual inteiro (10 = 10%) ou valor em centavos, conforme `type`. */
  value: number;
  maxDiscountCents: number | null;
  minFareCents: number;
}

export function calculateFare(tariff: Tariff, distanceM: number, durationS: number): number {
  const raw =
    tariff.baseFareCents +
    (tariff.perKmCents * distanceM) / 1000 +
    (tariff.perMinuteCents * durationS) / 60;
  // Arredonda para múltiplos de 10 centavos para facilitar o pagamento em dinheiro.
  const rounded = Math.round(raw / 10) * 10;
  return Math.max(rounded, tariff.minimumFareCents);
}

export function calculateDiscount(coupon: CouponRule, fareCents: number): number {
  if (fareCents < coupon.minFareCents) return 0;
  const raw = coupon.type === 'PERCENT' ? Math.floor((fareCents * coupon.value) / 100) : coupon.value;
  const capped = coupon.maxDiscountCents === null ? raw : Math.min(raw, coupon.maxDiscountCents);
  return Math.max(0, Math.min(capped, fareCents));
}

export interface FareSplit {
  /** Quanto o passageiro paga. */
  chargeCents: number;
  commissionCents: number;
  /** O motorista recebe sobre a tarifa cheia: o cupom é custo da plataforma. */
  driverEarningCents: number;
}

export function splitFare(fareCents: number, discountCents: number, commissionBps: number): FareSplit {
  const commissionCents = Math.round((fareCents * commissionBps) / 10_000);
  return {
    chargeCents: fareCents - discountCents,
    commissionCents,
    driverEarningCents: fareCents - commissionCents,
  };
}
