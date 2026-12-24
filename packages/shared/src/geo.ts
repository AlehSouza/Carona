export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDegrees(a: LatLng, b: LatLng): number {
  const dLng = rad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Codificação de polilinha do Google, precisão 5 (a mesma de OSRM e Mapbox `polyline`). */
export function encodePolyline(points: readonly LatLng[]): string {
  let out = '';
  let prevLat = 0;
  let prevLng = 0;
  const write = (delta: number) => {
    let v = delta < 0 ? ~(delta << 1) : delta << 1;
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    out += String.fromCharCode(v + 63);
  };
  for (const p of points) {
    const lat = Math.round(p.lat * 1e5);
    const lng = Math.round(p.lng * 1e5);
    write(lat - prevLat);
    write(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return out;
}

export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const read = () => {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(i++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && i < encoded.length);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) {
    lat += read();
    lng += read();
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

export function pathLength(points: readonly LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceMeters(points[i - 1]!, points[i]!);
  return total;
}

export interface RouteProgress {
  /** Distância da posição até o ponto mais próximo da rota. */
  offRouteM: number;
  remainingM: number;
  /** Trecho que falta percorrer, começando na posição projetada. */
  remaining: LatLng[];
}

/** Projeta uma posição sobre a rota e devolve o que falta percorrer. */
export function routeProgress(route: readonly LatLng[], position: LatLng): RouteProgress {
  const last = route[route.length - 1];
  if (!last) return { offRouteM: Infinity, remainingM: 0, remaining: [] };
  if (route.length === 1) {
    const d = distanceMeters(position, last);
    return { offRouteM: d, remainingM: d, remaining: [position, last] };
  }
  const kx = Math.cos(rad(position.lat));
  let best = { d2: Infinity, index: 0, point: last };
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!;
    const b = route[i]!;
    const abx = (b.lng - a.lng) * kx;
    const aby = b.lat - a.lat;
    const apx = (position.lng - a.lng) * kx;
    const apy = position.lat - a.lat;
    const len2 = abx * abx + aby * aby;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (apx * abx + apy * aby) / len2));
    const d2 = (apx - t * abx) ** 2 + (apy - t * aby) ** 2;
    if (d2 < best.d2) {
      best = {
        d2,
        index: i,
        point: { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t },
      };
    }
  }
  const remaining = [best.point, ...route.slice(best.index)];
  return {
    offRouteM: distanceMeters(position, best.point),
    remainingM: pathLength(remaining),
    remaining,
  };
}

/** Ponto a `meters` do início do caminho (usado pela simulação de GPS da demonstração). */
export function pointAlong(points: readonly LatLng[], meters: number): LatLng {
  let left = meters;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const d = distanceMeters(a, b);
    if (left <= d && d > 0) {
      const t = left / d;
      return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
    }
    left -= d;
  }
  return points[points.length - 1] ?? { lat: 0, lng: 0 };
}
