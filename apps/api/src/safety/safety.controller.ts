import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Put } from '@nestjs/common';
import { emergencySchema, safetySettingsSchema, trustedContactSchema } from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser, Public } from '../common/auth.guard.js';
import { uuidParam, zod } from '../common/zod.pipe.js';
import { SafetyService } from './safety.service.js';

@Controller()
export class SafetyController {
  constructor(private readonly safety: SafetyService) {}
  @Get('me/contacts')
  contacts(@CurrentUser() user: AuthUser) {
    return this.safety.contacts(user.id);
  }
  @HttpCode(200) @Post('me/contacts')
  add(@CurrentUser() user: AuthUser, @Body(zod(trustedContactSchema)) body: z.infer<typeof trustedContactSchema>) {
    return this.safety.addContact(user.id, body);
  }
  @Delete('me/contacts/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.safety.removeContact(user.id, id);
  }
  @Put('me/safety')
  settings(@CurrentUser() user: AuthUser, @Body(zod(safetySettingsSchema)) body: z.infer<typeof safetySettingsSchema>) {
    return this.safety.settings(user.id, body.boardingCode);
  }
  @HttpCode(200) @Post('rides/:id/share')
  share(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    return this.safety.share(user.id, id);
  }
  @HttpCode(204) @Delete('rides/:id/share')
  async stop(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    await this.safety.stopSharing(user.id, id);
  }
  @Public() @Header('Cache-Control', 'no-store') @Get('shared/:token')
  shared(@Param('token') token: string) {
    return this.safety.shared(token);
  }
  @HttpCode(200) @Post('emergencies')
  raise(@CurrentUser() user: AuthUser, @Body(zod(emergencySchema)) body: z.infer<typeof emergencySchema>) {
    return this.safety.raise(user.id, body);
  }
  @HttpCode(204) @Post('emergencies/:id/cancel')
  async cancel(@CurrentUser() user: AuthUser, @Param('id', uuidParam) id: string) {
    await this.safety.cancel(user.id, id);
  }
}
