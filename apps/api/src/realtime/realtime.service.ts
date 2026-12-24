import { Injectable } from '@nestjs/common';
import type { ServerEvents } from '@carona/shared';
import type { Server } from 'socket.io';

/** Ponto único de envio de eventos. Com o adaptador Redis, alcança clientes ligados a qualquer instância. */
@Injectable()
export class RealtimeService {
  private server?: Server;
  bind(server: Server) {
    this.server = server;
  }
  toUser<E extends keyof ServerEvents>(userId: string, event: E, ...args: Parameters<ServerEvents[E]>) {
    this.server?.to(`user:${userId}`).emit(event, ...args);
  }
  toAll<E extends keyof ServerEvents>(event: E, ...args: Parameters<ServerEvents[E]>) {
    this.server?.emit(event, ...args);
  }
  toAdmins<E extends keyof ServerEvents>(event: E, ...args: Parameters<ServerEvents[E]>) {
    this.server?.to('admins').emit(event, ...args);
  }
  disconnectUser(userId: string) {
    this.server?.in(`user:${userId}`).disconnectSockets(true);
  }
}
