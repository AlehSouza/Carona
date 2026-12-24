import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ACTIVE_RIDE_STATUSES, calculateFare, type CategoryCode, type CategoryView, distanceMeters, DRIVER_BUSY_STATUSES, type LatLng, type LocationUpdate, type MessageView,
  type OfferView, type Page, type PlaceInput, type QuoteView, type RideView,
} from '@carona/shared';
import { CryptoService } from '../common/crypto.service.js';
import { AppError, conflict, forbidden, notFound } from '../common/errors.js';
import { isUniqueViolation, PrismaService } from '../common/prisma.service.js';
import { RedisService } from '../common/redis.service.js';
import { CouponsService } from '../coupons/coupons.service.js';
import { LocationService } from '../drivers/location.service.js';
import type { Message, Reservation, Ride } from '../generated/prisma/client.js';
import { GeoService } from '../geo/geo.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { DispatchService } from './dispatch.service.js';
import { FREE_CANCEL_MS, isNear, rideInclude, RideViews } from './ride-views.service.js';
import { RideStateService } from './ride-state.service.js';
import { TrackingService } from './tracking.service.js';

const QUOTE_TTL_S = 600;
const MIN_TRIP_M = 200;
const MAX_TRIP_M = 150_000;
const CODE_TRIES = 5;
const CODE_WINDOW_S = 300;
const NEARBY_RADIUS_M = 5000;
export const CANCELLATION_FEE_CENTS = 500;

@Injectable()
export class RidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly geo: GeoService,
    private readonly locations: LocationService,
    private readonly coupons: CouponsService,
    private readonly payments: PaymentsService,
    private readonly dispatch: DispatchService,
    private readonly state: RideStateService,
    private readonly views: RideViews,
    private readonly tracking: TrackingService,
    private readonly realtime: RealtimeService,
    private readonly crypto: CryptoService,
  ) {}

  // ---------- Passageiro ----------
  async quote(userId: string, origin: PlaceInput, destination: PlaceInput): Promise<QuoteView> {
    if (distanceMeters(origin, destination) < MIN_TRIP_M) throw new AppError('TRIP_TOO_SHORT', 'O destino está muito perto do embarque. Escolha um ponto a mais de 200 m.');
    if (distanceMeters(origin, destination) > MAX_TRIP_M) throw new AppError('TRIP_TOO_LONG', 'Por enquanto fazemos viagens de até 150 km.');
    const [route, categories, etas] = await Promise.all([
      this.geo.route(origin, destination),
      this.prisma.rideCategory.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
      this.pickupEtas(origin, userId),
    ]);
    const quote: QuoteView = {
      id: randomUUID(),
      expiresAt: new Date(Date.now() + QUOTE_TTL_S * 1000).toISOString(),
      origin, destination,
      distanceM: route.distanceM, durationS: route.durationS, polyline: route.polyline, routeSource: route.source,
      options: categories.map((c) => ({
        code: c.code, name: c.name, description: c.description, seats: c.seats, vehicleType: c.vehicleType,
        fareCents: calculateFare(c, route.distanceM, route.durationS),
        pickupEtaS: etas.get(c.code) ?? null,
      })),
    };
    await this.redis.setJson(quoteKey(userId, quote.id), quote, QUOTE_TTL_S);
    return quote;
  }

  categories(): Promise<CategoryView[]> {
    return this.prisma.rideCategory.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' }, select: { code: true, name: true, description: true, seats: true, vehicleType: true } });
  }

  async getQuote(userId: string, quoteId: string): Promise<QuoteView> {
    const quote = await this.redis.getJson<QuoteView>(quoteKey(userId, quoteId));
    if (!quote) throw new AppError('QUOTE_EXPIRED', 'O preço expirou. Vamos calcular de novo.', 410);
    return quote;
  }

  /** Posições arredondadas (cerca de 100 m) e sem identificação: servem só para mostrar movimento no mapa. */
  async nearbyDrivers(point: LatLng, userId: string) {
    const near = await this.availableNear(point, userId);
    const day = new Date().toISOString().slice(0, 10);
    return near.slice(0, 20).map((d) => ({
      // Apelido que muda todo dia: o mapa acompanha o mesmo carro sem saber de quem é.
      id: this.crypto.fingerprint(`nearby:${day}:${d.id}`).slice(0, 12),
      // Cerca de 10 m: esconde a garagem exata sem fazer o carro saltar de quarteirão.
      lat: Math.round(d.location.lat * 10_000) / 10_000,
      lng: Math.round(d.location.lng * 10_000) / 10_000,
      heading: d.location.heading,
      type: d.vehicleType,
    }));
  }

  async create(
    userId: string,
    idempotencyKey: string,
    input: { quoteId: string; categoryCode: CategoryCode; paymentMethodId: string; couponCode?: string | undefined },
  ): Promise<RideView> {
    const repeated = await this.prisma.ride.findUnique({ where: { passengerId_idempotencyKey: { passengerId: userId, idempotencyKey } }, select: { id: true } });
    if (repeated) return this.getForPassenger(userId, repeated.id);

    await this.payments.assertNoDebt(userId);
    const quote = await this.getQuote(userId, input.quoteId);
    const option = quote.options.find((o) => o.code === input.categoryCode);
    const category = await this.prisma.rideCategory.findUnique({ where: { code: input.categoryCode } });
    if (!option || !category?.active) throw new AppError('CATEGORY_UNAVAILABLE', 'Esta categoria não está disponível agora.');
    const method = await this.payments.requireMethod(userId, input.paymentMethodId);

    let rideId: string;
    try {
      rideId = await this.prisma.$transaction(async (tx) => {
        const coupon = input.couponCode ? await this.coupons.reserve(tx, userId, input.couponCode, option.fareCents) : null;
        const passenger = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { boardingCode: true } });
        const ride = await tx.ride.create({
          data: {
            boardingCode: passenger.boardingCode ? this.crypto.randomCode().slice(0, 4) : null,
            passengerId: userId, idempotencyKey, categoryCode: category.code, commissionBps: category.commissionBps, paymentMethodId: method.id,
            originLat: quote.origin.lat, originLng: quote.origin.lng, originLabel: quote.origin.label, originAddress: quote.origin.address,
            destLat: quote.destination.lat, destLng: quote.destination.lng, destLabel: quote.destination.label, destAddress: quote.destination.address,
            distanceM: quote.distanceM, durationS: quote.durationS, polyline: quote.polyline,
            fareCents: option.fareCents, discountCents: coupon?.discountCents ?? 0, couponId: coupon?.id ?? null,
            events: { create: { toStatus: 'SEARCHING', actor: 'PASSENGER', actorId: userId } },
          },
        });
        if (coupon) await tx.couponRedemption.create({ data: { couponId: coupon.id, userId, rideId: ride.id } });
        return ride.id;
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      // Toque duplo: a outra chamada com a mesma chave ganhou a disputa.
      const winner = await this.prisma.ride.findUnique({ where: { passengerId_idempotencyKey: { passengerId: userId, idempotencyKey } }, select: { id: true } });
      if (winner) return this.getForPassenger(userId, winner.id);
      throw conflict('ACTIVE_RIDE', 'Você já tem uma corrida em andamento.');
    }
    await this.dispatch.enqueue(rideId);
    this.realtime.toAdmins('admin:ride', { id: rideId });
    return this.getForPassenger(userId, rideId);
  }

  /** Chegou a hora de uma reserva: a chave é o id dela, então repetir a chamada não cria outra corrida. */
  async createFromReservation(r: Reservation, paymentMethodId: string): Promise<string> {
    const key = { passengerId_idempotencyKey: { passengerId: r.passengerId, idempotencyKey: r.id } };
    const repeated = await this.prisma.ride.findUnique({ where: key, select: { id: true } });
    if (repeated) return repeated.id;
    await this.payments.assertNoDebt(r.passengerId);
    const passenger = await this.prisma.user.findUniqueOrThrow({ where: { id: r.passengerId }, select: { boardingCode: true } });
    try {
      const { originLat, originLng, originLabel, originAddress, destLat, destLng, destLabel, destAddress, distanceM, durationS, polyline, fareCents, commissionBps, categoryCode, passengerId, scheduledFor } = r;
      const { id } = await this.prisma.ride.create({
        data: {
          originLat, originLng, originLabel, originAddress, destLat, destLng, destLabel, destAddress, distanceM, durationS, polyline, fareCents, commissionBps, categoryCode, passengerId, scheduledFor,
          paymentMethodId, idempotencyKey: r.id, boardingCode: passenger.boardingCode ? this.crypto.randomCode().slice(0, 4) : null,
          events: { create: { toStatus: 'SEARCHING', actor: 'SYSTEM', note: 'Reserva' } },
        },
      });
      await this.state.broadcast(id);
      await this.dispatch.enqueue(id);
      return id;
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('ACTIVE_RIDE', 'Você estava em outra corrida no horário da reserva.');
      throw e;
    }
  }

  async cancelByPassenger(userId: string, rideId: string, reason: string): Promise<RideView> {
    const ride = await this.ownRide(rideId, { passengerId: userId });
    if (ride.status === 'CANCELLED') return this.getForPassenger(userId, rideId);
    const lateAfterAccept = ride.status === 'ACCEPTED' && ride.acceptedAt !== null && Date.now() - ride.acceptedAt.getTime() > FREE_CANCEL_MS;
    const fee = ride.status === 'ARRIVED' || lateAfterAccept ? CANCELLATION_FEE_CENTS : 0;
    await this.cancel(rideId, 'PASSENGER', userId, reason, fee);
    return this.getForPassenger(userId, rideId);
  }

  async cancelByAdmin(adminId: string, rideId: string, reason: string) {
    await this.cancel(rideId, 'ADMIN', adminId, reason, 0);
  }

  private async cancel(rideId: string, actor: 'PASSENGER' | 'ADMIN', actorId: string, reason: string, feeCents: number) {
    const cancelledOffers = await this.prisma.$transaction(async (tx) => {
      await this.state.apply(tx, {
        rideId, action: 'CANCEL', actor, actorId, note: reason,
        data: { cancelledAt: new Date(), cancelledBy: actor, cancelReason: reason, cancellationFeeCents: feeCents },
      });
      await tx.couponRedemption.deleteMany({ where: { rideId } });
      if (feeCents > 0) await this.payments.openForCancellation(tx, rideId);
      const offers = await tx.rideOffer.findMany({ where: { rideId, status: 'SENT' } });
      await tx.rideOffer.updateMany({ where: { rideId, status: 'SENT' }, data: { status: 'CANCELLED', respondedAt: new Date() } });
      return offers;
    });
    for (const o of cancelledOffers) this.realtime.toUser(o.driverId, 'offer:closed', { offerId: o.id, reason: 'CANCELLED' });
    if (feeCents > 0) await this.payments.process(rideId);
    await this.state.broadcast(rideId);
  }

  async retryPayment(userId: string, rideId: string, paymentMethodId: string): Promise<RideView> {
    await this.ownRide(rideId, { passengerId: userId });
    await this.payments.retry(userId, rideId, paymentMethodId);
    await this.state.broadcast(rideId);
    return this.getForPassenger(userId, rideId);
  }

  async getForPassenger(userId: string, rideId: string): Promise<RideView> {
    const ride = await this.prisma.ride.findFirst({ where: { id: rideId, passengerId: userId }, include: rideInclude });
    if (!ride) throw notFound('Corrida');
    return this.views.view(ride, { kind: 'passenger', userId });
  }

  async activeForPassenger(userId: string): Promise<RideView | null> {
    const ride = await this.prisma.ride.findFirst({ where: { passengerId: userId, status: { in: [...ACTIVE_RIDE_STATUSES] } }, include: rideInclude });
    return ride && this.views.view(ride, { kind: 'passenger', userId });
  }

  async history(viewer: { kind: 'passenger' | 'driver'; userId: string }, page: number, pageSize: number): Promise<Page<RideView>> {
    const where = viewer.kind === 'passenger'
      ? { passengerId: viewer.userId, status: { in: ['COMPLETED' as const, 'CANCELLED' as const] } }
      : { driverId: viewer.userId, status: { in: ['COMPLETED' as const, 'CANCELLED' as const] } };
    const [rows, total] = await Promise.all([
      this.prisma.ride.findMany({ where, include: rideInclude, orderBy: { requestedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.ride.count({ where }),
    ]);
    return { items: await Promise.all(rows.map((r) => this.views.view(r, viewer))), total, page, pageSize };
  }

  // ---------- Motorista ----------
  async currentOffer(driverId: string): Promise<OfferView | null> {
    const offer = await this.prisma.rideOffer.findFirst({ where: { driverId, status: 'SENT', expiresAt: { gt: new Date() } } });
    return offer && this.views.offer(offer, await this.views.load(offer.rideId));
  }

  async acceptOffer(driverId: string, offerId: string): Promise<RideView> {
    const offer = await this.prisma.rideOffer.findFirst({ where: { id: offerId, driverId } });
    if (!offer) throw notFound('Solicitação');
    const gone = conflict('OFFER_GONE', 'Esta corrida não está mais disponível.');
    if (offer.status !== 'ACCEPTED') {
      const driver = await this.prisma.driverProfile.findUniqueOrThrow({ where: { userId: driverId } });
      if (driver.status !== 'APPROVED' || !driver.activeVehicleId) throw forbidden('Seu cadastro não está liberado para corridas.');
      try {
        await this.prisma.$transaction(async (tx) => {
          const { count } = await tx.rideOffer.updateMany({
            where: { id: offerId, status: 'SENT', expiresAt: { gt: new Date() } }, data: { status: 'ACCEPTED', respondedAt: new Date() },
          });
          if (count === 0) throw gone;
          await this.state.apply(tx, {
            rideId: offer.rideId, action: 'ACCEPT', actor: 'DRIVER', actorId: driverId,
            data: { driverId, vehicleId: driver.activeVehicleId, acceptedAt: new Date() },
          });
        });
      } catch (e) {
        if (isUniqueViolation(e)) throw conflict('DRIVER_BUSY', 'Você já está em uma corrida.');
        if (e instanceof AppError && e.code === 'INVALID_STATE') throw gone;
        throw e;
      }
      await this.state.broadcast(offer.rideId);
    }
    return this.getForDriver(driverId, offer.rideId);
  }

  async declineOffer(driverId: string, offerId: string) {
    const offer = await this.prisma.rideOffer.findFirst({ where: { id: offerId, driverId } });
    if (!offer) throw notFound('Solicitação');
    const { count } = await this.prisma.rideOffer.updateMany({ where: { id: offerId, status: 'SENT' }, data: { status: 'DECLINED', respondedAt: new Date() } });
    if (count) await this.dispatch.enqueue(offer.rideId);
  }

  async arrive(driverId: string, rideId: string): Promise<RideView> {
    const ride = await this.ownRide(rideId, { driverId });
    if (ride.status !== 'ARRIVED') {
      const loc = await this.locations.get(driverId);
      if (!loc || !isNear(loc, { lat: ride.originLat, lng: ride.originLng })) {
        throw new AppError('TOO_FAR', 'Chegue a menos de 300 m do embarque para avisar o passageiro.', 409);
      }
      await this.prisma.$transaction((tx) => this.state.apply(tx, { rideId, action: 'ARRIVE', actor: 'DRIVER', actorId: driverId, data: { arrivedAt: new Date() } }));
      await this.state.broadcast(rideId);
    }
    return this.getForDriver(driverId, rideId);
  }

  async start(driverId: string, rideId: string, code?: string): Promise<RideView> {
    const ride = await this.ownRide(rideId, { driverId });
    if (ride.status !== 'IN_PROGRESS') {
      if (ride.status === 'ARRIVED' && ride.boardingCode) await this.checkBoardingCode(ride.id, ride.boardingCode, code);
      await this.prisma.$transaction((tx) => this.state.apply(tx, { rideId, action: 'START', actor: 'DRIVER', actorId: driverId, data: { startedAt: new Date() } }));
      await this.state.broadcast(rideId);
    }
    return this.getForDriver(driverId, rideId);
  }

  private async checkBoardingCode(rideId: string, expected: string, code?: string) {
    if (!code) throw new AppError('BOARDING_CODE_REQUIRED', 'Peça o código de embarque ao passageiro.', 422);
    const key = `ride:${rideId}:code-tries`;
    const tries = await this.redis.client.incr(key);
    if (tries === 1) await this.redis.client.expire(key, CODE_WINDOW_S);
    if (tries > CODE_TRIES) throw new AppError('TOO_MANY_TRIES', 'Muitas tentativas. Espere alguns minutos e confira o código com o passageiro.', 429);
    if (!this.crypto.equals(code, expected)) throw new AppError('BOARDING_CODE_INVALID', 'Código errado. Confira com o passageiro.', 422, { code: 'Código errado. Confira com o passageiro.' });
    await this.redis.client.del(key);
  }

  async complete(actor: 'DRIVER' | 'ADMIN', actorId: string, rideId: string) {
    const ride = actor === 'DRIVER' ? await this.ownRide(rideId, { driverId: actorId }) : null;
    if (ride?.status === 'COMPLETED') return;
    await this.prisma.$transaction(async (tx) => {
      await this.state.apply(tx, { rideId, action: 'COMPLETE', actor, actorId, data: { completedAt: new Date() } });
      await this.payments.openForRide(tx, rideId);
    });
    await this.payments.process(rideId);
    await this.state.broadcast(rideId);
  }

  /** O motorista desiste antes do embarque: a corrida volta para a busca sem custo ao passageiro. */
  async release(driverId: string, rideId: string, reason: string) {
    await this.ownRide(rideId, { driverId });
    await this.prisma.$transaction((tx) => this.state.apply(tx, {
      rideId, action: 'RELEASE', actor: 'DRIVER', actorId: driverId, note: reason,
      data: { driverId: null, vehicleId: null, acceptedAt: null, arrivedAt: null, searchingSince: new Date() },
    }));
    await this.tracking.clear(rideId);
    await this.state.broadcast(rideId);
    await this.dispatch.enqueue(rideId);
  }

  async getForDriver(driverId: string, rideId: string): Promise<RideView> {
    const ride = await this.prisma.ride.findFirst({ where: { id: rideId, driverId }, include: rideInclude });
    if (!ride) throw notFound('Corrida');
    return this.views.view(ride, { kind: 'driver', userId: driverId });
  }

  async activeForDriver(driverId: string): Promise<RideView | null> {
    const ride = await this.prisma.ride.findFirst({ where: { driverId, status: { in: [...DRIVER_BUSY_STATUSES] } }, include: rideInclude });
    return ride && this.views.view(ride, { kind: 'driver', userId: driverId });
  }

  /** `source` é a conexão que envia. Com o app aberto em dois aparelhos, só um move o carro. */
  async updateLocation(driverId: string, update: LocationUpdate, source: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId: driverId },
      select: { online: true, rides: { where: { status: { in: [...DRIVER_BUSY_STATUSES] } } } },
    });
    const ride = driver?.rides[0];
    if (!driver || (!driver.online && !ride)) throw conflict('OFFLINE', 'Fique disponível para enviar sua localização.');
    if (!(await this.locations.claim(driverId, source))) throw conflict('OTHER_DEVICE', 'Sua localização está vindo de outro aparelho.');
    const loc = await this.locations.set(driverId, update);
    this.realtime.toAdmins('admin:driver-location', { id: driverId, lat: loc.lat, lng: loc.lng, heading: loc.heading });
    if (!ride) return;
    const tracking = await this.tracking.compute(ride, loc);
    this.realtime.toUser(ride.passengerId, 'ride:tracking', { rideId: ride.id, tracking });
    if (driverId !== ride.passengerId) this.realtime.toUser(driverId, 'ride:tracking', { rideId: ride.id, tracking });
  }

  // ---------- Ambos ----------
  async messages(userId: string, rideId: string): Promise<MessageView[]> {
    await this.participantRide(userId, rideId);
    const rows = await this.prisma.message.findMany({ where: { rideId }, orderBy: { createdAt: 'asc' }, take: 500 });
    return rows.map(toMessageView);
  }

  async sendMessage(userId: string, rideId: string, body: string, clientId: string): Promise<MessageView> {
    const ride = await this.participantRide(userId, rideId);
    if (!ride.driverId || !(DRIVER_BUSY_STATUSES as readonly string[]).includes(ride.status)) {
      throw conflict('CHAT_CLOSED', 'O chat fica aberto só durante a corrida.');
    }
    const message = await this.prisma.message.upsert({
      where: { rideId_senderId_clientId: { rideId, senderId: userId, clientId } }, create: { rideId, senderId: userId, body, clientId }, update: {},
    });
    const view = toMessageView(message);
    this.realtime.toUser(ride.passengerId, 'ride:message', view);
    this.realtime.toUser(ride.driverId, 'ride:message', view);
    return view;
  }

  async rate(userId: string, rideId: string, input: { stars: number; tags: string[]; comment?: string | undefined }) {
    const ride = await this.participantRide(userId, rideId);
    if (ride.status !== 'COMPLETED' || !ride.driverId) throw conflict('NOT_COMPLETED', 'A avaliação abre quando a corrida termina.');
    const toUserId = ride.passengerId === userId ? ride.driverId : ride.passengerId;
    try {
      await this.prisma.$transaction([
        this.prisma.rating.create({ data: { rideId, fromUserId: userId, toUserId, stars: input.stars, tags: input.tags, comment: input.comment || null } }),
        this.prisma.user.update({ where: { id: toUserId }, data: { ratingSum: { increment: input.stars }, ratingCount: { increment: 1 } } }),
      ]);
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('ALREADY_RATED', 'Você já avaliou esta corrida.');
      throw e;
    }
  }

  private async ownRide(rideId: string, owner: { passengerId: string } | { driverId: string }): Promise<Ride> {
    const ride = await this.prisma.ride.findFirst({ where: { id: rideId, ...owner } });
    if (!ride) throw notFound('Corrida');
    return ride;
  }
  private async participantRide(userId: string, rideId: string): Promise<Ride> {
    const ride = await this.prisma.ride.findFirst({ where: { id: rideId, OR: [{ passengerId: userId }, { driverId: userId }] } });
    if (!ride) throw notFound('Corrida');
    return ride;
  }

  private async availableNear(point: LatLng, userId: string) {
    const near = await this.locations.nearby(point, NEARBY_RADIUS_M, 60);
    const drivers = await this.prisma.driverProfile.findMany({
      where: {
        userId: { in: near.map((n) => n.id), not: userId }, online: true, status: 'APPROVED', activeVehicle: { status: 'APPROVED' }, rides: { none: { status: { in: [...DRIVER_BUSY_STATUSES] } } },
      },
      select: { userId: true, activeVehicle: { select: { categories: true, type: true } } },
    });
    const byId = new Map(drivers.map((d) => [d.userId, d.activeVehicle!]));
    return near.flatMap((n) => {
      const vehicle = byId.get(n.id);
      return vehicle ? [{ ...n, categories: vehicle.categories, vehicleType: vehicle.type }] : [];
    });
  }

  private async pickupEtas(origin: LatLng, userId: string): Promise<Map<CategoryCode, number>> {
    const etas = new Map<CategoryCode, number>();
    for (const d of await this.availableNear(origin, userId)) {
      const eta = this.geo.estimate(d.location, origin).durationS;
      for (const c of d.categories) if (!etas.has(c)) etas.set(c, eta);
    }
    return etas;
  }
}

const quoteKey = (userId: string, id: string) => `quote:${userId}:${id}`;
const toMessageView = (m: Message): MessageView => ({
  id: m.id, rideId: m.rideId, senderId: m.senderId, body: m.body, clientId: m.clientId, createdAt: m.createdAt.toISOString(),
});
