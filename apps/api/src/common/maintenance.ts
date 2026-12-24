import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { DriversService } from '../drivers/drivers.service.js';
import { RoadAlertsService } from '../road-alerts/road-alerts.service.js';
import { ReservationsService } from '../rides/reservations.service.js';
import { PaymentsService } from '../payments/payments.service.js';

export const MAINTENANCE_QUEUE = 'maintenance';

/** Rotina de um minuto. O agendador fica no Redis: com várias instâncias, só uma executa cada rodada. */
@Processor(MAINTENANCE_QUEUE)
export class MaintenanceProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(MAINTENANCE_QUEUE) private readonly queue: Queue,
    private readonly reservations: ReservationsService,
    private readonly drivers: DriversService,
    private readonly payments: PaymentsService,
    private readonly roadAlerts: RoadAlertsService,
  ) {
    super();
  }
  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler('sweep', { every: 60_000 }, { name: 'sweep', opts: { removeOnComplete: true, removeOnFail: 50 } });
  }
  async process() {
    await this.reservations.startDue();
    await this.drivers.sweepStale();
    await this.payments.recoverPending();
    await this.roadAlerts.forgetOld();
  }
}
