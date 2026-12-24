import { Controller, Get, Headers, Res } from '@nestjs/common';
import type { PublicConfigView } from '@carona/shared';
import type { Response } from 'express';
import { collectDefaultMetrics, Gauge, register } from 'prom-client';
import { Public } from './auth.guard.js';
import { env, isProduction } from './config.js';
import { notFound } from './errors.js';
import { PrismaService } from './prisma.service.js';
import { RedisService } from './redis.service.js';

collectDefaultMetrics();
const ridesGauge = new Gauge({ name: 'carona_rides', help: 'Corridas por estado', labelNames: ['status'] });

@Public()
@Controller()
export class SystemController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get('health')
  async health(@Res() res: Response) {
    const check = (p: Promise<unknown>) => p.then(() => 'ok', () => 'falha');
    const [database, redis] = await Promise.all([check(this.prisma.$queryRaw`SELECT 1`), check(this.redis.client.ping())]);
    const ok = database === 'ok' && redis === 'ok';
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'falha', database, redis });
  }

  @Get('config')
  config(): PublicConfigView {
    const google = { web: env.GOOGLE_CLIENT_ID_WEB, ios: env.GOOGLE_CLIENT_ID_IOS, android: env.GOOGLE_CLIENT_ID_ANDROID };
    return {
      webUrl: env.PUBLIC_WEB_URL ?? null,
      demoMode: env.DEMO_MODE,
      paymentsSimulated: true,
      googleClientIds: Object.values(google).some(Boolean) ? google : null,
      map: { provider: env.MAPBOX_PUBLIC_TOKEN ? 'mapbox' : 'openfreemap', styleUrl: env.MAP_STYLE_URL ?? null, mapboxToken: env.MAPBOX_PUBLIC_TOKEN ?? null },
    };
  }

  @Get('metrics')
  async metrics(@Headers('authorization') auth: string | undefined, @Res() res: Response) {
    if (env.METRICS_TOKEN ? auth !== `Bearer ${env.METRICS_TOKEN}` : isProduction) throw notFound('Recurso');
    ridesGauge.reset();
    for (const g of await this.prisma.ride.groupBy({ by: ['status'], _count: true })) ridesGauge.set({ status: g.status }, g._count);
    res.type(register.contentType).send(await register.metrics());
  }
}
