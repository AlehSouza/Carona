import { Injectable } from '@nestjs/common';
import { canTransition, RIDE_STATUS_LABEL, RIDE_TRANSITIONS, type RideAction, type RideActor } from '@carona/shared';
import { AppError, notFound } from '../common/errors.js';
import { Prisma, PrismaService, type Tx } from '../common/prisma.service.js';
import type { Ride } from '../generated/prisma/client.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { type RideRecord, RideViews } from './ride-views.service.js';
import { TrackingService } from './tracking.service.js';

export interface TransitionInput {
  rideId: string;
  action: RideAction;
  actor: RideActor;
  actorId: string | null;
  data?: Prisma.RideUncheckedUpdateManyInput;
  note?: string;
}

/** Toda mudança de estado passa por aqui: valida a transição, grava o histórico e avisa as partes. */
@Injectable()
export class RideStateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly views: RideViews,
    private readonly tracking: TrackingService,
  ) {}

  /**
   * Compara e troca o estado em um único UPDATE. Se duas chamadas disputarem a mesma
   * corrida, só uma altera a linha. Devolve o registro anterior à mudança.
   */
  async apply(tx: Tx, input: TransitionInput): Promise<Ride> {
    const before = await tx.ride.findUnique({ where: { id: input.rideId } });
    if (!before) throw notFound('Corrida');
    const { to } = RIDE_TRANSITIONS[input.action];
    if (!canTransition(before.status, input.action, input.actor)) throw invalidState(before);
    const { count } = await tx.ride.updateMany({
      where: { id: before.id, status: before.status, driverId: before.driverId },
      data: { ...input.data, status: to },
    });
    if (count === 0) throw invalidState(before);
    await tx.rideEvent.create({
      data: { rideId: before.id, fromStatus: before.status, toStatus: to, actor: input.actor, actorId: input.actorId, note: input.note },
    });
    return before;
  }

  async exhaust(rideId: string) {
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.apply(tx, { rideId, action: 'EXHAUST', actor: 'SYSTEM', actorId: null });
        await tx.couponRedemption.deleteMany({ where: { rideId } });
      });
    } catch (e) {
      if (e instanceof AppError && e.code === 'INVALID_STATE') return;
      throw e;
    }
    await this.broadcast(rideId);
  }

  async broadcast(rideId: string): Promise<RideRecord> {
    const ride = await this.views.load(rideId);
    this.realtime.toUser(ride.passengerId, 'ride:updated', await this.views.view(ride, { kind: 'passenger', userId: ride.passengerId }));
    if (ride.driverId) {
      this.realtime.toUser(ride.driverId, 'ride:updated', await this.views.view(ride, { kind: 'driver', userId: ride.driverId }));
    }
    this.realtime.toAdmins('admin:ride', { id: ride.id });
    if (['COMPLETED', 'CANCELLED', 'NO_DRIVERS'].includes(ride.status)) await this.tracking.clear(ride.id);
    return ride;
  }
}

function invalidState(ride: Ride) {
  return new AppError('INVALID_STATE', `Esta ação não vale mais. Situação atual: ${RIDE_STATUS_LABEL[ride.status].toLowerCase()}.`, 409);
}
