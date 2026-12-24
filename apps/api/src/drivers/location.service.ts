import { Injectable } from '@nestjs/common';
import type { LatLng } from '@carona/shared';
import { RedisService } from '../common/redis.service.js';

export interface DriverLocation extends LatLng {
  heading: number | null;
  at: number;
}
const GEO_KEY = 'drivers:geo';
const locKey = (id: string) => `drivers:loc:${id}`;
/** Sem sinal há mais tempo que isso, o motorista não recebe ofertas nem aparece no mapa. */
export const FRESH_MS = 60_000;

/** Posição atual dos motoristas. Fica só no Redis: é volátil e muda a cada poucos segundos. */
@Injectable()
export class LocationService {
  constructor(private readonly redis: RedisService) {}

  async set(driverId: string, p: LatLng & { heading?: number | null }): Promise<DriverLocation> {
    const location: DriverLocation = { lat: p.lat, lng: p.lng, heading: p.heading ?? null, at: Date.now() };
    await this.redis.client
      .multi()
      .geoadd(GEO_KEY, p.lng, p.lat, driverId)
      .set(locKey(driverId), JSON.stringify(location), 'EX', 6 * 3600)
      .exec();
    return location;
  }
  get(driverId: string) {
    return this.redis.getJson<DriverLocation>(locKey(driverId));
  }
  async getMany(ids: string[]): Promise<Map<string, DriverLocation>> {
    if (ids.length === 0) return new Map();
    const raw = await this.redis.client.mget(ids.map(locKey));
    return new Map(raw.flatMap((r, i) => (r ? [[ids[i]!, JSON.parse(r) as DriverLocation] as const] : [])));
  }
  /** Tira do mapa e da busca, mas mantém a última posição para uma corrida em andamento. */
  async remove(driverId: string) {
    await this.redis.client.zrem(GEO_KEY, driverId);
  }
  async nearby(point: LatLng, radiusM: number, count: number): Promise<{ id: string; distanceM: number; location: DriverLocation }[]> {
    const rows = (await this.redis.client.geosearch(
      GEO_KEY, 'FROMLONLAT', point.lng, point.lat, 'BYRADIUS', radiusM, 'm', 'ASC', 'COUNT', count, 'WITHDIST',
    )) as [string, string][];
    const locations = await this.getMany(rows.map((r) => r[0]));
    return rows.flatMap(([id, dist]) => {
      const location = locations.get(id);
      return location && Date.now() - location.at < FRESH_MS ? [{ id, distanceM: Math.round(Number(dist)), location }] : [];
    });
  }
}
