import { randomUUID } from 'node:crypto';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { AuthGuard } from './common/auth.guard.js';
import { CommonModule } from './common/common.module.js';
import { env, isProduction } from './common/config.js';
import { AllExceptionsFilter } from './common/exception.filter.js';
import { MAINTENANCE_QUEUE, MaintenanceProcessor } from './common/maintenance.js';
import { SystemController } from './common/system.controller.js';
import { CouponsController } from './coupons/coupons.controller.js';
import { CouponsService } from './coupons/coupons.service.js';
import { DriversController } from './drivers/drivers.controller.js';
import { DriversService } from './drivers/drivers.service.js';
import { LocationService } from './drivers/location.service.js';
import { GeoController } from './geo/geo.controller.js';
import { GeoService } from './geo/geo.service.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { PaymentGateway, SimulatedGateway } from './payments/payment-gateway.js';
import { PaymentsController } from './payments/payments.controller.js';
import { PaymentsService } from './payments/payments.service.js';
import { RealtimeGateway } from './realtime/realtime.gateway.js';
import { RealtimeService } from './realtime/realtime.service.js';
import { DISPATCH_QUEUE, DispatchProcessor, DispatchService } from './rides/dispatch.service.js';
import { DriverRidesController } from './rides/driver-rides.controller.js';
import { RideStateService } from './rides/ride-state.service.js';
import { RideViews } from './rides/ride-views.service.js';
import { RidesController } from './rides/rides.controller.js';
import { ReservationsService } from './rides/reservations.service.js';
import { RidesService } from './rides/rides.service.js';
import { TrackingService } from './rides/tracking.service.js';
import { RoadAlertsController } from './road-alerts/road-alerts.controller.js';
import { RoadAlertsService } from './road-alerts/road-alerts.service.js';
import { SafetyController } from './safety/safety.controller.js';
import { SafetyService } from './safety/safety.service.js';
import { MediaController } from './storage/media.controller.js';
import { MediaService } from './storage/media.service.js';
import { StorageService } from './storage/storage.service.js';
import { SupportController } from './support/support.controller.js';
import { SupportService } from './support/support.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';

/** Serviços sem dependência das áreas de negócio. */
@Module({
  imports: [CommonModule],
  providers: [RealtimeService, StorageService, MediaService, NotificationsService, GeoService, LocationService],
  exports: [RealtimeService, StorageService, MediaService, NotificationsService, GeoService, LocationService],
})
export class PlatformModule {}

@Module({ imports: [PlatformModule], controllers: [AuthController, UsersController], providers: [AuthService, UsersService], exports: [AuthService] })
export class AccountsModule {}

@Module({ imports: [PlatformModule], controllers: [DriversController], providers: [DriversService], exports: [DriversService] })
export class DriversModule {}

@Module({
  imports: [PlatformModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, CouponsService, { provide: PaymentGateway, useClass: SimulatedGateway }],
  exports: [PaymentsService, CouponsService],
})
export class PaymentsModule {}

@Module({
  imports: [PlatformModule, PaymentsModule, BullModule.registerQueue({ name: DISPATCH_QUEUE })],
  controllers: [RidesController, DriverRidesController, CouponsController],
  providers: [RidesService, ReservationsService, RideStateService, RideViews, TrackingService, DispatchService, DispatchProcessor, RealtimeGateway],
  exports: [RidesService, ReservationsService, RideViews],
})
export class RidesModule {}

@Module({ imports: [PlatformModule], controllers: [SupportController], providers: [SupportService], exports: [SupportService] })
export class SupportModule {}

@Module({ imports: [PlatformModule], controllers: [RoadAlertsController], providers: [RoadAlertsService], exports: [RoadAlertsService] })
export class RoadAlertsModule {}

@Module({ imports: [PlatformModule, RidesModule], controllers: [SafetyController], providers: [SafetyService], exports: [SafetyService] })
export class SafetyModule {}

@Module({ imports: [PlatformModule, DriversModule, RidesModule, SupportModule, RoadAlertsModule, SafetyModule], controllers: [AdminController], providers: [AdminService] })
export class AdminModule {}

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: env.LOG_LEVEL,
        genReqId: (req) => (req.headers['x-request-id'] as string | undefined)?.slice(0, 64) ?? randomUUID(),
        redact: ['req.headers.authorization', 'req.headers.cookie'],
        // A URL pode conter assinatura de foto ou o endereço pesquisado: registra só o caminho.
        serializers: { req: (r: { id: string; method: string; url: string }) => ({ id: r.id, method: r.method, path: r.url.split('?')[0] }) },
        ...(!isProduction && { transport: { target: 'pino-pretty', options: { singleLine: true, ignore: 'pid,hostname' } } }),
      },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: env.RATE_LIMIT_PER_MINUTE }]),
    BullModule.forRoot({ connection: { url: env.REDIS_URL }, prefix: `${env.REDIS_PREFIX}:bull` }),
    BullModule.registerQueue({ name: MAINTENANCE_QUEUE }),
    CommonModule, PlatformModule, AccountsModule, DriversModule, PaymentsModule, RidesModule, SupportModule, RoadAlertsModule, SafetyModule, AdminModule,
  ],
  controllers: [SystemController, MediaController, GeoController],
  providers: [
    MaintenanceProcessor,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
