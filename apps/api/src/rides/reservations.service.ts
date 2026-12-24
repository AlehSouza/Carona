import { Injectable, Logger } from '@nestjs/common';
import { canReserveAt, type CategoryCode, type ReservationView } from '@carona/shared';
import { env } from '../common/config.js';
import { AppError, conflict, notFound } from '../common/errors.js';
import { isUniqueViolation, Prisma, PrismaService } from '../common/prisma.service.js';
import { paymentMethodLabel } from '../payments/payment-method.mapper.js';
import { PaymentsService } from '../payments/payments.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RidesService } from './rides.service.js';

const MAX_OPEN = 10;
/** Duas reservas mais próximas do que isto não caberiam uma depois da outra. */
const MIN_GAP_MS = 30 * 60_000;
/** Um impedimento passageiro, como outra corrida acabando, ainda pode se resolver até aqui. */
const START_GRACE_MS = 5 * 60_000;
const LIST_MS = 24 * 3_600_000;

const include = { category: { select: { code: true, name: true } }, paymentMethod: true } satisfies Prisma.ReservationInclude;
type Row = Prisma.ReservationGetPayload<{ include: typeof include }>;

const toView = (r: Row): ReservationView => ({
  id: r.id, status: r.status, scheduledFor: r.scheduledFor.toISOString(), category: r.category,
  origin: { lat: r.originLat, lng: r.originLng, label: r.originLabel, address: r.originAddress },
  destination: { lat: r.destLat, lng: r.destLng, label: r.destLabel, address: r.destAddress },
  distanceM: r.distanceM, durationS: r.durationS, fareCents: r.fareCents, paymentMethod: { type: r.paymentMethod.type, label: paymentMethodLabel(r.paymentMethod) },
  rideId: r.rideId, failureReason: r.failureReason,
});

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger('Reservations');
  constructor(
    private readonly prisma: PrismaService,
    private readonly rides: RidesService,
    private readonly payments: PaymentsService,
    private readonly realtime: RealtimeService,
  ) {}

  /** As que ainda vão acontecer e as que falharam há pouco, para a pessoa saber o motivo. */
  async list(userId: string): Promise<ReservationView[]> {
    const rows = await this.prisma.reservation.findMany({
      where: { passengerId: userId, OR: [{ status: 'SCHEDULED' }, { status: 'FAILED', scheduledFor: { gt: new Date(Date.now() - LIST_MS) } }] }, include, orderBy: { scheduledFor: 'asc' },
    });
    return rows.map(toView);
  }

  async create(userId: string, idempotencyKey: string, input: { quoteId: string; categoryCode: CategoryCode; paymentMethodId: string; scheduledFor: string }): Promise<ReservationView> {
    const key = { passengerId_idempotencyKey: { passengerId: userId, idempotencyKey } };
    const repeated = await this.prisma.reservation.findUnique({ where: key, include });
    if (repeated) return toView(repeated);

    const scheduledFor = new Date(input.scheduledFor);
    if (!canReserveAt(scheduledFor.getTime(), Date.now())) throw new AppError('INVALID_TIME', 'Reserve com pelo menos 30 minutos e no máximo 30 dias de antecedência.', 422);
    await this.payments.assertNoDebt(userId);
    const quote = await this.rides.getQuote(userId, input.quoteId);
    const option = quote.options.find((o) => o.code === input.categoryCode);
    const category = await this.prisma.rideCategory.findUnique({ where: { code: input.categoryCode } });
    if (!option || !category?.active) throw new AppError('CATEGORY_UNAVAILABLE', 'Esta categoria não está disponível agora.');
    const method = await this.payments.requireMethod(userId, input.paymentMethodId);
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Pedidos da mesma pessoa entram em fila, para dois toques não furarem o intervalo nem o limite.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reservation:${userId}`}))`;
        const open = await tx.reservation.findMany({ where: { passengerId: userId, status: 'SCHEDULED', NOT: { idempotencyKey } }, select: { scheduledFor: true } });
        if (open.length >= MAX_OPEN) throw conflict('TOO_MANY_RESERVATIONS', `Você já tem ${MAX_OPEN} reservas. Cancele uma para marcar outra.`);
        if (open.some((r) => Math.abs(r.scheduledFor.getTime() - scheduledFor.getTime()) < MIN_GAP_MS)) throw conflict('RESERVATION_CLASH', 'Você já tem uma reserva perto desse horário.');
        return toView(await tx.reservation.create({
          data: {
            passengerId: userId, idempotencyKey, scheduledFor, categoryCode: category.code, commissionBps: category.commissionBps, paymentMethodId: method.id,
            originLat: quote.origin.lat, originLng: quote.origin.lng, originLabel: quote.origin.label, originAddress: quote.origin.address,
            destLat: quote.destination.lat, destLng: quote.destination.lng, destLabel: quote.destination.label, destAddress: quote.destination.address,
            distanceM: quote.distanceM, durationS: quote.durationS, polyline: quote.polyline, fareCents: option.fareCents,
          },
          include,
        }));
      });
    } catch (e) {
      const winner = isUniqueViolation(e) && (await this.prisma.reservation.findUnique({ where: key, include }));
      if (winner) return toView(winner);
      throw e;
    }
  }

  async cancel(userId: string, id: string): Promise<ReservationView> {
    const { count } = await this.prisma.reservation.updateMany({ where: { id, passengerId: userId, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
    const row = await this.prisma.reservation.findFirst({ where: { id, passengerId: userId }, include });
    if (!row) throw notFound('Reserva');
    if (count === 0 && row.status === 'STARTED') throw conflict('RESERVATION_STARTED', 'A busca por motorista já começou. Cancele pela corrida.');
    return toView(row);
  }

  /** Roda a cada minuto: transforma em corrida as reservas cujo horário está chegando. */
  async startDue() {
    const due = await this.prisma.reservation.findMany({
      where: { status: 'SCHEDULED', scheduledFor: { lte: new Date(Date.now() + env.RESERVATION_LEAD_MIN * 60_000) } }, include: { passenger: { select: { status: true } } }, orderBy: { scheduledFor: 'asc' }, take: 200,
    });
    for (const { passenger, ...r } of due) {
      try {
        const late = Date.now() > r.scheduledFor.getTime() + START_GRACE_MS;
        if (late) await this.fail(r.id, 'Não conseguimos começar a busca no horário marcado.');
        else if (passenger.status !== 'ACTIVE') await this.fail(r.id, 'Conta bloqueada.');
        else await this.start(r);
      } catch (e) {
        // Uma reserva com problema não segura as outras. Ela tenta de novo na próxima rodada.
        this.logger.error({ err: e, reservationId: r.id }, 'Falha ao iniciar reserva');
      }
    }
  }

  private async start(r: Prisma.ReservationGetPayload<object>) {
    try {
      // A forma de pagamento pode ter sido removida depois da reserva: vale a principal.
      const [method] = await this.prisma.paymentMethod.findMany({ where: { userId: r.passengerId, deletedAt: null }, orderBy: [{ isDefault: 'desc' }] })
        .then((all) => [all.find((m) => m.id === r.paymentMethodId) ?? all[0]]);
      if (!method) throw conflict('NO_PAYMENT_METHOD', 'Não havia forma de pagamento cadastrada.');
      // Marca antes de criar: um cancelamento no mesmo instante perde ou ganha a disputa, nunca os dois.
      const { count } = await this.prisma.reservation.updateMany({ where: { id: r.id, status: 'SCHEDULED' }, data: { status: 'STARTED' } });
      if (count === 0) return;
      const rideId = await this.rides.createFromReservation(r, method.id).catch(async (e: unknown) => {
        await this.prisma.reservation.update({ where: { id: r.id }, data: { status: 'SCHEDULED' } });
        throw e;
      });
      this.announce(await this.prisma.reservation.update({ where: { id: r.id }, data: { rideId }, include }));
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      if (Date.now() >= r.scheduledFor.getTime()) await this.fail(r.id, e.message);
    }
  }

  private async fail(id: string, reason: string) {
    const { count } = await this.prisma.reservation.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'FAILED', failureReason: reason } });
    if (count) this.announce(await this.prisma.reservation.findUniqueOrThrow({ where: { id }, include }));
  }

  private announce(r: Row) {
    this.realtime.toUser(r.passengerId, 'reservation:updated', toView(r));
  }
}
