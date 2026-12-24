import { Injectable } from '@nestjs/common';
import { ACTIVE_RIDE_STATUSES, type AdminEmergencyView, type EmergencyStatus, type EmergencyView, firstName, type LatLng, MAX_TRUSTED_CONTACTS, type Page, type SharedRideView, type TrustedContactView, type UserView } from '@carona/shared';
import { AuditService } from '../common/audit.service.js';
import { env } from '../common/config.js';
import { CryptoService } from '../common/crypto.service.js';
import { AppError, conflict, notFound } from '../common/errors.js';
import { isUniqueViolation, Prisma, PrismaService } from '../common/prisma.service.js';
import { LocationService } from '../drivers/location.service.js';
import type { Emergency } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { rideCode, RideViews } from '../rides/ride-views.service.js';
import { toUserView } from '../users/user.mapper.js';

/** Quem acompanhava ainda vê que a corrida terminou, sem posição; depois disso o link morre. */
const SHARE_AFTER_END_MS = 60 * 60_000;
/** Tocar de novo no botão atualiza a mesma emergência em vez de abrir outra. */
const SAME_EMERGENCY_MS = 30 * 60_000;

const toView = (e: Emergency): EmergencyView => ({ id: e.id, status: e.status, createdAt: e.createdAt.toISOString(), contactsNotified: e.contactsNotified });

@Injectable()
export class SafetyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly views: RideViews,
    private readonly locations: LocationService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  // ---------- Contatos e preferências ----------
  contacts(userId: string): Promise<TrustedContactView[]> {
    return this.prisma.trustedContact.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, phone: true } });
  }
  async addContact(userId: string, input: { name: string; phone: string }): Promise<TrustedContactView[]> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
        if ((await tx.trustedContact.count({ where: { userId } })) >= MAX_TRUSTED_CONTACTS) throw conflict('TOO_MANY_CONTACTS', `Você pode ter até ${MAX_TRUSTED_CONTACTS} contatos de confiança.`);
        await tx.trustedContact.create({ data: { userId, name: input.name, phone: input.phone } });
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('CONTACT_EXISTS', 'Este número já está nos seus contatos.');
      throw e;
    }
    return this.contacts(userId);
  }
  async removeContact(userId: string, id: string): Promise<TrustedContactView[]> {
    await this.prisma.trustedContact.deleteMany({ where: { id, userId } });
    return this.contacts(userId);
  }
  async settings(userId: string, boardingCode: boolean): Promise<UserView> {
    return toUserView(await this.prisma.user.update({ where: { id: userId }, data: { boardingCode } }));
  }

  // ---------- Link para acompanhar ----------
  async share(userId: string, rideId: string): Promise<{ token: string }> {
    const ride = await this.prisma.ride.findFirst({ where: { id: rideId, OR: [{ passengerId: userId }, { driverId: userId }] }, select: { status: true } });
    if (!ride) throw notFound('Corrida');
    if (!(ACTIVE_RIDE_STATUSES as readonly string[]).includes(ride.status)) throw conflict('RIDE_OVER', 'Só dá para compartilhar uma corrida em andamento.');
    const token = this.crypto.randomToken();
    const share = await this.prisma.rideShare.upsert({
      where: { rideId_userId: { rideId, userId } }, update: {}, create: { rideId, userId, tokenHash: this.crypto.sha256(token), tokenEncrypted: this.crypto.encrypt(token) },
    });
    return { token: this.crypto.decrypt(share.tokenEncrypted) };
  }
  async stopSharing(userId: string, rideId: string) {
    await this.prisma.rideShare.deleteMany({ where: { rideId, userId } });
  }
  async shared(token: string): Promise<SharedRideView> {
    const expired = new AppError('LINK_EXPIRED', 'Este link não vale mais. Peça um novo a quem enviou.', 404);
    const share = await this.prisma.rideShare.findUnique({ where: { tokenHash: this.crypto.sha256(token) }, include: { user: { select: { name: true } } } });
    if (!share) throw expired;
    const ride = await this.views.load(share.rideId);
    // Se o motorista desistiu, o link dele deixa de mostrar a corrida, que agora é de outra pessoa.
    if (share.userId !== ride.passengerId && share.userId !== ride.driverId) throw expired;
    const endedAt = ride.completedAt ?? ride.cancelledAt ?? (ride.status === 'NO_DRIVERS' ? ride.updatedAt : null);
    if (endedAt && Date.now() - endedAt.getTime() > SHARE_AFTER_END_MS) throw expired;
    const view = await this.views.view(ride, { kind: 'admin' });
    const live = endedAt === null;
    return {
      status: view.status, sharedBy: firstName(share.user.name), endedAt: endedAt?.toISOString() ?? null,
      driver: view.driver && { name: firstName(view.driver.name), photoUrl: view.driver.photoUrl ?? null, ratingAvg: view.driver.ratingAvg },
      vehicle: view.vehicle && { type: view.vehicle.type, make: view.vehicle.make, model: view.vehicle.model, color: view.vehicle.color, plate: view.vehicle.plate },
      origin: live ? view.origin : null, destination: live ? view.destination : null, polyline: live ? view.polyline : null, tracking: live ? view.tracking : null,
    };
  }

  // ---------- Emergência ----------
  async raise(userId: string, input: { rideId?: string | undefined; location?: LatLng | undefined }): Promise<EmergencyView> {
    const ride = input.rideId ? await this.prisma.ride.findFirst({ where: { id: input.rideId, OR: [{ passengerId: userId }, { driverId: userId }] }, select: { id: true, driverId: true } }) : null;
    if (input.rideId && !ride) throw notFound('Corrida');
    const point = input.location ?? (ride?.driverId ? await this.locations.get(ride.driverId) : null);
    const where = { userId, rideId: ride?.id ?? null, status: 'OPEN' as const, createdAt: { gt: new Date(Date.now() - SAME_EMERGENCY_MS) } };
    const { emergency, created } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      const open = await tx.emergency.findFirst({ where });
      const at = point && { lat: point.lat, lng: point.lng };
      return open
        ? { emergency: await tx.emergency.update({ where: { id: open.id }, data: { ...at } }), created: false }
        : { emergency: await tx.emergency.create({ data: { userId, rideId: ride?.id ?? null, ...at } }), created: true };
    });
    this.realtime.toAdmins('admin:emergency', { id: emergency.id });
    if (!created) return toView(emergency);
    await this.audit.record({ actorId: userId, action: 'emergency.open', entity: 'Emergency', entityId: emergency.id });
    const contactsNotified = await this.warnContacts(userId, ride?.id ?? null, point);
    return toView(contactsNotified ? await this.prisma.emergency.update({ where: { id: emergency.id }, data: { contactsNotified } }) : emergency);
  }

  async cancel(userId: string, id: string) {
    const { count } = await this.prisma.emergency.updateMany({ where: { id, userId, status: 'OPEN' }, data: { status: 'CANCELLED', closedAt: new Date() } });
    if (count) this.realtime.toAdmins('admin:emergency', { id });
  }

  async list(status: EmergencyStatus | undefined, page: number, pageSize: number): Promise<Page<AdminEmergencyView>> {
    const where: Prisma.EmergencyWhereInput = status ? { status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.emergency.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
        include: { user: { select: { id: true, name: true, phone: true } }, ride: { select: { id: true, number: true, driverId: true } } },
      }),
      this.prisma.emergency.count({ where }),
    ]);
    return {
      total, page, pageSize,
      items: rows.map((e) => ({
        ...toView(e), person: e.user, side: e.ride?.driverId === e.userId ? 'DRIVER' : 'PASSENGER', location: e.lat !== null && e.lng !== null ? { lat: e.lat, lng: e.lng } : null,
        ride: e.ride && { id: e.ride.id, code: rideCode(e.ride.number) }, note: e.note, closedAt: e.closedAt?.toISOString() ?? null,
      })),
    };
  }

  async resolve(adminId: string, id: string, note: string) {
    const { count } = await this.prisma.emergency.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'RESOLVED', note, closedAt: new Date() } });
    if (count === 0) throw conflict('EMERGENCY_CLOSED', 'Esta emergência já foi encerrada.');
    await this.audit.record({ actorId: adminId, action: 'emergency.resolve', entity: 'Emergency', entityId: id, data: { reason: note } });
    this.realtime.toAdmins('admin:emergency', { id });
  }

  /** O aviso aos contatos nunca atrasa nem derruba o pedido de ajuda. */
  private async warnContacts(userId: string, rideId: string | null, point: LatLng | null): Promise<number> {
    if (!this.notifications.canSms) return 0;
    const [user, contacts] = await Promise.all([this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } }), this.contacts(userId)]);
    if (contacts.length === 0) return 0;
    const token = rideId ? await this.share(userId, rideId).then((s) => s.token, () => null) : null;
    const link = token && env.PUBLIC_WEB_URL ? ` Acompanhe: ${env.PUBLIC_WEB_URL}/acompanhar/${token}` : point ? ` Lugar: https://maps.google.com/?q=${point.lat},${point.lng}` : '';
    const sent = await Promise.allSettled(contacts.map((c) => this.notifications.sendSms(c.phone, `Carona: ${user.name} acionou o botão de emergência.${link}`)));
    return sent.filter((s) => s.status === 'fulfilled').length;
  }
}
