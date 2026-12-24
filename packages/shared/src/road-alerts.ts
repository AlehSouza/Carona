import type { RoadAlertType } from './enums.js';
import { distanceMeters, type LatLng, routeProgress } from './geo.js';

/** Quanto tempo cada alerta vale sem ninguém confirmar. */
export const ROAD_ALERT_MINUTES: Record<RoadAlertType, number> = { ACCIDENT: 60, TRAFFIC: 30, HAZARD: 90, CLOSURE: 240, WORKS: 480, FLOOD: 120 };
export const ROAD_ALERT_TONE: Record<RoadAlertType, 'danger' | 'warning' | 'info'> = { ACCIDENT: 'danger', TRAFFIC: 'warning', HAZARD: 'warning', CLOSURE: 'danger', WORKS: 'warning', FLOOD: 'info' };

const WARN_AHEAD_M = 800;
const WARN_AROUND_M = 400;
const ON_ROUTE_M = 45;

/** O próximo alerta no caminho. Sem rota, o mais perto em volta. */
export function nextRoadAlert<T extends LatLng>(alerts: readonly T[], position: LatLng, route: readonly LatLng[] = []): { alert: T; distanceM: number } | null {
  let best: { alert: T; distanceM: number } | null = null;
  const ahead = route.length > 1 ? routeProgress(route, position) : null;
  for (const alert of alerts) {
    let distanceM = distanceMeters(position, alert);
    if (distanceM > (ahead ? WARN_AHEAD_M : WARN_AROUND_M)) continue;
    if (ahead) {
      const at = routeProgress(ahead.remaining, alert);
      if (at.offRouteM > ON_ROUTE_M) continue;
      distanceM = Math.max(0, ahead.remainingM - at.remainingM);
      if (distanceM > WARN_AHEAD_M) continue;
    }
    if (!best || distanceM < best.distanceM) best = { alert, distanceM };
  }
  return best;
}

/** Miolo dos ícones (Lucide, licença ISC) para os mapas, que desenham os marcadores fora do React. */
export const ROAD_ALERT_SVG: Record<RoadAlertType, string> = {
  ACCIDENT: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
  TRAFFIC: '<path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8"/><path d="M7 14h.01"/><path d="M17 14h.01"/><rect width="18" height="8" x="3" y="10" rx="2"/><path d="M5 18v2"/><path d="M19 18v2"/>',
  HAZARD: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  CLOSURE: '<path d="m15 9-6 6"/><path d="M2.586 16.726A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2h6.624a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586z"/><path d="m9 9 6 6"/>',
  WORKS: '<path d="M16.05 10.966a5 2.5 0 0 1-8.1 0"/><path d="m16.923 14.049 4.48 2.04a1 1 0 0 1 .001 1.831l-8.574 3.9a2 2 0 0 1-1.66 0l-8.574-3.91a1 1 0 0 1 0-1.83l4.484-2.04"/><path d="M16.949 14.14a5 2.5 0 1 1-9.9 0L10.063 3.5a2 2 0 0 1 3.874 0z"/><path d="M9.194 6.57a5 2.5 0 0 0 5.61 0"/>',
  FLOOD: '<path d="M2 12q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 19q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 5q2.5 2 5 0t5 0 5 0 5 0"/>',
};
