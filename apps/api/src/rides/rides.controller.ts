import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  cancelRideSchema, createReservationSchema, createRideSchema, idempotencyKeySchema, messageSchema, pageSchema, type PageQuery, quoteSchema, ratingSchema, retryPaymentSchema,
} from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser } from '../common/auth.guard.js';
import { pointQuery, uuidParam, zod } from '../common/zod.pipe.js';
import { ReservationsService } from './reservations.service.js';
import { RidesService } from './rides.service.js';

@Controller()
export class RidesController {
  constructor(
    private readonly rides: RidesService,
    private readonly reservations: ReservationsService,
  ) {}

  @Get('drivers/nearby')
  nearby(@CurrentUser() user: AuthUser, @Query(zod(pointQuery)) q: z.infer<typeof pointQuery>) {
    return this.rides.nearbyDrivers(q, user.id);
  }
  @Get('categories')
  categories() {
    return this.rides.categories();
  }
  @HttpCode(200) @Post('rides/quote')
  quote(@CurrentUser() user: AuthUser, @Body(zod(quoteSchema)) body: z.infer<typeof quoteSchema>) {
    return this.rides.quote(user.id, body.origin, body.destination);
  }
  @Post('rides')
  create(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') key: string,
    @Body(zod(createRideSchema)) body: z.infer<typeof createRideSchema>,
  ) {
    return this.rides.create(user.id, zod(idempotencyKeySchema).transform(key), body);
  }
  @Get('rides/active')
  async active(@CurrentUser() user: AuthUser) {
    return { ride: await this.rides.activeForPassenger(user.id) };
  }
  @Get('rides')
  history(@CurrentUser() user: AuthUser, @Query(zod(pageSchema)) q: PageQuery) {
    return this.rides.history({ kind: 'passenger', userId: user.id }, q.page, q.pageSize);
  }
  @Post('reservations')
  reserve(@CurrentUser() user: AuthUser, @Headers('idempotency-key') key: string, @Body(zod(createReservationSchema)) body: z.infer<typeof createReservationSchema>) {
    return this.reservations.create(user.id, zod(idempotencyKeySchema).transform(key), body);
  }
  @Get('reservations')
  reserved(@CurrentUser() user: AuthUser) {
    return this.reservations.list(user.id);
  }
  @HttpCode(200) @Post('reservations/:id/cancel')
  cancelReservation(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.reservations.cancel(user.id, id);
  }
  @Get('rides/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.rides.getForPassenger(user.id, id);
  }
  @HttpCode(200) @Post('rides/:id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(cancelRideSchema)) body: z.infer<typeof cancelRideSchema>) {
    return this.rides.cancelByPassenger(user.id, id, body.reason);
  }
  @HttpCode(200) @Post('rides/:id/payment/retry')
  retry(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(retryPaymentSchema)) body: z.infer<typeof retryPaymentSchema>) {
    return this.rides.retryPayment(user.id, id, body.paymentMethodId);
  }
  // Chat e avaliação valem para os dois lados da corrida.
  @Get('rides/:id/messages')
  messages(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.rides.messages(user.id, id);
  }
  @Post('rides/:id/messages')
  send(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(messageSchema)) body: z.infer<typeof messageSchema>) {
    return this.rides.sendMessage(user.id, id, body.body, body.clientId);
  }
  @HttpCode(204) @Post('rides/:id/rating')
  async rate(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(ratingSchema)) body: z.infer<typeof ratingSchema>) {
    await this.rides.rate(user.id, id, body);
  }
}
