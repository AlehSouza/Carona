import { Injectable, Logger } from '@nestjs/common';
import { Prisma, PrismaService } from './prisma.service.js';

export interface AuditEntry {
  actorId: string | null;
  action: string;
  entity: string;
  entityId?: string;
  data?: Prisma.InputJsonValue;
  ip?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry) {
    this.logger.log(`${entry.action} ${entry.entity}:${entry.entityId ?? '-'} por ${entry.actorId ?? 'sistema'}`);
    await this.prisma.auditLog.create({ data: entry });
  }
}
