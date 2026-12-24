import { Injectable } from '@nestjs/common';
import {
  type CategoryCode, type DocumentType, type DocumentView, type DriverMeView, type driverProfileSchema, DRIVER_BUSY_STATUSES, type EarningsView, type LatLng, type RatingView,
  REQUIRED_DOCUMENTS, splitFare, type vehicleSchema, type VehicleView,
} from '@carona/shared';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { CryptoService } from '../common/crypto.service.js';
import { AppError, conflict, forbidden, notFound } from '../common/errors.js';
import { isUniqueViolation, Prisma, PrismaService } from '../common/prisma.service.js';
import type { DriverDocument, Vehicle } from '../generated/prisma/client.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { StorageService } from '../storage/storage.service.js';
import { ratingAvg } from '../users/user.mapper.js';
import { spDate, spDayStart } from '../common/time.js';
import { LocationService } from './location.service.js';

export const toVehicleView = (v: Vehicle): VehicleView => ({
  id: v.id, type: v.type, make: v.make, model: v.model, year: v.year, color: v.color, plate: v.plate, status: v.status, rejectionReason: v.rejectionReason, categories: v.categories,
});
export const toDocumentView = (d: DriverDocument): DocumentView => ({
  id: d.id, type: d.type, vehicleId: d.vehicleId, status: d.status, rejectionReason: d.rejectionReason, createdAt: d.createdAt.toISOString(), mimeType: d.mimeType,
});
const day = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly storage: StorageService,
    private readonly locations: LocationService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
  ) {}

  /** null quando a pessoa ainda não começou o cadastro de motorista. */
  async me(userId: string): Promise<DriverMeView | null> {
    const d = await this.prisma.driverProfile.findUnique({
      where: { userId },
      include: {
        user: true, activeVehicle: true, vehicles: { orderBy: { createdAt: 'desc' }, take: 1 },
        documents: { where: { supersededAt: null }, orderBy: { createdAt: 'desc' } }, _count: { select: { rides: { where: { status: 'COMPLETED' } } } },
      },
    });
    if (!d) return null;
    const vehicle = d.activeVehicle ?? d.vehicles[0] ?? null;
    const documents = d.documents.filter((doc) => !doc.vehicleId || doc.vehicleId === vehicle?.id);
    return {
      status: d.status, statusReason: d.statusReason, online: d.online,
      cpfMasked: `•••.•••.•${this.crypto.decrypt(d.cpfEncrypted).slice(7, 9)}-${this.crypto.decrypt(d.cpfEncrypted).slice(9)}`,
      birthDate: day(d.birthDate), cnhMasked: `•••••••${this.crypto.decrypt(d.cnhEncrypted).slice(-4)}`, cnhCategory: d.cnhCategory, cnhExpiresAt: day(d.cnhExpiresAt),
      vehicle: vehicle && toVehicleView(vehicle),
      documents: documents.map(toDocumentView),
      missingDocuments: REQUIRED_DOCUMENTS.filter((t) => !documents.some((doc) => doc.type === t && doc.status !== 'REJECTED')),
      ratingAvg: ratingAvg(d.user), ratingCount: d.user.ratingCount, completedRides: d._count.rides,
    };
  }

  async saveProfile(userId: string, input: z.infer<typeof driverProfileSchema>) {
    const existing = await this.prisma.driverProfile.findUnique({ where: { userId } });
    if (existing && !['PENDING_DOCUMENTS', 'REJECTED'].includes(existing.status)) throw conflict('PROFILE_LOCKED', 'Seus dados já foram enviados. Para alterar, fale com o suporte.');
    const data = {
      cpfEncrypted: this.crypto.encrypt(input.cpf), cpfHash: this.crypto.fingerprint(`cpf:${input.cpf}`), cnhEncrypted: this.crypto.encrypt(input.cnhNumber),
      cnhCategory: input.cnhCategory, cnhExpiresAt: new Date(input.cnhExpiresAt), birthDate: new Date(input.birthDate),
    };
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.driverProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        if (!user.roles.includes('DRIVER')) await tx.user.update({ where: { id: userId }, data: { roles: { push: 'DRIVER' } } });
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError('CPF_TAKEN', 'Este CPF já está em outro cadastro.', 409, { cpf: 'Este CPF já está em outro cadastro.' });
      throw e;
    }
    await this.refreshStatus(userId);
    return this.me(userId);
  }

  async saveVehicle(userId: string, input: z.infer<typeof vehicleSchema>) {
    const driver = await this.require(userId);
    if (driver.online) throw conflict('DRIVER_ONLINE', 'Fique indisponível para trocar de veículo.');
    if (input.type === 'MOTO' && !driver.cnhCategory.includes('A')) throw new AppError('CNH_CATEGORY', 'Para dirigir moto, sua CNH precisa ter a categoria A.', 422, { type: 'CNH sem categoria A.' });
    if (input.type === 'CAR' && driver.cnhCategory === 'A') throw new AppError('CNH_CATEGORY', 'Para dirigir carro, sua CNH precisa ter a categoria B ou superior.', 422, { type: 'CNH só de moto.' });
    const current = await this.prisma.vehicle.findFirst({ where: { driverId: userId }, orderBy: { createdAt: 'desc' } });
    const data = { ...input, status: 'PENDING' as const, rejectionReason: null, categories: [] };
    try {
      await this.prisma.$transaction(async (tx) => {
        if (current && current.plate === input.plate) await tx.vehicle.update({ where: { id: current.id }, data });
        else await tx.vehicle.create({ data: { ...data, driverId: userId } });
        await tx.driverProfile.update({
          where: { userId }, data: { activeVehicleId: null, ...(driver.status === 'APPROVED' && { status: 'PENDING_DOCUMENTS' }) },
        });
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError('PLATE_TAKEN', 'Esta placa já está cadastrada.', 409, { plate: 'Esta placa já está cadastrada.' });
      throw e;
    }
    await this.refreshStatus(userId);
    return this.me(userId);
  }

  async uploadDocument(userId: string, type: DocumentType, file: Buffer) {
    const driver = await this.require(userId);
    if (driver.status === 'SUSPENDED') throw forbidden('Seu cadastro está suspenso. Fale com o suporte.');
    const vehicle = await this.prisma.vehicle.findFirst({ where: { driverId: userId }, orderBy: { createdAt: 'desc' } });
    if (type === 'CRLV' && !vehicle) throw conflict('VEHICLE_REQUIRED', 'Cadastre o veículo antes de enviar o CRLV.');
    const current = await this.prisma.driverDocument.findFirst({ where: { driverId: userId, type, supersededAt: null, ...(type === 'CRLV' && { vehicleId: vehicle!.id }) } });
    if (current?.status === 'APPROVED') throw conflict('ALREADY_APPROVED', 'Este documento já foi aprovado.');
    const { key, mimeType } = await this.storage.save(`drivers/${userId}`, file, { imageOnly: type === 'PROFILE_PHOTO' });
    await this.prisma.$transaction([
      this.prisma.driverDocument.updateMany({ where: { driverId: userId, type, supersededAt: null }, data: { supersededAt: new Date() } }),
      this.prisma.driverDocument.create({ data: { driverId: userId, type, storageKey: key, mimeType, sizeBytes: file.length, vehicleId: type === 'CRLV' ? vehicle!.id : null } }),
    ]);
    await this.refreshStatus(userId);
    return this.me(userId);
  }

  /** Cadastro completo vai para análise; faltando algo, volta a ficar incompleto. */
  private async refreshStatus(userId: string) {
    const me = await this.me(userId);
    if (!me || me.status === 'APPROVED' || me.status === 'SUSPENDED') return;
    const complete = me.vehicle !== null && me.vehicle.status !== 'REJECTED' && me.missingDocuments.length === 0;
    await this.prisma.driverProfile.update({ where: { userId }, data: { status: complete ? 'IN_REVIEW' : 'PENDING_DOCUMENTS', ...(complete && { statusReason: null }) } });
    this.realtime.toUser(userId, 'driver:updated');
  }

  async setAvailability(userId: string, online: boolean, location?: LatLng): Promise<DriverMeView> {
    const driver = await this.require(userId);
    if (online) {
      if (driver.status !== 'APPROVED' || !driver.activeVehicleId) throw forbidden('Seu cadastro precisa ser aprovado antes de receber corridas.');
      if (driver.cnhExpiresAt < new Date(day(new Date()))) throw forbidden('Sua CNH venceu. Atualize seu cadastro com o suporte.');
      if (!location) throw new AppError('LOCATION_REQUIRED', 'Ative a localização para ficar disponível.', 422);
    }
    await this.prisma.driverProfile.update({ where: { userId }, data: { online } });
    if (online) await this.locations.set(userId, location!);
    else {
      await this.locations.remove(userId);
      await this.prisma.rideOffer.updateMany({ where: { driverId: userId, status: 'SENT' }, data: { status: 'DECLINED', respondedAt: new Date() } });
    }
    return (await this.me(userId))!;
  }

  /** Quem fechou o app sem ficar indisponível sai da busca sozinho. */
  async sweepStale() {
    const online = await this.prisma.driverProfile.findMany({
      where: { online: true, rides: { none: { status: { in: [...DRIVER_BUSY_STATUSES] } } } }, select: { userId: true },
    });
    const locations = await this.locations.getMany(online.map((d) => d.userId));
    const stale = online.filter(({ userId }) => Date.now() - (locations.get(userId)?.at ?? 0) > 5 * 60_000).map((d) => d.userId);
    if (stale.length === 0) return;
    await this.prisma.driverProfile.updateMany({ where: { userId: { in: stale } }, data: { online: false } });
    for (const id of stale) {
      await this.locations.remove(id);
      this.realtime.toUser(id, 'driver:updated');
    }
  }

  async earnings(userId: string, period: 'day' | 'week' | 'month', offset: number): Promise<EarningsView> {
    const { from, to } = periodRange(period, offset);
    const rides = await this.prisma.ride.findMany({
      where: { driverId: userId, OR: [{ completedAt: { gte: from, lt: to } }, { cancellationFeeCents: { gt: 0 }, cancelledAt: { gte: from, lt: to } }] },
      select: {
        status: true, completedAt: true, cancelledAt: true, fareCents: true, discountCents: true, commissionBps: true, cancellationFeeCents: true, distanceM: true, paymentMethod: { select: { type: true } },
      },
    });
    const buckets: EarningsView['buckets'] = [];
    if (period === 'day') {
      for (let h = 0; h < 24; h += 3) buckets.push({ label: `${String(h).padStart(2, '0')}h`, date: new Date(from.getTime() + h * 3600_000).toISOString(), earningCents: 0, rides: 0 });
    } else {
      for (let t = from.getTime(); t < to.getTime(); t += 86_400_000) {
        const date = spDate(new Date(t));
        const label = period === 'week' ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${date}T12:00:00Z`).getUTCDay()]! : String(Number(date.slice(8)));
        buckets.push({ label, date: new Date(t).toISOString(), earningCents: 0, rides: 0 });
      }
    }
    const step = period === 'day' ? 3 * 3600_000 : 86_400_000;
    const sum = { earningCents: 0, grossCents: 0, commissionCents: 0, cashReceivedCents: 0, rides: 0, distanceM: 0 };
    for (const r of rides) {
      const done = r.status === 'COMPLETED';
      const split = splitFare(r.fareCents, r.discountCents, r.commissionBps);
      const earning = done ? split.driverEarningCents : r.cancellationFeeCents;
      const bucket = buckets[Math.floor(((done ? r.completedAt! : r.cancelledAt!).getTime() - from.getTime()) / step)];
      sum.earningCents += earning;
      if (bucket) bucket.earningCents += earning;
      if (!done) continue;
      sum.grossCents += r.fareCents;
      sum.commissionCents += split.commissionCents;
      sum.rides++;
      sum.distanceM += r.distanceM;
      if (r.paymentMethod.type === 'CASH') sum.cashReceivedCents += split.chargeCents;
      if (bucket) bucket.rides++;
    }
    return { period, from: from.toISOString(), to: to.toISOString(), ...sum, buckets };
  }

  async ratings(userId: string): Promise<{ average: number | null; count: number; distribution: number[]; items: RatingView[] }> {
    const [user, groups, items] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.rating.groupBy({ by: ['stars'], where: { toUserId: userId }, _count: true }),
      this.prisma.rating.findMany({ where: { toUserId: userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    return {
      average: ratingAvg(user), count: user.ratingCount, distribution: [5, 4, 3, 2, 1].map((s) => groups.find((g) => g.stars === s)?._count ?? 0),
      // Sem nome nem corrida: o motorista não deve conseguir identificar quem avaliou.
      items: items.map((r) => ({ id: r.id, stars: r.stars, tags: r.tags, comment: r.comment, createdAt: r.createdAt.toISOString() })),
    };
  }

  // ---------- Análise pela administração ----------
  async reviewDocument(adminId: string, documentId: string, decision: 'APPROVED' | 'REJECTED', reason?: string) {
    const doc = await this.prisma.driverDocument.findFirst({ where: { id: documentId, supersededAt: null } });
    if (!doc) throw notFound('Documento');
    await this.prisma.driverDocument.update({
      where: { id: documentId }, data: { status: decision, rejectionReason: decision === 'REJECTED' ? reason! : null, reviewedById: adminId, reviewedAt: new Date() },
    });
    await this.audit.record({ actorId: adminId, action: `document.${decision.toLowerCase()}`, entity: 'DriverDocument', entityId: documentId, data: { type: doc.type, reason: reason ?? null } });
    await this.refreshStatus(doc.driverId);
    this.realtime.toUser(doc.driverId, 'driver:updated');
  }

  async reviewVehicle(adminId: string, vehicleId: string, decision: 'APPROVED' | 'REJECTED', reason?: string, chosen?: CategoryCode[]) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw notFound('Veículo');
    let categories: CategoryCode[] = [];
    if (decision === 'APPROVED') {
      const allowed = await this.eligibleCategories(vehicle);
      categories = chosen ? allowed.filter((c) => chosen.includes(c)) : allowed;
      if (categories.length === 0) throw new AppError('NO_CATEGORY', 'O veículo não atende a nenhuma das categorias escolhidas (tipo ou ano).', 422);
    }
    await this.prisma.vehicle.update({ where: { id: vehicleId }, data: { status: decision, rejectionReason: decision === 'REJECTED' ? reason! : null, categories } });
    if (decision === 'REJECTED') {
      await this.prisma.driverProfile.updateMany({ where: { activeVehicleId: vehicleId }, data: { activeVehicleId: null, online: false, status: 'PENDING_DOCUMENTS' } });
    }
    await this.audit.record({ actorId: adminId, action: `vehicle.${decision.toLowerCase()}`, entity: 'Vehicle', entityId: vehicleId, data: { categories, reason: reason ?? null } });
    await this.refreshStatus(vehicle.driverId);
    this.realtime.toUser(vehicle.driverId, 'driver:updated');
  }

  async eligibleCategories(vehicle: Pick<Vehicle, 'type' | 'year'>): Promise<CategoryCode[]> {
    const rows = await this.prisma.rideCategory.findMany({ where: { vehicleType: vehicle.type, minVehicleYear: { lte: vehicle.year } }, orderBy: { sortOrder: 'asc' } });
    return rows.map((c) => c.code);
  }

  async setStatus(adminId: string, driverId: string, status: 'APPROVED' | 'REJECTED' | 'SUSPENDED', reason?: string) {
    const me = await this.me(driverId);
    if (!me) throw notFound('Motorista');
    const data: Prisma.DriverProfileUncheckedUpdateInput = { status, statusReason: status === 'APPROVED' ? null : reason! };
    if (status === 'APPROVED') {
      const pending = me.documents.filter((d) => d.status !== 'APPROVED');
      if (me.missingDocuments.length > 0 || pending.length > 0) throw conflict('DOCUMENTS_PENDING', 'Aprove todos os documentos antes de liberar o motorista.');
      if (me.vehicle?.status !== 'APPROVED') throw conflict('VEHICLE_PENDING', 'Aprove o veículo antes de liberar o motorista.');
      data.activeVehicleId = me.vehicle.id;
      data.approvedAt = new Date();
    } else {
      data.online = false;
      await this.locations.remove(driverId);
    }
    await this.prisma.driverProfile.update({ where: { userId: driverId }, data });
    await this.audit.record({ actorId: adminId, action: `driver.${status.toLowerCase()}`, entity: 'DriverProfile', entityId: driverId, data: { reason: reason ?? null } });
    this.realtime.toUser(driverId, 'driver:updated');
  }

  private async require(userId: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { userId } });
    if (!driver) throw conflict('PROFILE_REQUIRED', 'Preencha seus dados de motorista primeiro.');
    return driver;
  }
}

function periodRange(period: 'day' | 'week' | 'month', offset: number): { from: Date; to: Date } {
  const today = spDate(new Date());
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const at = (yy: number, mm: number, dd: number) => spDayStart(new Date(Date.UTC(yy, mm - 1, dd)).toISOString().slice(0, 10));
  if (period === 'day') return { from: at(y, m, d - offset), to: at(y, m, d - offset + 1) };
  if (period === 'month') return { from: at(y, m - offset, 1), to: at(y, m - offset + 1, 1) };
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const start = d - weekday - offset * 7;
  return { from: at(y, m, start), to: at(y, m, start + 7) };
}
