import { Injectable } from '@nestjs/common';
import { calculateDiscount, type CouponView, formatMoney } from '@carona/shared';
import { AppError } from '../common/errors.js';
import { PrismaService, type Tx } from '../common/prisma.service.js';
import type { Coupon } from '../generated/prisma/client.js';

const invalid = (message: string) => new AppError('COUPON_INVALID', message, 422, { couponCode: message });

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cupons vigentes que esta pessoa ainda pode usar. */
  async available(userId: string): Promise<CouponView[]> {
    const now = new Date();
    const coupons = await this.prisma.coupon.findMany({
      where: { active: true, startsAt: { lte: now }, expiresAt: { gt: now } },
      include: { _count: { select: { redemptions: true } }, redemptions: { where: { userId }, select: { id: true } } },
      orderBy: { expiresAt: 'asc' },
    });
    return coupons
      .filter((c) => c.redemptions.length < c.perUserLimit && (c.maxRedemptions === null || c._count.redemptions < c.maxRedemptions))
      .map(toCouponView);
  }

  async check(userId: string, code: string, fareCents: number | null) {
    const coupon = await this.validate(this.prisma, userId, code);
    if (fareCents !== null) this.assertMinimum(coupon, fareCents);
    return { coupon: toCouponView(coupon), discountCents: fareCents === null ? null : calculateDiscount(coupon, fareCents) };
  }

  /** Bloqueia a linha do cupom para que pedidos simultâneos não passem do limite de usos. */
  async reserve(tx: Tx, userId: string, code: string, fareCents: number): Promise<{ id: string; discountCents: number }> {
    await tx.$queryRaw`SELECT id FROM "Coupon" WHERE code = ${code} FOR UPDATE`;
    const coupon = await this.validate(tx, userId, code);
    this.assertMinimum(coupon, fareCents);
    return { id: coupon.id, discountCents: calculateDiscount(coupon, fareCents) };
  }

  private assertMinimum(coupon: Coupon, fareCents: number) {
    if (fareCents < coupon.minFareCents) throw invalid(`Este cupom vale para corridas a partir de ${formatMoney(coupon.minFareCents)}.`);
  }

  private async validate(tx: Tx, userId: string, code: string): Promise<Coupon> {
    const coupon = await tx.coupon.findUnique({ where: { code } });
    const now = new Date();
    if (!coupon?.active || coupon.startsAt > now) throw invalid('Cupom não encontrado.');
    if (coupon.expiresAt <= now) throw invalid('Este cupom já venceu.');
    const [total, mine] = await Promise.all([
      tx.couponRedemption.count({ where: { couponId: coupon.id } }),
      tx.couponRedemption.count({ where: { couponId: coupon.id, userId } }),
    ]);
    if (mine >= coupon.perUserLimit) throw invalid('Você já usou este cupom.');
    if (coupon.maxRedemptions !== null && total >= coupon.maxRedemptions) throw invalid('Este cupom esgotou.');
    return coupon;
  }
}

export const toCouponView = (c: Coupon): CouponView => ({
  id: c.id, code: c.code, description: c.description, type: c.type, value: c.value, maxDiscountCents: c.maxDiscountCents, minFareCents: c.minFareCents, expiresAt: c.expiresAt.toISOString(),
});
