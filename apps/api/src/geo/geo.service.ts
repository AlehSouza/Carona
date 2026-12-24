import { Injectable, Logger } from '@nestjs/common';
import { distanceMeters, encodePolyline, type LatLng, type PlaceView, type RouteSource } from '@carona/shared';
import { env } from '../common/config.js';
import { AppError } from '../common/errors.js';
import { RedisService } from '../common/redis.service.js';

export interface Route {
  distanceM: number;
  durationS: number;
  polyline: string;
  source: RouteSource;
}

const TIMEOUT_MS = 4000;
/** Ruas são em média 35% mais longas que a linha reta; 24 km/h é um trânsito urbano típico. */
const DETOUR = 1.35;
const CITY_SPEED_MPS = 24 / 3.6;

/**
 * Endereços e rotas. Usa Mapbox quando há token; senão, serviços abertos do OpenStreetMap
 * (Photon e OSRM). As instâncias públicas padrão servem só para desenvolvimento.
 */
@Injectable()
export class GeoService {
  private readonly logger = new Logger('Geo');
  constructor(private readonly redis: RedisService) {}

  estimate(a: LatLng, b: LatLng): Route {
    const distanceM = Math.round(distanceMeters(a, b) * DETOUR);
    return { distanceM, durationS: Math.max(60, Math.round(distanceM / CITY_SPEED_MPS)), polyline: encodePolyline([a, b]), source: 'estimate' };
  }

  async route(a: LatLng, b: LatLng): Promise<Route> {
    const key = `geo:route:${[a, b].map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';')}`;
    const cached = await this.redis.getJson<Route>(key);
    if (cached) return cached;
    const path = `${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=polyline`;
    try {
      // OSRM e Mapbox Directions compartilham o mesmo formato de resposta.
      const url = env.MAPBOX_TOKEN
        ? `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${path}&access_token=${env.MAPBOX_TOKEN}`
        : `${env.OSRM_URL}/route/v1/driving/${path}`;
      const data = await this.fetchJson<{ routes?: { distance: number; duration: number; geometry: string }[] }>(url);
      const r = data.routes?.[0];
      if (!r) throw new Error('sem rota');
      const route: Route = {
        distanceM: Math.round(r.distance), durationS: Math.max(60, Math.round(r.duration)), polyline: r.geometry, source: env.MAPBOX_TOKEN ? 'mapbox' : 'osrm',
      };
      await this.redis.setJson(key, route, 600);
      return route;
    } catch (e) {
      this.logger.warn(`Rota indisponível, usando estimativa: ${(e as Error).message}`);
      return this.estimate(a, b);
    }
  }

  async autocomplete(q: string, near?: LatLng): Promise<PlaceView[]> {
    const key = `geo:q:${q.toLowerCase()}:${near ? `${near.lat.toFixed(1)},${near.lng.toFixed(1)}` : ''}`;
    return this.places(key, () => {
      if (env.MAPBOX_TOKEN) {
        const p = new URLSearchParams({ q, autocomplete: 'true', country: 'br', language: 'pt', limit: '6', access_token: env.MAPBOX_TOKEN });
        if (near) p.set('proximity', `${near.lng},${near.lat}`);
        return this.mapbox(`forward?${p}`);
      }
      const p = new URLSearchParams({ q, limit: '6', bbox: '-74,-34,-34,6' });
      if (near) { p.set('lat', String(near.lat)); p.set('lon', String(near.lng)); }
      return this.photon(`api?${p}`);
    });
  }

  async reverse(point: LatLng): Promise<PlaceView> {
    const key = `geo:r:${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
    const [place] = await this.places(key, () => env.MAPBOX_TOKEN
      ? this.mapbox(`reverse?${new URLSearchParams({ longitude: String(point.lng), latitude: String(point.lat), language: 'pt', limit: '1', types: 'address,street', access_token: env.MAPBOX_TOKEN })}`)
      : this.photon(`reverse?${new URLSearchParams({ lat: String(point.lat), lon: String(point.lng), limit: '1' })}`),
    ).catch(() => []);
    // Mantém a coordenada escolhida pela pessoa: o endereço é só o rótulo.
    return { label: place?.label ?? 'Ponto no mapa', address: place?.address ?? '', ...point };
  }

  private async places(key: string, load: () => Promise<PlaceView[]>): Promise<PlaceView[]> {
    const cached = await this.redis.getJson<PlaceView[]>(key);
    if (cached) return cached;
    try {
      const places = await load();
      await this.redis.setJson(key, places, 86_400);
      return places;
    } catch (e) {
      this.logger.warn(`Busca de endereços indisponível: ${(e as Error).message}`);
      throw new AppError('GEOCODER_UNAVAILABLE', 'A busca de endereços está indisponível. Marque o ponto no mapa.', 503);
    }
  }

  private async mapbox(path: string): Promise<PlaceView[]> {
    const data = await this.fetchJson<{
      features: { geometry: { coordinates: [number, number] }; properties: { name: string; place_formatted?: string } }[];
    }>(`https://api.mapbox.com/search/geocode/v6/${path}`);
    return data.features.map((f) => ({
      label: f.properties.name, address: f.properties.place_formatted ?? '', lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
    }));
  }

  private async photon(path: string): Promise<PlaceView[]> {
    const data = await this.fetchJson<{
      features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }[];
    }>(`${env.PHOTON_URL}/${path}`);
    return data.features.map(({ geometry, properties: p }) => {
      const street = [p['street'], p['housenumber']].filter(Boolean).join(', ');
      const label = p['name'] ?? (street || (p['district'] ?? p['city'] ?? 'Local'));
      const parts = [street, p['district'], p['city'], p['state']].filter((v) => v && v !== label);
      return { label, address: [...new Set(parts)].join(', '), lng: geometry.coordinates[0], lat: geometry.coordinates[1] };
    });
  }

  private async fetchJson<T>(url: string): Promise<T> {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'carona-api' } });
    // Não inclui a URL no erro: ela pode carregar o token do provedor.
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  }
}
