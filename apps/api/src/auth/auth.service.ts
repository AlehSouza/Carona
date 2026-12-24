import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import { OAuth2Client } from 'google-auth-library';
import type { CodeSentView, SessionView } from '@carona/shared';
import { AuditService } from '../common/audit.service.js';
import { env } from '../common/config.js';
import { CryptoService } from '../common/crypto.service.js';
import { AppError, conflict } from '../common/errors.js';
import { isUniqueViolation, PrismaService } from '../common/prisma.service.js';
import type { CodePurpose, User } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { toUserView } from '../users/user.mapper.js';
import { TokenService } from './token.service.js';

const CODE_TTL_S = 600;
const CODE_RESEND_S = 30;
const CODE_MAX_ATTEMPTS = 5;
const invalidCredentials = () => new AppError('INVALID_CREDENTIALS', 'E-mail ou senha incorretos.', 401);
const invalidCode = () => new AppError('INVALID_CODE', 'Código incorreto ou expirado.', 422, { code: 'Código incorreto ou expirado.' });

@Injectable()
export class AuthService {
  private readonly google = new OAuth2Client();
  /** Hash de referência para gastar o mesmo tempo quando a conta não existe. */
  private readonly dummyHash = argon2.hash('conta-inexistente');

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly tokens: TokenService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async register(input: { name: string; email: string; password: string }): Promise<SessionView> {
    try {
      const user = await this.prisma.user.create({
        data: { name: input.name, email: input.email, passwordHash: await argon2.hash(input.password) },
      });
      return this.session(user, 'auth.register');
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError('EMAIL_TAKEN', 'Já existe uma conta com este e-mail.', 409, { email: 'Já existe uma conta com este e-mail.' });
      throw e;
    }
  }

  async login(email: string, password: string): Promise<SessionView> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const ok = await argon2.verify(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user?.passwordHash || !ok) throw invalidCredentials();
    return this.session(user, 'auth.login');
  }

  async startPhoneLogin(phone: string): Promise<CodeSentView & { newAccount: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { id: true } });
    return { ...(await this.sendCode('PHONE_LOGIN', 'sms', phone, user?.id ?? null)), newAccount: !user };
  }

  async verifyPhoneLogin(phone: string, code: string, name?: string): Promise<SessionView> {
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (!existing && !name) throw new AppError('NAME_REQUIRED', 'Informe seu nome para criar a conta.', 422, { name: 'Informe seu nome.' });
    await this.consumeCode('PHONE_LOGIN', phone, code);
    const user = existing ?? (await this.prisma.user.create({ data: { name: name!, phone } }));
    return this.session(user, 'auth.phone');
  }

  async startPhoneLink(phone: string) {
    return this.sendCode('PHONE_LOGIN', 'sms', phone, null);
  }
  async linkPhone(userId: string, phone: string, code: string) {
    await this.consumeCode('PHONE_LOGIN', phone, code);
    try {
      return toUserView(await this.prisma.user.update({ where: { id: userId }, data: { phone } }));
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('PHONE_TAKEN', 'Este celular já está em outra conta.');
      throw e;
    }
  }

  async googleLogin(idToken: string): Promise<SessionView> {
    const audience = [env.GOOGLE_CLIENT_ID_WEB, env.GOOGLE_CLIENT_ID_IOS, env.GOOGLE_CLIENT_ID_ANDROID].filter((v) => v !== undefined);
    if (audience.length === 0) throw new AppError('GOOGLE_UNAVAILABLE', 'O login com Google ainda não foi configurado.', 503);
    const payload = await this.google
      .verifyIdToken({ idToken, audience })
      .then((t) => t.getPayload())
      .catch(() => undefined);
    if (!payload?.email || !payload.email_verified) throw new AppError('GOOGLE_INVALID', 'O Google não confirmou esta conta.', 401);
    const email = payload.email.toLowerCase();

    let user = await this.prisma.user.findUnique({ where: { googleId: payload.sub } });
    if (!user) {
      const sameEmail = await this.prisma.user.findUnique({ where: { email } });
      if (sameEmail) {
        // O e-mail do cadastro nunca foi confirmado: quem o digitou pode não ser o dono.
        // Ao vincular o dono real, a senha antiga e as sessões abertas deixam de valer.
        await this.tokens.revokeAll(sameEmail.id);
        user = await this.prisma.user.update({ where: { id: sameEmail.id }, data: { googleId: payload.sub, passwordHash: null } });
      } else {
        user = await this.prisma.user.create({ data: { name: payload.name ?? email.split('@')[0]!, email, googleId: payload.sub } });
      }
    }
    return this.session(user, 'auth.google');
  }

  async refresh(refreshToken: string): Promise<SessionView> {
    const { userId, ...tokens } = await this.tokens.rotate(refreshToken);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return { ...tokens, user: toUserView(user) };
  }

  /** Responde igual para e-mails sem conta, para não revelar quem é cliente. */
  async forgotPassword(email: string): Promise<CodeSentView> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) return { sent: true, expiresInS: CODE_TTL_S };
    return this.sendCode('PASSWORD_RESET', 'email', email, user.id);
  }

  async resetPassword(email: string, code: string, password: string): Promise<SessionView> {
    await this.consumeCode('PASSWORD_RESET', email, code);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw invalidCode();
    const updated = await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(password) } });
    await this.tokens.revokeAll(user.id);
    return this.session(updated, 'auth.password_reset');
  }

  async changePassword(userId: string, sessionId: string, current: string | undefined, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash && !(await argon2.verify(user.passwordHash, current ?? ''))) {
      throw new AppError('INVALID_CREDENTIALS', 'A senha atual está incorreta.', 422, { currentPassword: 'Senha incorreta.' });
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await argon2.hash(next) } });
    await this.tokens.revokeAll(userId, sessionId);
    await this.audit.record({ actorId: userId, action: 'auth.password_change', entity: 'User', entityId: userId });
  }

  private async session(user: User, action: string): Promise<SessionView> {
    if (user.status === 'BLOCKED') throw new AppError('ACCOUNT_BLOCKED', 'Sua conta está bloqueada. Fale com o suporte.', 403);
    await this.audit.record({ actorId: user.id, action, entity: 'User', entityId: user.id });
    return { ...(await this.tokens.issue(user.id)), user: toUserView(user) };
  }

  private async sendCode(purpose: CodePurpose, channel: 'email' | 'sms', target: string, userId: string | null): Promise<CodeSentView> {
    const recent = await this.prisma.verificationCode.findFirst({
      where: { purpose, target, usedAt: null, createdAt: { gt: new Date(Date.now() - CODE_RESEND_S * 1000) } },
    });
    if (recent && !env.DEMO_MODE) throw new AppError('CODE_TOO_SOON', `Aguarde ${CODE_RESEND_S} segundos para pedir outro código.`, 429);
    const code = this.crypto.randomCode();
    await this.prisma.$transaction([
      this.prisma.verificationCode.updateMany({ where: { purpose, target, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.verificationCode.create({
        data: { purpose, target, userId, codeHash: this.crypto.fingerprint(`${target}:${code}`), expiresAt: new Date(Date.now() + CODE_TTL_S * 1000) },
      }),
    ]);
    const showInApp = await this.notifications.sendCode(channel, target, code);
    return { sent: true, expiresInS: CODE_TTL_S, ...(showInApp && { devCode: code }) };
  }

  private async consumeCode(purpose: CodePurpose, target: string, code: string) {
    const stored = await this.prisma.verificationCode.findFirst({
      where: { purpose, target, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!stored) throw invalidCode();
    // Conta a tentativa antes de comparar, de forma atômica, para o limite valer em chamadas paralelas.
    const { count } = await this.prisma.verificationCode.updateMany({
      where: { id: stored.id, usedAt: null, attempts: { lt: CODE_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0) throw new AppError('CODE_LOCKED', 'Muitas tentativas. Peça um novo código.', 429);
    if (!this.crypto.equals(stored.codeHash, this.crypto.fingerprint(`${target}:${code}`))) throw invalidCode();
    const used = await this.prisma.verificationCode.updateMany({ where: { id: stored.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count === 0) throw invalidCode();
  }
}
