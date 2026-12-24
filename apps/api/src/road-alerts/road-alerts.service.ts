import { Injectable } from '@nestjs/common';
import { distanceMeters, type LatLng, ROAD_ALERT_MINUTES, type RoadAlertBase, type RoadAlertType, type RoadAlertView } from '@carona/shared';
import { AuditService } from '../common/audit.service.js';
import { AppError, notFound } from '../common/errors.js';
import { Prisma, PrismaService, type Tx } from '../common/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

const NEARBY_M = 8000;
/** Dois avisos do mesmo tipo dentro desta distância são o mesmo acontecimento. */
const SAME_EVENT_M = 150;
const MAX_REPORTS = 5;
const REPORT_WINDOW_MS = 10 * 60_000;
const KEEP_MS = 30 * 24 * 3_600_000;
const MAX_LIFE_MS = 24 * 3_600_000;
/** Quantas respostas "não está mais" acima das confirmações encerram o alerta. */
const DENIALS_TO_END = 2;

const include = { votes: { select: { userId: true, present: true } } } satisfies Prisma.RoadAlertInclude;
type Row = Prisma.RoadAlertGetPayload<{ include: typeof include }>;

const box = (p: LatLng, meters: number): Prisma.RoadAlertWhereInput => {
  const dLat = meters / 111_000;
  const dLng = dLat / Math.max(0.01, Math.cos((p.lat * Math.PI) / 180));
  return { lat: { gte: p.lat - dLat, lte: p.lat + dLat }, lng: { gte: p.lng - dLng, lte: p.lng + dLng } };
};
const toBase = (a: Row): RoadAlertBase => ({
  id: a.id, type: a.type, lat: a.lat, lng: a.lng, confirmations: a.votes.filter((v) => v.present).length, createdAt: a.createdAt.toISOString(), expiresAt: a.expiresAt.toISOString(),
});
const toView = (a: Row, userId: string): RoadAlertView => ({ ...toBase(a), mine: a.reporterId === userId, myVote: a.votes.find((v) => v.userId === userId)?.present ?? null });

@Injectable()
export class RoadAlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
  ) {}

  async nearby(userId: string, point: LatLng): Promise<RoadAlertView[]> {
    const rows = await this.prisma.roadAlert.findMany({ where: { expiresAt: { gt: new Date() }, ...box(point, NEARBY_M) }, include, orderBy: { createdAt: 'desc' }, take: 100 });
    return rows.map((a) => toView(a, userId));
  }

  async live() {
    const rows = await this.prisma.roadAlert.findMany({ where: { expiresAt: { gt: new Date() } }, include: { ...include, reporter: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((a) => ({ ...toBase(a), reporter: a.reporter.name }));
  }

  /** Quando alguém já avisou do mesmo acontecimento, o novo aviso vira confirmação. */
  async report(userId: string, type: RoadAlertType, point: LatLng): Promise<RoadAlertView> {
    const alert = await this.prisma.$transaction(async (tx) => {
      // Avisos simultâneos do mesmo tipo entram em fila, para não duplicar o alerta nem furar o limite.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`road-alert:${type}`}))`;
      const now = Date.now();
      const close = (await tx.roadAlert.findMany({ where: { type, expiresAt: { gt: new Date(now) }, ...box(point, SAME_EVENT_M) }, include }))
        .find((a) => distanceMeters(a, point) <= SAME_EVENT_M);
      if (close) return close.reporterId === userId ? close : this.applyVote(tx, close, userId, true);
      if ((await tx.roadAlert.count({ where: { reporterId: userId, createdAt: { gt: new Date(now - REPORT_WINDOW_MS) } } })) >= MAX_REPORTS) {
        throw new AppError('TOO_MANY_ALERTS', 'Você publicou muitos alertas seguidos. Espere alguns minutos.', 429);
      }
      return tx.roadAlert.create({ data: { type, lat: point.lat, lng: point.lng, reporterId: userId, expiresAt: new Date(now + ROAD_ALERT_MINUTES[type] * 60_000) }, include });
    });
    this.announce(alert);
    return toView(alert, userId);
  }

  async vote(userId: string, id: string, present: boolean): Promise<RoadAlertView> {
    const alert = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "RoadAlert" WHERE id = ${id}::uuid FOR UPDATE`;
      const current = await tx.roadAlert.findUnique({ where: { id }, include });
      if (!current || current.expiresAt <= new Date()) throw new AppError('ALERT_ENDED', 'Este alerta já foi encerrado.', 404);
      if (current.reporterId !== userId) return this.applyVote(tx, current, userId, present);
      if (present) return current;
      return tx.roadAlert.update({ where: { id }, data: { expiresAt: new Date() }, include });
    });
    this.announce(alert);
    return toView(alert, userId);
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

  private async applyVote(tx: Tx, alert: Row, userId: string, present: boolean): Promise<Row> {
    await tx.roadAlertVote.upsert({ where: { alertId_userId: { alertId: alert.id, userId } }, create: { alertId: alert.id, userId, present }, update: { present } });
    const votes = await tx.roadAlertVote.findMany({ where: { alertId: alert.id } });
    const balance = votes.reduce((n, v) => n + (v.present ? -1 : 1), 0);
    const now = Date.now();
    const renewed = Math.min(now + ROAD_ALERT_MINUTES[alert.type] * 60_000, alert.createdAt.getTime() + MAX_LIFE_MS);
    const expiresAt = balance >= DENIALS_TO_END ? new Date(now) : present ? new Date(renewed) : alert.expiresAt;
    return tx.roadAlert.update({ where: { id: alert.id }, data: { expiresAt }, include });
  }

  private announce(alert: Row) {
    if (alert.expiresAt <= new Date()) this.realtime.toAll('alert:removed', { id: alert.id });
    else this.realtime.toAll('alert:updated', toBase(alert));
  }
}
