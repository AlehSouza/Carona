import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { env } from './common/config.js';
import { corsOrigin } from './common/cors.js';
import { RedisIoAdapter } from './realtime/redis-io.adapter.js';

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.enableCors({ origin: corsOrigin, maxAge: 600 });
  app.useBodyParser('json', { limit: '64kb' });
  app.useWebSocketAdapter(new RedisIoAdapter(app));
  app.enableShutdownHooks();
  return app;
}
