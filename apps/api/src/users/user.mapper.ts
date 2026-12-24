import type { UserView } from '@carona/shared';
import type { User } from '../generated/prisma/client.js';

export const ratingAvg = (u: { ratingSum: number; ratingCount: number }) =>
  u.ratingCount === 0 ? null : Math.round((u.ratingSum / u.ratingCount) * 100) / 100;

export function toUserView(u: User): UserView {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    roles: u.roles,
    status: u.status,
    ratingAvg: ratingAvg(u),
    ratingCount: u.ratingCount,
    hasPassword: u.passwordHash !== null,
    hasGoogle: u.googleId !== null,
    isDemo: u.isDemo,
    boardingCode: u.boardingCode,
    createdAt: u.createdAt.toISOString(),
  };
}
