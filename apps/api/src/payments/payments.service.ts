import { Injectable, Logger } from '@nestjs/common';
import { type addPaymentMethodSchema, type PaymentMethodView, splitFare } from '@carona/shared';
import type { z } from 'zod';
import { AppError, conflict, notFound } from '../common/errors.js';
import { PrismaService, type Tx } from '../common/prisma.service.js';
import type { PaymentMethod, Prisma } from '../generated/prisma/client.js';
import { toPaymentMethodView } from './payment-method.mapper.js';
import { PaymentGateway } from './payment-gateway.js';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGateway,
  ) {}

  // ---------- Formas de pagamento ----------
  async list(userId: string): Promise<PaymentMethodView[]> {
    const rows = await this.prisma.paymentMethod.findMany({ where: { userId, deletedAt: null }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
    return rows.map(toPaymentMethodView);
  }

  async add(userId: string, input: z.infer<typeof addPaymentMethodSchema>): Promise<PaymentMethodView> {
    if (input.type !== 'CARD') {
      const same = await this.prisma.paymentMethod.findFirst({ where: { userId, type: input.type, deletedAt: null } });
      if (same) return toPaymentMethodView(same);
    }
    const isDefault = (await this.prisma.paymentMethod.count({ where: { userId, deletedAt: null, isDefault: true } })) === 0;
    return toPaymentMethodView(await this.prisma.paymentMethod.create({ data: { userId, ...input, isDefault } }));
  }

  async setDefault(userId: string, id: string) {
    await this.requireMethod(userId, id);
    await this.prisma.$transaction([
      this.prisma.paymentMethod.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } }),
      this.prisma.paymentMethod.update({ where: { id }, data: { isDefault: true } }),
    ]);
  }

  async remove(userId: string, id: string) {
    const method = await this.requireMethod(userId, id);
    await this.prisma.$transaction(async (tx) => {
      // O registro fica para o histórico das corridas, mas o token do provedor é apagado.
      await tx.paymentMethod.update({ where: { id }, data: { deletedAt: new Date(), isDefault: false, token: null } });
      if (!method.isDefault) return;
      const next = await tx.paymentMethod.findFirst({ where: { userId, deletedAt: null }, orderBy: { createdAt: 'asc' } });
      if (next) await tx.paymentMethod.update({ where: { id: next.id }, data: { isDefault: true } });
    });
  }

  async requireMethod(userId: string, id: string): Promise<PaymentMethod> {
    const method = await this.prisma.paymentMethod.findFirst({ where: { id, userId, deletedAt: null } });
    if (!method) throw notFound('Forma de pagamento');
    return method;
  }

  // ---------- Cobrança ----------
  async assertNoDebt(userId: string) {
    const debt = await this.prisma.payment.findFirst({ where: { status: 'FAILED', ride: { passengerId: userId } }, select: { rideId: true } });
    if (debt) throw new AppError('PAYMENT_DUE', 'Há um pagamento recusado. Regularize para pedir outra corrida.', 402, { rideId: debt.rideId });
  }

  /** Registra o valor devido e a divisão da corrida na mesma transação que a finaliza. */
  async openForRide(tx: Tx, rideId: string) {
    const ride = await tx.ride.findUniqueOrThrow({ where: { id: rideId } });
    const split = splitFare(ride.fareCents, ride.discountCents, ride.commissionBps);
    await this.open(tx, rideId, ride.paymentMethodId, split.chargeCents);
    const entries: Prisma.TransactionCreateManyInput[] = [
      { rideId, type: 'COMMISSION', amountCents: split.commissionCents },
      { rideId, type: 'DRIVER_EARNING', amountCents: split.driverEarningCents },
    ];
    if (ride.discountCents > 0) entries.push({ rideId, type: 'COUPON_SUBSIDY', amountCents: ride.discountCents });
    await tx.transaction.createMany({ data: entries });
  }

  /** A taxa de cancelamento vai inteira para o motorista que se deslocou. */
  async openForCancellation(tx: Tx, rideId: string) {
    const ride = await tx.ride.findUniqueOrThrow({ where: { id: rideId } });
    await this.open(tx, rideId, ride.paymentMethodId, ride.cancellationFeeCents);
    await tx.transaction.create({ data: { rideId, type: 'CANCELLATION_FEE', amountCents: ride.cancellationFeeCents } });
  }

  private open(tx: Tx, rideId: string, paymentMethodId: string, amountCents: number) {
    return tx.payment.create({ data: { rideId, paymentMethodId, amountCents, provider: this.gateway.name } });
  }

  /**
   * Cobra fora da transação do banco. Se o processo cair no meio, o pagamento continua PENDING
   * e a rotina de manutenção tenta de novo com a mesma chave.
   */
  async process(rideId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { rideId }, include: { paymentMethod: true } });
    if (payment?.status !== 'PENDING') return;
    const { paymentMethod: method, amountCents } = payment;
    let result: Awaited<ReturnType<PaymentGateway['charge']>>;
    if (amountCents === 0 || method.type === 'CASH') {
      result = { ok: true, reference: method.type === 'CASH' ? 'dinheiro' : 'sem-cobranca' };
    } else {
      try {
        result = await this.gateway.charge({ idempotencyKey: `${payment.id}-${payment.attempts}`, amountCents, methodType: method.type, token: method.token });
      } catch (e) {
        this.logger.error(`Gateway falhou na corrida ${rideId}: ${(e as Error).message}`);
        return;
      }
    }
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: 'PENDING', attempts: payment.attempts },
        data: result.ok
          ? { status: 'PAID', paidAt: new Date(), providerRef: result.reference, failureReason: null, attempts: { increment: 1 } }
          : { status: 'FAILED', failureReason: result.reason, attempts: { increment: 1 } },
      });
      if (count && result.ok && amountCents > 0) await tx.transaction.create({ data: { rideId, type: 'CHARGE', amountCents } });
    });
  }

  async retry(userId: string, rideId: string, paymentMethodId: string) {
    const method = await this.requireMethod(userId, paymentMethodId);
    if (method.type === 'CASH') throw new AppError('METHOD_NOT_ALLOWED', 'Depois da corrida, pague com cartão ou Pix.');
    const { count } = await this.prisma.payment.updateMany({ where: { rideId, status: 'FAILED' }, data: { status: 'PENDING', paymentMethodId } });
    if (count === 0) throw conflict('NOTHING_DUE', 'Esta corrida não tem pagamento pendente.');
    await this.process(rideId);
  }

  async recoverPending() {
    const stuck = await this.prisma.payment.findMany({ where: { status: 'PENDING', updatedAt: { lt: new Date(Date.now() - 60_000) } }, select: { rideId: true }, take: 100 });
    for (const p of stuck) await this.process(p.rideId);
  }
}
