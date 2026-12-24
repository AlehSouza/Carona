import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { createTicketSchema, ticketReplySchema } from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser } from '../common/auth.guard.js';
import { uuidParam, zod } from '../common/zod.pipe.js';
import { SupportService } from './support.service.js';

@Controller('support/tickets')
export class SupportController {
  constructor(private readonly support: SupportService) {}
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.support.listMine(user.id);
  }
  @Post()
  create(@CurrentUser() user: AuthUser, @Body(zod(createTicketSchema)) body: z.infer<typeof createTicketSchema>) {
    return this.support.create(user.id, body);
  }
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.support.getMine(user.id, id);
  }
  @HttpCode(200) @Post(':id/messages')
  reply(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(ticketReplySchema)) body: z.infer<typeof ticketReplySchema>) {
    return this.support.replyAsUser(user.id, id, body.body);
  }
}
