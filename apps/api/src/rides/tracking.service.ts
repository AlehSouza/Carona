import { Injectable } from '@nestjs/common';
import { decodePolyline, encodePolyline, type LatLng, routeProgress, type TrackingView } from '@carona/shared';
import { RedisService } from '../common/redis.service.js';
import type { Ride } from '../generated/prisma/client.js';
import { type DriverLocation } from '../drivers/location.service.js';
import { GeoService, type Route } from '../geo/geo.service.js';

type TrackedRide = Pick<Ride, 'id' | 'status' | 'originLat' | 'originLng' | 'destLat' | 'destLng' | 'polyline' | 'distanceM' | 'durationS'>;
const OFF_ROUTE_M = 120;
const REROUTE_EVERY_S = 15;
const ROUTE_TTL_S = 6 * 3600;

/** Quanto falta para o embarque ou para o destino, a partir da posição do motorista. */
@Injectable()
export class TrackingService {
  constructor(
    private readonly redis: RedisService,
    private readonly geo: GeoService,
  ) {}

  async compute(ride: TrackedRide, loc: DriverLocation): Promise<TrackingView> {
    const base = { position: { lat: loc.lat, lng: loc.lng }, heading: loc.heading, updatedAt: new Date(loc.at).toISOString() };
    if (ride.status !== 'ACCEPTED' && ride.status !== 'IN_PROGRESS') return { ...base, polyline: null, remainingM: null, etaS: null };

    const leg = ride.status === 'ACCEPTED' ? 'pickup' : 'trip';
    const target: LatLng = leg === 'pickup' ? { lat: ride.originLat, lng: ride.originLng } : { lat: ride.destLat, lng: ride.destLng };
    const key = `ride:${ride.id}:route:${leg}`;
    let route = await this.redis.getJson<Pick<Route, 'polyline' | 'distanceM' | 'durationS'>>(key);
    route ??= leg === 'trip' ? { polyline: ride.polyline, distanceM: ride.distanceM, durationS: ride.durationS } : await this.reroute(key, loc, target);

    let progress = routeProgress(decodePolyline(route.polyline), loc);
    if (progress.offRouteM > OFF_ROUTE_M && (await this.redis.client.set(`${key}:lock`, '1', 'EX', REROUTE_EVERY_S, 'NX'))) {
      route = await this.reroute(key, loc, target);
      progress = routeProgress(decodePolyline(route.polyline), loc);
    }
    // A estimativa em linha reta já embute o desvio das ruas; a proporção preserva esse fator.
    const total = Math.max(1, routeProgress(decodePolyline(route.polyline), decodePolyline(route.polyline)[0] ?? target).remainingM);
    const ratio = Math.min(1, progress.remainingM / total);
    return {
      ...base,
      polyline: encodePolyline(progress.remaining),
      remainingM: Math.round(route.distanceM * ratio),
      etaS: Math.round(route.durationS * ratio),
    };
  }

  async clear(rideId: string) {
    await this.redis.client.del(`ride:${rideId}:route:pickup`, `ride:${rideId}:route:trip`);
  }

  private async reroute(key: string, from: LatLng, to: LatLng): Promise<Route> {
    const route = await this.geo.route(from, to);
    await this.redis.setJson(key, route, ROUTE_TTL_S);
    return route;
  }
}
