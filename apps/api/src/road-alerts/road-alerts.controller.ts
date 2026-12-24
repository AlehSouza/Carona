import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { roadAlertSchema, roadAlertVoteSchema } from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser, Roles } from '../common/auth.guard.js';
import { pointQuery, uuidParam, zod } from '../common/zod.pipe.js';
import { RoadAlertsService } from './road-alerts.service.js';

@Controller('road-alerts')
export class RoadAlertsController {
  constructor(private readonly alerts: RoadAlertsService) {}
  @Get()
  nearby(@CurrentUser() user: AuthUser, @Query(zod(pointQuery)) q: z.infer<typeof pointQuery>) {
    return this.alerts.nearby(user.id, q);
  }
  @Roles('DRIVER') @HttpCode(200) @Post()
  report(@CurrentUser() user: AuthUser, @Body(zod(roadAlertSchema)) body: z.infer<typeof roadAlertSchema>) {
    return this.alerts.report(user.id, body.type);
  }
  @Roles('DRIVER') @HttpCode(200) @Post(':id/vote')
  vote(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string, @Body(zod(roadAlertVoteSchema)) body: z.infer<typeof roadAlertVoteSchema>) {
    return this.alerts.vote(user.id, id, body.present);
  }
}
