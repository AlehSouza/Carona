import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { env } from '../common/config.js';
import { CryptoService } from '../common/crypto.service.js';
import { AppError, unauthorized } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';

const ACCESS_TTL = '15m';
const REFRESH_TTL_MS = 30 * 86_400_000;
/** Resposta perdida na rede: o cliente repete o mesmo token logo em seguida, sem ser roubo. */
const REUSE_GRACE_MS = 30_000;

@Injectable()
export class TokenService {
  private readonly secret = new TextEncoder().encode(env.JWT_SECRET);
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  async issue(userId: string, familyId: string = randomUUID()) {
    const refreshToken = this.crypto.randomToken();
    await this.prisma.refreshToken.create({
      data: { userId, familyId, tokenHash: this.crypto.sha256(refreshToken), expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
    });
    const accessToken = await new SignJWT({ sid: familyId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer('carona')
      .setIssuedAt()
      .setExpirationTime(ACCESS_TTL)
      .sign(this.secret);
    return { accessToken, refreshToken };
  }

  async rotate(refreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.crypto.sha256(refreshToken) },
      include: { user: { select: { status: true } } },
    });
    const expired = () => new AppError('SESSION_EXPIRED', 'Sua sessão expirou. Entre de novo.', 401);
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) throw expired();
    if (stored.user.status === 'BLOCKED') throw new AppError('ACCOUNT_BLOCKED', 'Sua conta está bloqueada. Fale com o suporte.', 403);
    if (stored.usedAt && Date.now() - stored.usedAt.getTime() > REUSE_GRACE_MS) {
      await this.revokeFamily(stored.familyId);
      throw expired();
    }
    if (!stored.usedAt) await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { usedAt: new Date() } });
    return { userId: stored.userId, ...(await this.issue(stored.userId, stored.familyId)) };
  }

  async verifyAccess(token: string): Promise<{ userId: string; sessionId: string }> {
    try {
      const { payload } = await jwtVerify(token, this.secret, { issuer: 'carona', algorithms: ['HS256'] });
      return { userId: payload.sub!, sessionId: String(payload['sid']) };
    } catch {
      throw unauthorized('Sua sessão expirou. Entre de novo.');
    }
  }

  async revokeFamily(familyId: string) {
    await this.prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  async revokeAll(userId: string, exceptFamilyId?: string) {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null, ...(exceptFamilyId && { familyId: { not: exceptFamilyId } }) },
      data: { revokedAt: new Date() },
    });
  }
}
