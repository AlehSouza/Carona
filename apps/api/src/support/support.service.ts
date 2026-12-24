import { Injectable } from '@nestjs/common';
import type { TicketCategory, TicketStatus, TicketView } from '@carona/shared';
import { notFound } from '../common/errors.js';
import { Prisma, PrismaService } from '../common/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { rideCode } from '../rides/ride-views.service.js';

const include = {
  user: { select: { id: true, name: true, email: true } }, ride: { select: { number: true } }, messages: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.SupportTicketInclude;
type Row = Prisma.SupportTicketGetPayload<{ include: typeof include }>;

const toView = (t: Row, withUser: boolean): TicketView => ({
  id: t.id, category: t.category, subject: t.subject, status: t.status, rideId: t.rideId, rideCode: t.ride && rideCode(t.ride.number),
  createdAt: t.createdAt.toISOString(), updatedAt: t.updatedAt.toISOString(),
  messages: t.messages.map((m) => ({ id: m.id, body: m.body, fromSupport: m.fromSupport, createdAt: m.createdAt.toISOString() })),
  ...(withUser && { user: t.user }),
});

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(userId: string, input: { category: TicketCategory; subject: string; body: string; rideId?: string | undefined }): Promise<TicketView> {
    if (input.rideId) {
      const ride = await this.prisma.ride.findFirst({ where: { id: input.rideId, OR: [{ passengerId: userId }, { driverId: userId }] } });
      if (!ride) throw notFound('Corrida');
    }
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId, category: input.category, subject: input.subject, rideId: input.rideId ?? null, messages: { create: { authorId: userId, fromSupport: false, body: input.body } },
      },
      include,
    });
    this.realtime.toAdmins('ticket:updated', { ticketId: ticket.id });
    return toView(ticket, false);
  }

  async listMine(userId: string): Promise<TicketView[]> {
    const rows = await this.prisma.supportTicket.findMany({ where: { userId }, include, orderBy: { updatedAt: 'desc' }, take: 100 });
    return rows.map((r) => toView(r, false));
  }
  async getMine(userId: string, id: string): Promise<TicketView> {
    const row = await this.prisma.supportTicket.findFirst({ where: { id, userId }, include });
    if (!row) throw notFound('Atendimento');
    return toView(row, false);
  }
  async replyAsUser(userId: string, id: string, body: string): Promise<TicketView> {
    await this.getMine(userId, id);
    // Responder a um atendimento resolvido o reabre.
    await this.addMessage(id, userId, body, false, 'OPEN');
    return this.getMine(userId, id);
  }

  async listAll(status: TicketStatus | undefined, page: number, pageSize: number) {
    const where = status ? { status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.supportTicket.findMany({ where, include, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }), this.prisma.supportTicket.count({ where }),
    ]);
    return { items: rows.map((r) => toView(r, true)), total, page, pageSize };
  }
  async replyAsSupport(adminId: string, id: string, body: string): Promise<TicketView> {
    await this.addMessage(id, adminId, body, true, 'IN_PROGRESS');
    return this.getAny(id);
  }
  async setStatus(id: string, status: TicketStatus): Promise<TicketView> {
    const row = await this.getAny(id);
    await this.prisma.supportTicket.update({ where: { id }, data: { status } });
    this.realtime.toUser(row.user!.id, 'ticket:updated', { ticketId: id });
    return this.getAny(id);
  }
  async getAny(id: string): Promise<TicketView> {
    const row = await this.prisma.supportTicket.findUnique({ where: { id }, include });
    if (!row) throw notFound('Atendimento');
    return toView(row, true);
  }

  private async addMessage(ticketId: string, authorId: string, body: string, fromSupport: boolean, status: TicketStatus) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw notFound('Atendimento');
    await this.prisma.$transaction([
      this.prisma.ticketMessage.create({ data: { ticketId, authorId, body, fromSupport } }), this.prisma.supportTicket.update({ where: { id: ticketId }, data: { status } }),
    ]);
    this.realtime.toUser(ticket.userId, 'ticket:updated', { ticketId });
    this.realtime.toAdmins('ticket:updated', { ticketId });
  }
}
