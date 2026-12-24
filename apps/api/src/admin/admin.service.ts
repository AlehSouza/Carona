import { Injectable } from '@nestjs/common';
import {
  ACTIVE_RIDE_STATUSES, type AdminDailyPoint, type AdminFinanceView, type AdminLiveView, type AdminOverviewView, type CategoryCode, type CouponInput, DRIVER_BUSY_STATUSES,
  type PageQuery, type PaymentMethodType, RIDE_STATUSES, TRANSACTION_TYPES, DRIVER_STATUSES, REVIEW_STATUSES,
} from '@carona/shared';
import { AuditService } from '../common/audit.service.js';
import { env } from '../common/config.js';
import { AppError, conflict, notFound } from '../common/errors.js';
import { isUniqueViolation, Prisma, PrismaService } from '../common/prisma.service.js';
import { spDate, spDayStart } from '../common/time.js';
import { LocationService } from '../drivers/location.service.js';
import { DriversService, toVehicleView } from '../drivers/drivers.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RoadAlertsService } from '../road-alerts/road-alerts.service.js';
import { rideCode, rideInclude, RideViews } from '../rides/ride-views.service.js';
import { StorageService } from '../storage/storage.service.js';
import { toUserView } from '../users/user.mapper.js';
import { TokenService } from '../auth/token.service.js';

const DAY = 86_400_000;
const pick = <T extends string>(list: readonly T[], value?: string) => list.find((v) => v === value);

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly locations: LocationService,
    private readonly drivers: DriversService,
    private readonly views: RideViews,
    private readonly storage: StorageService,
    private readonly realtime: RealtimeService,
    private readonly tokens: TokenService,
    private readonly roadAlerts: RoadAlertsService,
  ) {}

  // ---------- Indicadores ----------
  async overview(): Promise<AdminOverviewView> {
    const today = spDayStart(spDate(new Date()));
    const from = new Date(today.getTime() - 13 * DAY);
    const to = new Date(today.getTime() + DAY);
    const p = this.prisma;
    const [passengers, drivers, driversOnline, driversPending, ridesActive, ridesCompleted, ridesCompletedToday, ridesCancelled, openTickets, totals, daily, byCategory] = await Promise.all([
      p.user.count({ where: { roles: { has: 'PASSENGER' }, driver: null } }),
      p.driverProfile.count({ where: { status: 'APPROVED' } }),
      p.driverProfile.count({ where: { online: true } }),
      p.driverProfile.count({ where: { status: 'IN_REVIEW' } }),
      p.ride.count({ where: { status: { in: [...ACTIVE_RIDE_STATUSES] } } }),
      p.ride.count({ where: { status: 'COMPLETED' } }),
      p.ride.count({ where: { status: 'COMPLETED', completedAt: { gte: today } } }),
      p.ride.count({ where: { status: 'CANCELLED' } }),
      p.supportTicket.count({ where: { status: { not: 'RESOLVED' } } }),
      this.totals(new Date(0), to),
      this.daily(from, to),
      this.byCategory(from, to),
    ]);
    return {
      passengers, drivers, driversOnline, driversPending, ridesActive, ridesCompleted, ridesCompletedToday, ridesCancelled, openTickets, grossCents: totals.gross, commissionCents: totals.commission, daily, byCategory,
    };
  }

  async finance(fromDate: string, toDate: string): Promise<AdminFinanceView> {
    const from = spDayStart(fromDate);
    const to = new Date(spDayStart(toDate).getTime() + DAY);
    const [totals, daily, byCategory, byMethod, fees, failedPayments] = await Promise.all([
      this.totals(from, to), this.daily(from, to), this.byCategory(from, to),
      this.prisma.$queryRaw<{ type: PaymentMethodType; rides: number; amount: number }[]>`
        SELECT m.type::text AS type, count(*)::int AS rides, coalesce(sum(p."amountCents"), 0)::float8 AS amount
        FROM "Payment" p JOIN "PaymentMethod" m ON m.id = p."paymentMethodId"
        WHERE p.status = 'PAID' AND p."paidAt" >= ${from} AND p."paidAt" < ${to} GROUP BY m.type ORDER BY amount DESC`,
      this.prisma.ride.aggregate({ _sum: { cancellationFeeCents: true }, where: { cancelledAt: { gte: from, lt: to } } }),
      this.prisma.payment.count({ where: { status: 'FAILED', createdAt: { gte: from, lt: to } } }),
    ]);
    return {
      from: fromDate, to: toDate, rides: totals.rides, grossCents: totals.gross, discountCents: totals.discount, commissionCents: totals.commission, driverCents: totals.gross - totals.commission,
      cancellationFeeCents: fees._sum.cancellationFeeCents ?? 0, netCents: totals.commission - totals.discount, failedPayments, daily,
      byMethod: byMethod.map((m) => ({ type: m.type, rides: m.rides, amountCents: m.amount })), byCategory,
    };
  }

  async financeCsv(fromDate: string, toDate: string): Promise<string> {
    const rides = await this.prisma.ride.findMany({
      where: { completedAt: { gte: spDayStart(fromDate), lt: new Date(spDayStart(toDate).getTime() + DAY) } }, include: rideInclude, orderBy: { completedAt: 'asc' }, take: 50_000,
    });
    const money = (c: number) => (c / 100).toFixed(2).replace('.', ',');
    const rows = [['Corrida', 'Data', 'Categoria', 'Tarifa', 'Desconto', 'Cobrado', 'Comissão', 'Motorista', 'Pagamento', 'Situação']];
    for (const r of rides) {
      const commission = Math.round((r.fareCents * r.commissionBps) / 10_000);
      rows.push([
        rideCode(r.number), spDate(r.completedAt!), r.category.name, money(r.fareCents), money(r.discountCents), money(r.fareCents - r.discountCents), money(commission), money(r.fareCents - commission),
        r.paymentMethod.type, r.payment?.status ?? '',
      ]);
    }
    // Aspas em tudo e apóstrofo em valores que uma planilha leria como fórmula.
    const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    return `\uFEFF${rows.map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
  }

  private async totals(from: Date, to: Date) {
    const [t] = await this.prisma.$queryRaw<{ rides: number; gross: number; discount: number; commission: number }[]>`
      SELECT count(*)::int AS rides, coalesce(sum("fareCents"), 0)::float8 AS gross, coalesce(sum("discountCents"), 0)::float8 AS discount,
             coalesce(sum(round("fareCents" * "commissionBps" / 10000.0)), 0)::float8 AS commission
      FROM "Ride" WHERE status = 'COMPLETED' AND "completedAt" >= ${from} AND "completedAt" < ${to}`;
    return t!;
  }

  private async daily(from: Date, to: Date): Promise<AdminDailyPoint[]> {
    const rows = await this.prisma.$queryRaw<{ date: string; rides: number; cancelled: number; gross: number; commission: number }[]>`
      SELECT to_char(coalesce("completedAt", "cancelledAt") - interval '3 hours', 'YYYY-MM-DD') AS date,
             (count(*) FILTER (WHERE status = 'COMPLETED'))::int AS rides, (count(*) FILTER (WHERE status = 'CANCELLED'))::int AS cancelled,
             coalesce(sum("fareCents") FILTER (WHERE status = 'COMPLETED'), 0)::float8 AS gross,
             coalesce(sum(round("fareCents" * "commissionBps" / 10000.0)) FILTER (WHERE status = 'COMPLETED'), 0)::float8 AS commission
      FROM "Ride" WHERE coalesce("completedAt", "cancelledAt") >= ${from} AND coalesce("completedAt", "cancelledAt") < ${to} GROUP BY 1`;
    const byDate = new Map(rows.map((r) => [r.date, r]));
    const points: AdminDailyPoint[] = [];
    for (let t = from.getTime(); t < to.getTime(); t += DAY) {
      const date = spDate(new Date(t));
      const r = byDate.get(date);
      points.push({ date, rides: r?.rides ?? 0, cancelled: r?.cancelled ?? 0, grossCents: r?.gross ?? 0, commissionCents: r?.commission ?? 0 });
    }
    return points;
  }

  private async byCategory(from: Date, to: Date) {
    const rows = await this.prisma.$queryRaw<{ code: CategoryCode; name: string; rides: number; gross: number }[]>`
      SELECT c.code::text AS code, c.name, count(r.id)::int AS rides, coalesce(sum(r."fareCents"), 0)::float8 AS gross
      FROM "RideCategory" c LEFT JOIN "Ride" r ON r."categoryCode" = c.code AND r.status = 'COMPLETED' AND r."completedAt" >= ${from} AND r."completedAt" < ${to}
      GROUP BY c.code, c.name, c."sortOrder" ORDER BY c."sortOrder"`;
    return rows.map((r) => ({ code: r.code, name: r.name, rides: r.rides, grossCents: r.gross }));
  }

  // ---------- Corridas ----------
  async live(): Promise<AdminLiveView> {
    const [rides, drivers] = await Promise.all([
      this.prisma.ride.findMany({ where: { status: { in: [...ACTIVE_RIDE_STATUSES] } }, include: rideInclude, orderBy: { requestedAt: 'desc' }, take: 200 }),
      this.prisma.driverProfile.findMany({
        where: { OR: [{ online: true }, { rides: { some: { status: { in: [...DRIVER_BUSY_STATUSES] } } } }] },
        select: { userId: true, user: { select: { name: true } }, _count: { select: { rides: { where: { status: { in: [...DRIVER_BUSY_STATUSES] } } } } } },
      }),
    ]);
    const locations = await this.locations.getMany(drivers.map((d) => d.userId));
    return {
      alerts: await this.roadAlerts.live(),
      alertReportsNeeded: env.ROAD_ALERT_MIN_REPORTS,
      rides: await Promise.all(rides.map((r) => this.views.view(r, { kind: 'admin' }))),
      drivers: drivers.flatMap((d) => {
        const l = locations.get(d.userId);
        return l ? [{ id: d.userId, name: d.user.name, position: { lat: l.lat, lng: l.lng }, heading: l.heading, busy: d._count.rides > 0 }] : [];
      }),
    };
  }

  async rides(q: PageQuery) {
    const status = pick(RIDE_STATUSES, q.status);
    const number = q.q && /^c?\d+$/i.test(q.q) ? Number(q.q.replace(/\D/g, '')) : null;
    const where: Prisma.RideWhereInput = {
      ...(status && { status }),
      ...(q.q && {
        OR: [
          ...(number !== null && number < 2 ** 31 ? [{ number }] : []), { passenger: { name: { contains: q.q, mode: 'insensitive' as const } } }, { driver: { user: { name: { contains: q.q, mode: 'insensitive' as const } } } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([this.prisma.ride.findMany({ where, include: rideInclude, orderBy: { requestedAt: 'desc' }, ...paging(q) }), this.prisma.ride.count({ where })]);
    return { items: await Promise.all(rows.map((r) => this.views.view(r, { kind: 'admin' }))), total, page: q.page, pageSize: q.pageSize };
  }

  async ride(id: string) {
    const ride = await this.prisma.ride.findUnique({ where: { id }, include: rideInclude });
    if (!ride) throw notFound('Corrida');
    const [events, offers] = await Promise.all([
      this.prisma.rideEvent.findMany({ where: { rideId: id }, orderBy: { createdAt: 'asc' } }),
      this.prisma.rideOffer.findMany({ where: { rideId: id }, orderBy: { sentAt: 'asc' }, include: { driver: { select: { user: { select: { name: true } } } } } }),
    ]);
    return {
      ride: await this.views.view(ride, { kind: 'admin' }),
      events: events.map((e) => ({ id: e.id, from: e.fromStatus, to: e.toStatus, actor: e.actor, note: e.note, createdAt: e.createdAt.toISOString() })),
      offers: offers.map((o) => ({ id: o.id, driver: o.driver.user.name, status: o.status, pickupDistanceM: o.pickupDistanceM, sentAt: o.sentAt.toISOString() })),
    };
  }

  // ---------- Pessoas ----------
  async passengers(q: PageQuery) {
    const where: Prisma.UserWhereInput = {
      driver: null, NOT: { roles: { has: 'ADMIN' } }, ...((q.status === 'ACTIVE' || q.status === 'BLOCKED') && { status: q.status }), ...search(q.q),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, include: { _count: { select: { ridesAsPassenger: { where: { status: 'COMPLETED' } } } } }, ...paging(q) }), this.prisma.user.count({ where }),
    ]);
    return { items: rows.map((u) => ({ ...toUserView(u), rides: u._count.ridesAsPassenger })), total, page: q.page, pageSize: q.pageSize };
  }

  async setUserStatus(adminId: string, userId: string, status: 'ACTIVE' | 'BLOCKED', reason?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw notFound('Usuário');
    if (user.roles.includes('ADMIN')) throw conflict('ADMIN_USER', 'Contas de administração não podem ser bloqueadas por aqui.');
    await this.prisma.user.update({ where: { id: userId }, data: { status } });
    if (status === 'BLOCKED') {
      await this.tokens.revokeAll(userId);
      this.realtime.disconnectUser(userId);
    }
    await this.audit.record({ actorId: adminId, action: status === 'BLOCKED' ? 'user.block' : 'user.unblock', entity: 'User', entityId: userId, data: { reason: reason ?? null } });
  }

  async driverList(q: PageQuery) {
    const status = pick(DRIVER_STATUSES, q.status);
    const where: Prisma.DriverProfileWhereInput = { ...(status && { status }), ...(q.status === 'ONLINE' && { online: true }), ...(q.q && { user: search(q.q) }) };
    const [rows, total] = await Promise.all([
      this.prisma.driverProfile.findMany({
        where, orderBy: { updatedAt: 'desc' }, include: { user: true, vehicles: { orderBy: { createdAt: 'desc' }, take: 1 }, _count: { select: { rides: { where: { status: 'COMPLETED' } } } } }, ...paging(q),
      }),
      this.prisma.driverProfile.count({ where }),
    ]);
    return {
      items: rows.map((d) => ({ user: toUserView(d.user), status: d.status, online: d.online, rides: d._count.rides, vehicle: d.vehicles[0] ? toVehicleView(d.vehicles[0]) : null })), total, page: q.page, pageSize: q.pageSize,
    };
  }

  async driver(id: string) {
    const [me, user] = await Promise.all([this.drivers.me(id), this.prisma.user.findUnique({ where: { id } })]);
    if (!me || !user) throw notFound('Motorista');
    return { user: toUserView(user), driver: me, eligibleCategories: me.vehicle ? await this.drivers.eligibleCategories(me.vehicle) : [] };
  }

  /** Cada abertura de documento fica registrada: são dados pessoais. */
  async documentFile(adminId: string, id: string) {
    const doc = await this.prisma.driverDocument.findUnique({ where: { id } });
    if (!doc) throw notFound('Documento');
    const body = await this.storage.read(doc.storageKey).catch(() => { throw notFound('Arquivo'); });
    await this.audit.record({ actorId: adminId, action: 'document.view', entity: 'DriverDocument', entityId: id });
    return { body, mimeType: doc.mimeType };
  }

  async vehicles(q: PageQuery) {
    const status = pick(REVIEW_STATUSES, q.status);
    const where: Prisma.VehicleWhereInput = {
      ...(status && { status }),
      ...(q.q && { OR: [{ plate: { contains: q.q.toUpperCase().replace(/[^A-Z0-9]/g, '') || q.q } }, { model: { contains: q.q, mode: 'insensitive' } }, { driver: { user: { name: { contains: q.q, mode: 'insensitive' } } } }] }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.vehicle.findMany({ where, orderBy: { createdAt: 'desc' }, include: { driver: { select: { user: { select: { id: true, name: true } } } } }, ...paging(q) }), this.prisma.vehicle.count({ where }),
    ]);
    return { items: rows.map((v) => ({ ...toVehicleView(v), driver: v.driver.user })), total, page: q.page, pageSize: q.pageSize };
  }

  // ---------- Financeiro ----------
  async transactions(q: PageQuery) {
    const type = pick(TRANSACTION_TYPES, q.status);
    const where: Prisma.TransactionWhereInput = { ...(type && { type }), ...(q.q && /\d/.test(q.q) && { ride: { number: Math.min(Number(q.q.replace(/\D/g, '')), 2 ** 31 - 1) } }) };
    const [rows, total] = await Promise.all([
      this.prisma.transaction.findMany({ where, orderBy: { createdAt: 'desc' }, include: { ride: { select: { number: true, passenger: { select: { name: true } }, payment: { select: { status: true, provider: true } } } } }, ...paging(q) }), this.prisma.transaction.count({ where }),
    ]);
    return {
      items: rows.map((t) => ({
        id: t.id, type: t.type, amountCents: t.amountCents, createdAt: t.createdAt.toISOString(), rideId: t.rideId, rideCode: rideCode(t.ride.number), passenger: t.ride.passenger.name, paymentStatus: t.ride.payment?.status ?? null, simulated: t.ride.payment?.provider === 'simulated',
      })),
      total, page: q.page, pageSize: q.pageSize,
    };
  }

  categories() {
    return this.prisma.rideCategory.findMany({ orderBy: { sortOrder: 'asc' } });
  }
  async updateCategory(adminId: string, code: CategoryCode, data: Prisma.RideCategoryUpdateInput) {
    const before = await this.prisma.rideCategory.findUniqueOrThrow({ where: { code } });
    const after = await this.prisma.rideCategory.update({ where: { code }, data });
    await this.audit.record({ actorId: adminId, action: 'category.update', entity: 'RideCategory', entityId: code, data: JSON.parse(JSON.stringify({ before, after })) as Prisma.InputJsonValue });
    return after;
  }

  async coupons() {
    const rows = await this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { redemptions: true } } } });
    return rows.map(({ _count, ...c }) => ({ ...c, startsAt: spDate(c.startsAt), expiresAt: spDate(new Date(c.expiresAt.getTime() - 1)), redemptions: _count.redemptions }));
  }
  async saveCoupon(adminId: string, id: string | null, input: CouponInput) {
    // A data final é inclusiva para quem cadastra: o cupom vale até o fim desse dia.
    const data = { ...input, startsAt: spDayStart(input.startsAt), expiresAt: new Date(spDayStart(input.expiresAt).getTime() + DAY) };
    try {
      const coupon = id ? await this.prisma.coupon.update({ where: { id }, data }) : await this.prisma.coupon.create({ data });
      await this.audit.record({ actorId: adminId, action: id ? 'coupon.update' : 'coupon.create', entity: 'Coupon', entityId: coupon.id, data: input });
      return { id: coupon.id };
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError('COUPON_EXISTS', 'Já existe um cupom com este código.', 409, { code: 'Já existe um cupom com este código.' });
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') throw notFound('Cupom');
      throw e;
    }
  }

  async auditLog(q: PageQuery) {
    const where: Prisma.AuditLogWhereInput = q.q ? { OR: [{ action: { contains: q.q, mode: 'insensitive' } }, { entity: { contains: q.q, mode: 'insensitive' } }] } : {};
    const [rows, total] = await Promise.all([this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...paging(q) }), this.prisma.auditLog.count({ where })]);
    const actors = await this.prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => (r.actorId ? [r.actorId] : [])) } }, select: { id: true, name: true } });
    const names = new Map(actors.map((a) => [a.id, a.name]));
    return {
      items: rows.map((r) => ({ id: r.id, action: r.action, entity: r.entity, entityId: r.entityId, actor: r.actorId ? (names.get(r.actorId) ?? 'Conta removida') : 'Sistema', data: r.data, createdAt: r.createdAt.toISOString() })), total, page: q.page, pageSize: q.pageSize,
    };
  }
}

const paging = (q: PageQuery) => ({ skip: (q.page - 1) * q.pageSize, take: q.pageSize });
const search = (q?: string): Prisma.UserWhereInput => q
  ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, ...(/\d{4,}/.test(q.replace(/\D/g, '')) ? [{ phone: { contains: q.replace(/\D/g, '') } }] : [])] }
  : {};
