import { Injectable } from '@nestjs/common';
import { distanceMeters, DRIVER_BUSY_STATUSES, type LatLng, ROAD_ALERT_MINUTES, type RoadAlertBase, type RoadAlertReportView, type RoadAlertType, type RoadAlertView } from '@carona/shared';
import { AuditService } from '../common/audit.service.js';
import { env } from '../common/config.js';
import { AppError, conflict, forbidden, notFound } from '../common/errors.js';
import { Prisma, PrismaService, type Tx } from '../common/prisma.service.js';
import { FRESH_MS, LocationService } from '../drivers/location.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

const NEARBY_M = 8000;
/** Dois avisos do mesmo tipo dentro desta distância são o mesmo acontecimento. */
const SAME_EVENT_M = 150;
const MAX_REPORTS = 5;
const REPORT_WINDOW_MS = 10 * 60_000;
const KEEP_MS = 30 * 24 * 3_600_000;
const MAX_LIFE_MS = 24 * 3_600_000;
/** Depois de publicado, quantas respostas "acabou" acima das "continua" tiram o alerta do mapa. */
const DENIALS_TO_END = 3;

const include = { votes: { select: { userId: true, present: true, votedAt: true } } } satisfies Prisma.RoadAlertInclude;
type Row = Prisma.RoadAlertGetPayload<{ include: typeof include }>;

const box = (p: LatLng, meters: number): Prisma.RoadAlertWhereInput => {
  const dLat = meters / 111_000;
  const dLng = dLat / Math.max(0.01, Math.cos((p.lat * Math.PI) / 180));
  return { lat: { gte: p.lat - dLat, lte: p.lat + dLat }, lng: { gte: p.lng - dLng, lte: p.lng + dLng } };
};
const toBase = (a: Row): RoadAlertBase => ({
  id: a.id, type: a.type, lat: a.lat, lng: a.lng, reports: a.votes.filter((v) => v.present).length, createdAt: a.createdAt.toISOString(), expiresAt: a.expiresAt.toISOString(),
});
const toView = (a: Row, userId: string): RoadAlertView => ({ ...toBase(a), myVote: a.votes.find((v) => v.userId === userId)?.present ?? null });

@Injectable()
export class RoadAlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly locations: LocationService,
  ) {}

  async nearby(userId: string, point: LatLng): Promise<RoadAlertView[]> {
    const rows = await this.prisma.roadAlert.findMany({ where: { publishedAt: { not: null }, expiresAt: { gt: new Date() }, ...box(point, NEARBY_M) }, include, orderBy: { createdAt: 'desc' }, take: 100 });
    return rows.map((a) => toView(a, userId));
  }

  async live() {
    const rows = await this.prisma.roadAlert.findMany({ where: { expiresAt: { gt: new Date() } }, include: { ...include, reporter: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((a) => ({ ...toBase(a), reporter: a.reporter.name, published: a.publishedAt !== null }));
  }

  /** Avisos do mesmo acontecimento somam. Cada motorista conta uma vez. */
  async report(driverId: string, type: RoadAlertType): Promise<RoadAlertReportView> {
    const driver = await this.requireDriver(driverId);
    const point = await this.locations.get(driverId);
    if ((!driver.online && driver.rides.length === 0) || !point || Date.now() - point.at > FRESH_MS) {
      throw conflict('NOT_AVAILABLE', 'Fique disponível e com a localização ligada para avisar.');
    }
    const { alert, justPublished } = await this.prisma.$transaction(async (tx) => {
      // Avisos simultâneos do mesmo tipo entram em fila, para não duplicar o alerta nem furar o limite.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`road-alert:${type}`}))`;
      const now = Date.now();
      const close = (await tx.roadAlert.findMany({ where: { type, expiresAt: { gt: new Date(now) }, ...box(point, SAME_EVENT_M) }, include }))
        .find((a) => distanceMeters(a, point) <= SAME_EVENT_M);
      if (close) return this.applyVote(tx, close.id, driverId, true);
      if ((await tx.roadAlert.count({ where: { reporterId: driverId, createdAt: { gt: new Date(now - REPORT_WINDOW_MS) } } })) >= MAX_REPORTS) {
        throw new AppError('TOO_MANY_ALERTS', 'Você enviou muitos avisos seguidos. Espere alguns minutos.', 429);
      }
      const { id } = await tx.roadAlert.create({ data: { type, lat: point.lat, lng: point.lng, reporterId: driverId, expiresAt: new Date(now + ROAD_ALERT_MINUTES[type] * 60_000) } });
      return this.applyVote(tx, id, driverId, true);
    });
    this.announce(alert, justPublished);
    return { alert: toView(alert, driverId), published: alert.publishedAt !== null, needed: env.ROAD_ALERT_MIN_REPORTS };
  }

  async vote(driverId: string, id: string, present: boolean): Promise<RoadAlertView> {
    await this.requireDriver(driverId);
    const { alert } = await this.prisma.$transaction((tx) => this.applyVote(tx, id, driverId, present, true));
    this.announce(alert, false);
    return toView(alert, driverId);
  }

  async removeByAdmin(adminId: string, id: string, reason: string) {
    const { count } = await this.prisma.roadAlert.updateMany({ where: { id, expiresAt: { gt: new Date() } }, data: { expiresAt: new Date() } });
    if (count === 0) throw notFound('Alerta');
    await this.audit.record({ actorId: adminId, action: 'alert.remove', entity: 'RoadAlert', entityId: id, data: { reason } });
    this.realtime.toAll('alert:removed', { id });
  }

  /** O alerta diz onde a pessoa estava: não fica guardado além do necessário para apurar abuso. */
  async forgetOld() {
    await this.prisma.roadAlert.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - KEEP_MS) } } });
  }

  private async requireDriver(id: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { userId: id }, select: { status: true, online: true, rides: { where: { status: { in: [...DRIVER_BUSY_STATUSES] } }, select: { id: true }, take: 1 } } });
    if (driver?.status !== 'APPROVED') throw forbidden('Só motoristas aprovados marcam alertas de trânsito.');
    return driver;
  }

  private async applyVote(tx: Tx, id: string, driverId: string, present: boolean, onlyPublished = false): Promise<{ alert: Row; justPublished: boolean }> {
    await tx.$queryRaw`SELECT id FROM "RoadAlert" WHERE id = ${id}::uuid FOR UPDATE`;
    const alert = await tx.roadAlert.findUnique({ where: { id } });
    if (!alert || alert.expiresAt <= new Date() || (onlyPublished && !alert.publishedAt)) throw new AppError('ALERT_ENDED', 'Este alerta já foi encerrado.', 404);
    const now = new Date();
    await tx.roadAlertVote.upsert({ where: { alertId_userId: { alertId: id, userId: driverId } }, create: { alertId: id, userId: driverId, present, votedAt: now }, update: { present, votedAt: now } });
    const votes = await tx.roadAlertVote.findMany({ where: { alertId: id } });
    const reports = votes.filter((v) => v.present).length;
    const justPublished = !alert.publishedAt && reports >= env.ROAD_ALERT_MIN_REPORTS;
    // Só conta o que disseram depois da publicação: os avisos que levaram o alerta ao mapa não o prendem lá.
    const denials = alert.publishedAt ? votes.filter((v) => v.votedAt > alert.publishedAt!).reduce((n, v) => n + (v.present ? -1 : 1), 0) : 0;
    const renewed = new Date(Math.min(now.getTime() + ROAD_ALERT_MINUTES[alert.type] * 60_000, alert.createdAt.getTime() + MAX_LIFE_MS));
    const updated = await tx.roadAlert.update({
      where: { id }, data: { ...(justPublished && { publishedAt: now }), expiresAt: denials >= DENIALS_TO_END ? now : present ? renewed : alert.expiresAt }, include,
    });
    return { alert: updated, justPublished };
  }

  private announce(alert: Row, justPublished: boolean) {
    if (!alert.publishedAt) this.realtime.toAdmins('admin:alert');
    else if (alert.expiresAt <= new Date()) this.realtime.toAll('alert:removed', { id: alert.id });
    else this.realtime.toAll('alert:updated', toBase(alert));
    if (justPublished) void this.audit.record({ actorId: null, action: 'alert.publish', entity: 'RoadAlert', entityId: alert.id }).catch(() => undefined);
  }
}
