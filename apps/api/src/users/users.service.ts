import { Injectable } from '@nestjs/common';
import { ACTIVE_RIDE_STATUSES, type UserView } from '@carona/shared';
import { AuditService } from '../common/audit.service.js';
import { conflict } from '../common/errors.js';
import { isUniqueViolation, PrismaService } from '../common/prisma.service.js';
import { LocationService } from '../drivers/location.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { StorageService } from '../storage/storage.service.js';
import { toUserView } from './user.mapper.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly locations: LocationService,
    private readonly realtime: RealtimeService,
  ) {}

  async get(id: string): Promise<UserView> {
    return toUserView(await this.prisma.user.findUniqueOrThrow({ where: { id } }));
  }

  async update(id: string, input: { name?: string | undefined; email?: string | undefined }): Promise<UserView> {
    try {
      return toUserView(await this.prisma.user.update({ where: { id }, data: { name: input.name, email: input.email } }));
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('EMAIL_TAKEN', 'Já existe uma conta com este e-mail.');
      throw e;
    }
  }

  /** Exclusão de conta (LGPD e lojas de aplicativos): apaga dados pessoais e mantém só o registro financeiro. */
  async anonymize(id: string) {
    const active = await this.prisma.ride.findFirst({ where: { OR: [{ passengerId: id }, { driverId: id }], status: { in: [...ACTIVE_RIDE_STATUSES] } } });
    if (active) throw conflict('ACTIVE_RIDE', 'Termine a corrida em andamento antes de excluir a conta.');
    const debt = await this.prisma.payment.findFirst({ where: { status: 'FAILED', ride: { passengerId: id } } });
    if (debt) throw conflict('PAYMENT_DUE', 'Regularize o pagamento recusado antes de excluir a conta.');
    const documents = await this.prisma.driverDocument.findMany({ where: { driverId: id }, select: { storageKey: true } });
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id }, data: { name: 'Conta excluída', email: null, phone: null, passwordHash: null, googleId: null, status: 'BLOCKED' },
      }),
      this.prisma.refreshToken.deleteMany({ where: { userId: id } }),
      this.prisma.verificationCode.deleteMany({ where: { userId: id } }),
      this.prisma.driverDocument.deleteMany({ where: { driverId: id } }),
      this.prisma.driverProfile.updateMany({
        where: { userId: id }, data: { cpfEncrypted: '', cpfHash: `excluido:${id}`, cnhEncrypted: '', online: false, status: 'SUSPENDED', activeVehicleId: null },
      }),
      this.prisma.paymentMethod.updateMany({ where: { userId: id, deletedAt: null }, data: { deletedAt: new Date(), token: null, holder: null, isDefault: false } }),
      this.prisma.reservation.updateMany({ where: { passengerId: id, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } }),
      this.prisma.trustedContact.deleteMany({ where: { userId: id } }),
      this.prisma.rideShare.deleteMany({ where: { userId: id } }),
      this.prisma.message.updateMany({ where: { senderId: id }, data: { body: '[mensagem removida]' } }),
    ]);
    for (const d of documents) await this.storage.remove(d.storageKey);
    await this.locations.remove(id);
    await this.audit.record({ actorId: id, action: 'user.anonymize', entity: 'User', entityId: id });
    this.realtime.disconnectUser(id);
  }
}
