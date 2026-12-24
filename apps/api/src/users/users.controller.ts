import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { changePasswordSchema, otpSchema, phoneSchema, phoneStartSchema, updateProfileSchema } from '@carona/shared';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import { type AuthUser, CurrentUser } from '../common/auth.guard.js';
import { env } from '../common/config.js';
import { zod } from '../common/zod.pipe.js';
import { UsersService } from './users.service.js';

const strict = { default: { limit: env.AUTH_RATE_LIMIT_PER_MINUTE, ttl: 60_000 } };
const linkPhoneSchema = z.object({ phone: phoneSchema, code: otpSchema });

@Controller('me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
  ) {}
  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.users.get(user.id);
  }
  @Patch()
  update(@CurrentUser() user: AuthUser, @Body(zod(updateProfileSchema)) body: z.infer<typeof updateProfileSchema>) {
    return this.users.update(user.id, body);
  }
  @Throttle(strict) @HttpCode(204) @Post('password')
  async password(@CurrentUser() user: AuthUser, @Body(zod(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>) {
    await this.auth.changePassword(user.id, user.sessionId, body.currentPassword, body.newPassword);
  }
  @Throttle(strict) @HttpCode(200) @Post('phone/start')
  phoneStart(@Body(zod(phoneStartSchema)) body: z.infer<typeof phoneStartSchema>) {
    return this.auth.startPhoneLink(body.phone);
  }
  @Throttle(strict) @HttpCode(200) @Post('phone/verify')
  phoneVerify(@CurrentUser() user: AuthUser, @Body(zod(linkPhoneSchema)) body: z.infer<typeof linkPhoneSchema>) {
    return this.auth.linkPhone(user.id, body.phone, body.code);
  }
  @HttpCode(204) @Delete()
  async remove(@CurrentUser() user: AuthUser) {
    await this.users.anonymize(user.id);
  }
}
