import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { addPaymentMethodSchema } from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser } from '../common/auth.guard.js';
import { uuidParam, zod } from '../common/zod.pipe.js';
import { PaymentsService } from './payments.service.js';

@Controller('payment-methods')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.payments.list(user.id);
  }
  @Post()
  add(@CurrentUser() user: AuthUser, @Body(zod(addPaymentMethodSchema)) body: z.infer<typeof addPaymentMethodSchema>) {
    return this.payments.add(user.id, body);
  }
  @HttpCode(204) @Post(':id/default')
  async setDefault(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    await this.payments.setDefault(user.id, id);
  }
  @HttpCode(204) @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    await this.payments.remove(user.id, id);
  }
}
