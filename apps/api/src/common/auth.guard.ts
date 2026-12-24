import {
  type CanActivate, createParamDecorator, type ExecutionContext, Injectable, SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@carona/shared';
import type { Request } from 'express';
import { AppError, forbidden, unauthorized } from './errors.js';
import { TokenService } from '../auth/token.service.js';
import { PrismaService } from './prisma.service.js';

export interface AuthUser {
  id: string;
  roles: Role[];
  sessionId: string;
}
type AuthedRequest = Request & { user?: AuthUser };

const PUBLIC = 'auth:public';
const ROLES = 'auth:roles';
export const Public = () => SetMetadata(PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
  if (!user) throw unauthorized();
  return user;
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized();
    req.user = await this.authenticate(header.slice(7));
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles && !roles.some((r) => req.user!.roles.includes(r))) throw forbidden();
    return true;
  }

  /** Lê o estado atual da conta: bloqueio e mudança de papel valem na hora, sem esperar o token expirar. */
  async authenticate(token: string): Promise<AuthUser> {
    const claims = await this.tokens.verifyAccess(token);
    const user = await this.prisma.user.findUnique({ where: { id: claims.userId }, select: { roles: true, status: true } });
    if (!user) throw unauthorized();
    if (user.status === 'BLOCKED') throw new AppError('ACCOUNT_BLOCKED', 'Sua conta está bloqueada. Fale com o suporte.', 403);
    return { id: claims.userId, roles: user.roles, sessionId: claims.sessionId };
  }
}
