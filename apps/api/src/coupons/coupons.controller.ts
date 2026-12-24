import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { validateCouponSchema } from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser } from '../common/auth.guard.js';
import { zod } from '../common/zod.pipe.js';
import { RidesService } from '../rides/rides.service.js';
import { CouponsService } from './coupons.service.js';

@Controller('coupons')
export class CouponsController {
  constructor(
    private readonly coupons: CouponsService,
    private readonly rides: RidesService,
  ) {}
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.coupons.available(user.id);
  }
  @HttpCode(200) @Post('check')
  async check(@CurrentUser() user: AuthUser, @Body(zod(validateCouponSchema)) body: z.infer<typeof validateCouponSchema>) {
    const quote = body.quoteId ? await this.rides.getQuote(user.id, body.quoteId) : null;
    const fare = quote?.options.find((o) => o.code === body.categoryCode)?.fareCents ?? null;
    return this.coupons.check(user.id, body.code, fare);
  }
}
