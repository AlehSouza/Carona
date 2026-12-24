import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { DRIVER_BUSY_STATUSES } from '@carona/shared';
import { env } from '../common/config.js';
import { isUniqueViolation, PrismaService } from '../common/prisma.service.js';
import { LocationService } from '../drivers/location.service.js';
import { GeoService } from '../geo/geo.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { offerTtlMs, type RideRecord, RideViews } from './ride-views.service.js';
import { RideStateService } from './ride-state.service.js';

export const DISPATCH_QUEUE = 'dispatch';
/** A busca começa perto e se afasta conforme o tempo passa. */
const RADIUS_STEPS = [
  { afterMs: 0, radiusM: 3000 },
  { afterMs: 20_000, radiusM: 6000 },
  { afterMs: 60_000, radiusM: 10_000 },
];
/** Quanto a busca de uma reserva insiste depois do horário combinado. */
const RESERVATION_GRACE_MS = 5 * 60_000;
/** Quem deixou a oferta expirar recebe só mais uma chance na mesma busca. */
const MAX_EXPIRED_OFFERS = 2;

@Injectable()
export class DispatchService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Dispatch');
  constructor(
    @InjectQueue(DISPATCH_QUEUE) private readonly queue: Queue,
    private readonly prisma: PrismaService,
    private readonly locations: LocationService,
    private readonly geo: GeoService,
    private readonly realtime: RealtimeService,
    private readonly views: RideViews,
    private readonly state: RideStateService,
  ) {}

  /** Retoma buscas que estavam abertas quando o processo parou. */
  async onApplicationBootstrap() {
    const rides = await this.prisma.ride.findMany({ where: { status: 'SEARCHING' }, select: { id: true } });
    for (const { id } of rides) await this.enqueue(id);
  }

  async enqueue(rideId: string, delayMs = 0) {
    // O mesmo identificador por janela de tempo impede laços de busca paralelos para uma corrida.
    const slot = Math.floor((Date.now() + delayMs) / env.DISPATCH_RETRY_MS);
    await this.queue.add('dispatch', { rideId }, {
      delay: delayMs, removeOnComplete: true, removeOnFail: 100, attempts: 5, backoff: { type: 'exponential', delay: 500 },
      ...(delayMs > 0 && { jobId: `${rideId}-${slot}` }),
    });
  }

  async run(rideId: string) {
    await this.expireOffers(rideId);
    const ride = await this.prisma.ride.findUnique({
      where: { id: rideId }, include: { offers: { where: { status: { in: ['SENT', 'EXPIRED'] } } } },
    });
    if (ride?.status !== 'SEARCHING') return;
    const open = ride.offers.find((o) => o.status === 'SENT');
    if (open) return this.enqueue(rideId, Math.max(100, open.expiresAt.getTime() - Date.now() + 50));

    const elapsed = Date.now() - ride.searchingSince.getTime();
    // Uma reserva começa a procurar antes da hora e não desiste antes dela.
    const deadline = Math.max(ride.searchingSince.getTime() + env.SEARCH_TIMEOUT_S * 1000, ride.scheduledFor ? ride.scheduledFor.getTime() + RESERVATION_GRACE_MS : 0);
    if (Date.now() > deadline) {
      await this.state.exhaust(rideId);
      return;
    }
    const full = await this.views.load(rideId);
    if (await this.offerToNext(full, elapsed)) return this.enqueue(rideId, offerTtlMs + 50);
    await this.enqueue(rideId, env.DISPATCH_RETRY_MS);
  }

  private async offerToNext(ride: RideRecord, elapsedMs: number): Promise<boolean> {
    const origin = { lat: ride.originLat, lng: ride.originLng };
    const radiusM = RADIUS_STEPS.findLast((s) => elapsedMs >= s.afterMs)!.radiusM;
    const near = await this.locations.nearby(origin, radiusM, 50);
    if (near.length === 0) return false;
    const eligible = await this.prisma.driverProfile.findMany({
      where: {
        userId: { in: near.map((n) => n.id), not: ride.passengerId },
        online: true,
        status: 'APPROVED',
        user: { status: 'ACTIVE' },
        activeVehicle: { status: 'APPROVED', categories: { has: ride.categoryCode } },
        rides: { none: { status: { in: [...DRIVER_BUSY_STATUSES] } } },
        // Quem recusou ou desistiu desta corrida não a recebe de novo.
        offers: { none: { OR: [{ status: 'SENT' }, { rideId: ride.id, status: { in: ['DECLINED', 'ACCEPTED'] } }] } },
      },
      select: { userId: true, _count: { select: { offers: { where: { rideId: ride.id, status: 'EXPIRED' } } } } },
    });
    const expired = new Map(eligible.map((d) => [d.userId, d._count.offers]));
    const queue = near
      .filter((n) => (expired.get(n.id) ?? MAX_EXPIRED_OFFERS) < MAX_EXPIRED_OFFERS)
      .sort((a, b) => expired.get(a.id)! - expired.get(b.id)! || a.distanceM - b.distanceM);

    for (const candidate of queue) {
      const pickup = this.geo.estimate(candidate.location, origin);
      try {
        const offer = await this.prisma.rideOffer.create({
          data: {
            rideId: ride.id, driverId: candidate.id, pickupDistanceM: pickup.distanceM, pickupEtaS: pickup.durationS, expiresAt: new Date(Date.now() + offerTtlMs),
          },
        });
        // O passageiro pode ter cancelado entre a leitura e a criação da oferta.
        const still = await this.prisma.ride.findUnique({ where: { id: ride.id }, select: { status: true } });
        if (still?.status !== 'SEARCHING') {
          await this.prisma.rideOffer.updateMany({ where: { id: offer.id, status: 'SENT' }, data: { status: 'CANCELLED' } });
          return false;
        }
        this.realtime.toUser(candidate.id, 'offer:new', this.views.offer(offer, ride));
        return true;
      } catch (e) {
        // O motorista (ou a corrida) já tem uma oferta aberta, criada em paralelo.
        if (!isUniqueViolation(e)) throw e;
        const taken = await this.prisma.rideOffer.findFirst({ where: { rideId: ride.id, status: 'SENT' } });
        if (taken) return true;
      }
    }
    return false;
  }

  private async expireOffers(rideId: string) {
    const due = await this.prisma.rideOffer.findMany({ where: { rideId, status: 'SENT', expiresAt: { lte: new Date() } } });
    for (const o of due) {
      const { count } = await this.prisma.rideOffer.updateMany({ where: { id: o.id, status: 'SENT' }, data: { status: 'EXPIRED', respondedAt: new Date() } });
      if (count) this.realtime.toUser(o.driverId, 'offer:closed', { offerId: o.id, reason: 'EXPIRED' });
    }
  }
}

@Processor(DISPATCH_QUEUE, { concurrency: 20 })
export class DispatchProcessor extends WorkerHost {
  constructor(private readonly dispatch: DispatchService) {
    super();
  }
  async process(job: Job<{ rideId: string }>) {
    await this.dispatch.run(job.data.rideId);
  }
}
