import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import type { ServerOptions } from 'socket.io';
import { env } from '../common/config.js';
import { corsOrigin } from '../common/cors.js';

export class RedisIoAdapter extends IoAdapter {
  private readonly pub = new Redis(env.REDIS_URL);
  private readonly sub = this.pub.duplicate();
  constructor(app: INestApplicationContext) {
    super(app);
  }
  override createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, { ...options, cors: { origin: corsOrigin }, maxHttpBufferSize: 16_384 } as ServerOptions);
    server.adapter(createAdapter(this.pub, this.sub, { key: `${env.REDIS_PREFIX}:io` }));
    return server;
  }
  override async dispose() {
    await Promise.all([this.pub.quit(), this.sub.quit()]);
  }
}
