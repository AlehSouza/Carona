import { Injectable } from '@nestjs/common';
import {
  distanceMeters, type LatLng, type OfferView, type PersonView, type PlaceView, type RideView, splitFare, type TrackingView,
} from '@carona/shared';
import { env } from '../common/config.js';
import { Prisma, PrismaService } from '../common/prisma.service.js';
import { LocationService } from '../drivers/location.service.js';
import { paymentMethodLabel } from '../payments/payment-method.mapper.js';
import { MediaService } from '../storage/media.service.js';
import { ratingAvg } from '../users/user.mapper.js';
import { TrackingService } from './tracking.service.js';

export const FREE_CANCEL_MS = 2 * 60_000;

const person = { select: { id: true, name: true, phone: true, ratingSum: true, ratingCount: true } } as const;
export const rideInclude = {
  passenger: person,
  driver: {
    include: {
      user: person,
      _count: { select: { rides: { where: { status: 'COMPLETED' } } } },
      documents: { where: { type: 'PROFILE_PHOTO', status: 'APPROVED', supersededAt: null }, select: { id: true }, take: 1 },
    },
  },
  vehicle: true,
  category: { select: { code: true, name: true } },
  paymentMethod: true,
  payment: { include: { paymentMethod: true } },
  ratings: { select: { fromUserId: true, stars: true } },
} satisfies Prisma.RideInclude;
export type RideRecord = Prisma.RideGetPayload<{ include: typeof rideInclude }>;

export type Viewer = { kind: 'passenger' | 'driver'; userId: string } | { kind: 'admin' };

const iso = (d: Date | null) => d?.toISOString() ?? null;
export const rideCode = (n: number) => `C${String(n).padStart(6, '0')}`;

@Injectable()
export class RideViews {
  constructor(
    private readonly prisma: PrismaService,
    private readonly locations: LocationService,
    private readonly tracking: TrackingService,
    private readonly media: MediaService,
  ) {}

  async load(rideId: string): Promise<RideRecord> {
    return this.prisma.ride.findUniqueOrThrow({ where: { id: rideId }, include: rideInclude });
  }

  async view(ride: RideRecord, viewer: Viewer): Promise<RideView> {
    const active = ride.status === 'ACCEPTED' || ride.status === 'ARRIVED' || ride.status === 'IN_PROGRESS';
    const waiting = ride.status === 'ACCEPTED' || ride.status === 'ARRIVED';
    const split = splitFare(ride.fareCents, ride.discountCents, ride.commissionBps);
    const cancelled = ride.status === 'CANCELLED';
    const totalCents = cancelled ? ride.cancellationFeeCents : split.chargeCents;
    const other = viewer.kind === 'passenger' ? ride.driver?.user : viewer.kind === 'driver' ? ride.passenger : null;
    let tracking: TrackingView | null = null;
    if (active && ride.driverId) {
      const loc = await this.locations.get(ride.driverId);
      if (loc) tracking = await this.tracking.compute(ride, loc);
    }
    return {
      id: ride.id,
      code: rideCode(ride.number),
      status: ride.status,
      category: ride.category,
      ...this.places(ride),
      distanceM: ride.distanceM,
      durationS: ride.durationS,
      polyline: ride.polyline,
      fareCents: ride.fareCents,
      discountCents: ride.discountCents,
      cancellationFeeCents: ride.cancellationFeeCents,
      totalCents,
      ...(viewer.kind !== 'passenger' && {
        driverEarningCents: cancelled ? ride.cancellationFeeCents : split.driverEarningCents,
        commissionCents: cancelled ? 0 : split.commissionCents,
      }),
      paymentMethod: { type: ride.paymentMethod.type, label: paymentMethodLabel(ride.paymentMethod) },
      payment: ride.payment && {
        status: ride.payment.status,
        amountCents: ride.payment.amountCents,
        methodType: ride.payment.paymentMethod.type,
        methodLabel: paymentMethodLabel(ride.payment.paymentMethod),
        simulated: ride.payment.provider === 'simulated',
        failureReason: ride.payment.failureReason,
      },
      passenger: this.person(ride.passenger),
      driver: ride.driver && {
        ...this.person(ride.driver.user),
        completedRides: ride.driver._count.rides,
        photoUrl: ride.driver.documents[0] ? this.media.photoUrl(ride.driver.documents[0].id) : null,
      },
      vehicle: ride.vehicle && {
        id: ride.vehicle.id, type: ride.vehicle.type, make: ride.vehicle.make, model: ride.vehicle.model, year: ride.vehicle.year, color: ride.vehicle.color, plate: ride.vehicle.plate,
      },
      tracking,
      myRating: viewer.kind === 'admin' ? null : (ride.ratings.find((r) => r.fromUserId === viewer.userId)?.stars ?? null),
      cancelReason: ride.cancelReason,
      cancelledBy: ride.cancelledBy,
      contactPhone: active ? (other?.phone ?? null) : null,
      freeCancelUntil: ride.status === 'ACCEPTED' && ride.acceptedAt ? new Date(ride.acceptedAt.getTime() + FREE_CANCEL_MS).toISOString() : null,
      boardingCode: viewer.kind === 'passenger' && waiting ? ride.boardingCode : null,
      needsBoardingCode: waiting && ride.boardingCode !== null,
      scheduledFor: iso(ride.scheduledFor),
      requestedAt: ride.requestedAt.toISOString(),
      acceptedAt: iso(ride.acceptedAt),
      arrivedAt: iso(ride.arrivedAt),
      startedAt: iso(ride.startedAt),
      completedAt: iso(ride.completedAt),
      cancelledAt: iso(ride.cancelledAt),
    };
  }

  offer(offer: { id: string; expiresAt: Date; pickupDistanceM: number; pickupEtaS: number }, ride: RideRecord): OfferView {
    return {
      id: offer.id,
      rideId: ride.id,
      expiresAt: offer.expiresAt.toISOString(),
      scheduledFor: ride.scheduledFor?.toISOString() ?? null,
      category: ride.category,
      ...this.places(ride),
      distanceM: ride.distanceM,
      durationS: ride.durationS,
      polyline: ride.polyline,
      pickupDistanceM: offer.pickupDistanceM,
      pickupEtaS: offer.pickupEtaS,
      fareCents: ride.fareCents,
      earningCents: splitFare(ride.fareCents, ride.discountCents, ride.commissionBps).driverEarningCents,
      paymentType: ride.paymentMethod.type,
      passenger: this.person(ride.passenger),
    };
  }

  private places(r: RideRecord): { origin: PlaceView; destination: PlaceView } {
    return {
      origin: { lat: r.originLat, lng: r.originLng, label: r.originLabel, address: r.originAddress },
      destination: { lat: r.destLat, lng: r.destLng, label: r.destLabel, address: r.destAddress },
    };
  }
  private person(u: { id: string; name: string; ratingSum: number; ratingCount: number }): PersonView {
    return { id: u.id, name: u.name, ratingAvg: ratingAvg(u), ratingCount: u.ratingCount };
  }
}

export const MAX_ARRIVAL_DISTANCE_M = 300;
export const isNear = (a: LatLng, b: LatLng) => distanceMeters(a, b) <= MAX_ARRIVAL_DISTANCE_M;
export const offerTtlMs = env.OFFER_TIMEOUT_S * 1000;
