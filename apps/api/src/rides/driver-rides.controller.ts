import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { cancelRideSchema, pageSchema, type PageQuery, startRideSchema } from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser, Roles } from '../common/auth.guard.js';
import { uuidParam, zod } from '../common/zod.pipe.js';
import { RidesService } from './rides.service.js';

@Roles('DRIVER')
@Controller('driver')
export class DriverRidesController {
  constructor(private readonly rides: RidesService) {}

  /** O que a tela inicial precisa para se recompor depois de abrir o app ou perder a conexão. */
  @Get('current')
  async current(@CurrentUser() user: AuthUser) {
    const [ride, offer] = await Promise.all([this.rides.activeForDriver(user.id), this.rides.currentOffer(user.id)]);
    return { ride, offer };
  }
  @HttpCode(200) @Post('offers/:id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.rides.acceptOffer(user.id, id);
  }
  @HttpCode(204) @Post('offers/:id/decline')
  async decline(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    await this.rides.declineOffer(user.id, id);
  }
  @Get('rides')
  history(@CurrentUser() user: AuthUser, @Query(zod(pageSchema)) q: PageQuery) {
    return this.rides.history({ kind: 'driver', userId: user.id }, q.page, q.pageSize);
  }
  @Get('rides/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.rides.getForDriver(user.id, id);
  }
  @HttpCode(200) @Post('rides/:id/arrive')
  arrive(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.rides.arrive(user.id, id);
  }
  @HttpCode(200) @Post('rides/:id/start')
  start(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(startRideSchema)) body: z.infer<typeof startRideSchema>) {
    return this.rides.start(user.id, id, body.code);
  }
  @HttpCode(200) @Post('rides/:id/complete')
  async complete(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    await this.rides.complete('DRIVER', user.id, id);
    return this.rides.getForDriver(user.id, id);
  }
  @HttpCode(204) @Post('rides/:id/release')
  async release(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(cancelRideSchema)) body: z.infer<typeof cancelRideSchema>) {
    await this.rides.release(user.id, id, body.reason);
  }
}
