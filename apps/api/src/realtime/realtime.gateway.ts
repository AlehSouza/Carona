import { Logger } from '@nestjs/common';
import { ConnectedSocket, MessageBody, type OnGatewayInit, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { locationUpdateSchema } from '@carona/shared';
import type { Server, Socket } from 'socket.io';
import { AuthGuard, type AuthUser } from '../common/auth.guard.js';
import { AppError } from '../common/errors.js';
import { RidesService } from '../rides/rides.service.js';
import { RealtimeService } from './realtime.service.js';

const MIN_LOCATION_INTERVAL_MS = 700;

@WebSocketGateway()
export class RealtimeGateway implements OnGatewayInit<Server> {
  private readonly logger = new Logger('Realtime');
  constructor(
    private readonly realtime: RealtimeService,
    private readonly auth: AuthGuard,
    private readonly rides: RidesService,
  ) {}

  afterInit(server: Server) {
    server.use(async (socket, next) => {
      try {
        const token: unknown = socket.handshake.auth['token'];
        const user = await this.auth.authenticate(typeof token === 'string' ? token : '');
        socket.data.user = user;
        await socket.join(`user:${user.id}`);
        // Só o painel entra na sala da administração: ela recebe a posição de todos os motoristas.
        if (user.roles.includes('ADMIN') && socket.handshake.auth['channel'] === 'admin') await socket.join('admins');
        next();
      } catch {
        next(new Error('UNAUTHORIZED'));
      }
    });
    this.realtime.bind(server);
  }

  @SubscribeMessage('driver:location')
  async location(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    const user = socket.data.user as AuthUser;
    const now = Date.now();
    if (now - ((socket.data.lastLocation as number | undefined) ?? 0) < MIN_LOCATION_INTERVAL_MS) return { ok: true };
    socket.data.lastLocation = now;
    const parsed = locationUpdateSchema.safeParse(body);
    if (!user.roles.includes('DRIVER') || !parsed.success) return { ok: false, error: 'INVALID' };
    try {
      await this.rides.updateLocation(user.id, parsed.data);
      return { ok: true };
    } catch (e) {
      if (e instanceof AppError) return { ok: false, error: e.code };
      this.logger.error(e);
      return { ok: false, error: 'INTERNAL' };
    }
  }
}
