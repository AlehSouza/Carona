import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  forgotPasswordSchema, googleLoginSchema, loginSchema, phoneStartSchema, phoneVerifySchema, refreshSchema, registerSchema, resetPasswordSchema,
} from '@carona/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser, Public } from '../common/auth.guard.js';
import { env } from '../common/config.js';
import { zod } from '../common/zod.pipe.js';
import { AuthService } from './auth.service.js';
import { TokenService } from './token.service.js';

const strict = { default: { limit: env.AUTH_RATE_LIMIT_PER_MINUTE, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
  ) {}

  @Public() @Throttle(strict) @Post('register')
  register(@Body(zod(registerSchema)) body: z.infer<typeof registerSchema>) {
    return this.auth.register(body);
  }
  @Public() @Throttle(strict) @HttpCode(200) @Post('login')
  login(@Body(zod(loginSchema)) body: z.infer<typeof loginSchema>) {
    return this.auth.login(body.email, body.password);
  }
  @Public() @Throttle(strict) @HttpCode(200) @Post('phone/start')
  phoneStart(@Body(zod(phoneStartSchema)) body: z.infer<typeof phoneStartSchema>) {
    return this.auth.startPhoneLogin(body.phone);
  }
  @Public() @Throttle(strict) @HttpCode(200) @Post('phone/verify')
  phoneVerify(@Body(zod(phoneVerifySchema)) body: z.infer<typeof phoneVerifySchema>) {
    return this.auth.verifyPhoneLogin(body.phone, body.code, body.name);
  }
  @Public() @Throttle(strict) @HttpCode(200) @Post('google')
  google(@Body(zod(googleLoginSchema)) body: z.infer<typeof googleLoginSchema>) {
    return this.auth.googleLogin(body.idToken);
  }
  @Public() @Throttle(strict) @HttpCode(200) @Post('password/forgot')
  forgot(@Body(zod(forgotPasswordSchema)) body: z.infer<typeof forgotPasswordSchema>) {
    return this.auth.forgotPassword(body.email);
  }
  @Public() @Throttle(strict) @HttpCode(200) @Post('password/reset')
  reset(@Body(zod(resetPasswordSchema)) body: z.infer<typeof resetPasswordSchema>) {
    return this.auth.resetPassword(body.email, body.code, body.password);
  }
  @Public() @HttpCode(200) @Post('refresh')
  refresh(@Body(zod(refreshSchema)) body: z.infer<typeof refreshSchema>) {
    return this.auth.refresh(body.refreshToken);
  }
  @HttpCode(204) @Post('logout')
  async logout(@CurrentUser() user: AuthUser) {
    await this.tokens.revokeFamily(user.sessionId);
  }
}
