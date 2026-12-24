import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Query, Res } from '@nestjs/common';
import {
  cancelRideSchema, CATEGORY_CODES, categoryUpdateSchema, couponSchema, type CouponInput, driverStatusSchema, EMERGENCY_STATUSES, pageSchema, type PageQuery, periodSchema, reviewSchema, TICKET_STATUSES, ticketReplySchema, ticketStatusSchema, userStatusSchema, vehicleReviewSchema,
} from '@carona/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Roles } from '../common/auth.guard.js';
import { uuidParam, zod } from '../common/zod.pipe.js';
import { DriversService } from '../drivers/drivers.service.js';
import { RidesService } from '../rides/rides.service.js';
import { RoadAlertsService } from '../road-alerts/road-alerts.service.js';
import { SafetyService } from '../safety/safety.service.js';
import { SupportService } from '../support/support.service.js';
import { AdminService } from './admin.service.js';

const codeParam = zod(z.enum(CATEGORY_CODES));

@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly drivers: DriversService,
    private readonly rides: RidesService,
    private readonly support: SupportService,
    private readonly roadAlerts: RoadAlertsService,
    private readonly safety: SafetyService,
  ) {}

  @Get('overview') overview() { return this.admin.overview(); }
  @Get('live') live() { return this.admin.live(); }

  @Get('emergencies')
  emergencies(@Query(zod(pageSchema)) q: PageQuery) { return this.safety.list(EMERGENCY_STATUSES.find((s) => s === q.status), q.page, q.pageSize); }
  @HttpCode(204) @Post('emergencies/:id/resolve')
  async resolveEmergency(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(cancelRideSchema)) body: z.infer<typeof cancelRideSchema>) {
    await this.safety.resolve(user.id, id, body.reason);
  }
  @HttpCode(204) @Post('road-alerts/:id/remove')
  async removeAlert(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(cancelRideSchema)) body: z.infer<typeof cancelRideSchema>) {
    await this.roadAlerts.removeByAdmin(user.id, id, body.reason);
  }

  @Get('rides') ridesList(@Query(zod(pageSchema)) q: PageQuery) { return this.admin.rides(q); }
  @Get('rides/:id') ride(@Param('id', uuidParam) id: string) { return this.admin.ride(id); }
  @HttpCode(204) @Post('rides/:id/cancel')
  async cancel(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(cancelRideSchema)) body: z.infer<typeof cancelRideSchema>) {
    await this.rides.cancelByAdmin(user.id, id, body.reason);
  }
  @HttpCode(204) @Post('rides/:id/complete')
  async complete(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    await this.rides.complete('ADMIN', user.id, id);
  }

  @Get('passengers') passengers(@Query(zod(pageSchema)) q: PageQuery) { return this.admin.passengers(q); }
  @HttpCode(204) @Post('users/:id/status')
  async userStatus(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(userStatusSchema)) body: z.infer<typeof userStatusSchema>) {
    await this.admin.setUserStatus(user.id, id, body.status, body.reason);
  }

  @Get('drivers') driverList(@Query(zod(pageSchema)) q: PageQuery) { return this.admin.driverList(q); }
  @Get('drivers/:id') driver(@Param('id', uuidParam) id: string) { return this.admin.driver(id); }
  @HttpCode(204) @Post('drivers/:id/status')
  async driverStatus(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(driverStatusSchema)) body: z.infer<typeof driverStatusSchema>) {
    await this.drivers.setStatus(user.id, id, body.status, body.reason);
  }
  @Get('documents/:id/file')
  async file(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Res() res: Response) {
    const { body, mimeType } = await this.admin.documentFile(user.id, id);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'inline');
    res.type(mimeType).send(body);
  }
  @HttpCode(204) @Post('documents/:id/review')
  async reviewDocument(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(reviewSchema)) body: z.infer<typeof reviewSchema>) {
    await this.drivers.reviewDocument(user.id, id, body.decision, body.reason);
  }

  @Get('vehicles') vehicles(@Query(zod(pageSchema)) q: PageQuery) { return this.admin.vehicles(q); }
  @HttpCode(204) @Post('vehicles/:id/review')
  async reviewVehicle(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(vehicleReviewSchema)) body: z.infer<typeof vehicleReviewSchema>) {
    await this.drivers.reviewVehicle(user.id, id, body.decision, body.reason, body.categories);
  }

  @Get('transactions') transactions(@Query(zod(pageSchema)) q: PageQuery) { return this.admin.transactions(q); }
  @Get('finance') finance(@Query(zod(periodSchema)) q: z.infer<typeof periodSchema>) { return this.admin.finance(q.from, q.to); }
  @Get('finance.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="carona-financeiro.csv"')
  financeCsv(@Query(zod(periodSchema)) q: z.infer<typeof periodSchema>) { return this.admin.financeCsv(q.from, q.to); }

  @Get('categories') categories() { return this.admin.categories(); }
  @Put('categories/:code')
  updateCategory(@CurrentUser() user: AuthUser, @Param('code', codeParam) code: (typeof CATEGORY_CODES)[number], @Body(zod(categoryUpdateSchema)) body: z.infer<typeof categoryUpdateSchema>) {
    return this.admin.updateCategory(user.id, code, body);
  }

  @Get('coupons') coupons() { return this.admin.coupons(); }
  @Post('coupons')
  createCoupon(@CurrentUser() user: AuthUser, @Body(zod(couponSchema)) body: CouponInput) { return this.admin.saveCoupon(user.id, null, body); }
  @Put('coupons/:id')
  updateCoupon(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(couponSchema)) body: CouponInput) { return this.admin.saveCoupon(user.id, id, body); }

  @Get('tickets')
  tickets(@Query(zod(pageSchema)) q: PageQuery) { return this.support.listAll(TICKET_STATUSES.find((s) => s === q.status), q.page, q.pageSize); }
  @Get('tickets/:id') ticket(@Param('id', uuidParam) id: string) { return this.support.getAny(id); }
  @HttpCode(200) @Post('tickets/:id/messages')
  replyTicket(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(ticketReplySchema)) body: z.infer<typeof ticketReplySchema>) {
    return this.support.replyAsSupport(user.id, id, body.body);
  }
  @HttpCode(200) @Post('tickets/:id/status')
  ticketStatus(@Param('id', uuidParam) id: string, @Body(zod(ticketStatusSchema)) body: z.infer<typeof ticketStatusSchema>) { return this.support.setStatus(id, body.status); }

  @Get('audit') audit(@Query(zod(pageSchema)) q: PageQuery) { return this.admin.auditLog(q); }
}
