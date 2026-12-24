import type { LatLng } from '@carona/shared';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

/** Centro inicial do mapa quando não há GPS: Avenida Paulista, São Paulo. */
export const DEFAULT_CENTER: LatLng = { lat: -23.5614, lng: -46.6559 };
export type LocationState = 'loading' | 'ready' | 'denied' | 'unavailable';
export type Fix = LatLng & { heading: number | null; speed: number | null };

const toFix = (l: Location.LocationObject): Fix => ({
  lat: l.coords.latitude, lng: l.coords.longitude,
  heading: l.coords.heading !== null && l.coords.heading >= 0 ? l.coords.heading : null, speed: l.coords.speed !== null && l.coords.speed >= 0 ? l.coords.speed : null,
});

/** Acompanha o GPS enquanto `enabled`. No navegador só funciona em HTTPS ou localhost. */
export function useLocation(enabled = true, highAccuracy = false) {
  const [state, setState] = useState<LocationState>('loading');
  const [position, setPosition] = useState<Fix | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let subscription: Location.LocationSubscription | undefined;
    let stopped = false;
    (async () => {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (stopped) return;
      if (!granted) return setState('denied');
      const sub = await Location.watchPositionAsync(
        { accuracy: highAccuracy ? Location.Accuracy.BestForNavigation : Location.Accuracy.Balanced, timeInterval: 3000, distanceInterval: highAccuracy ? 5 : 20 },
        (l) => { setPosition(toFix(l)); setState('ready'); },
        () => setState((s) => (s === 'ready' ? s : 'unavailable')),
      );
      if (stopped) sub.remove();
      else subscription = sub;
    })().catch(() => { if (!stopped) setState('unavailable'); });
    // Sem resposta do GPS em alguns segundos, a tela segue com escolha manual no mapa.
    const timer = setTimeout(() => setState((s) => (s === 'loading' ? 'unavailable' : s)), 8000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      subscription?.remove();
    };
  }, [enabled, highAccuracy, attempt]);

  const retry = useCallback(() => { setState('loading'); setAttempt((n) => n + 1); }, []);
  return { state, position, retry };
}
