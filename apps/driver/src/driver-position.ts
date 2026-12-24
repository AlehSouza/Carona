import { api, DEFAULT_CENTER, getSocket, useConfig, useLocation } from '@carona/mobile';
import { bearingDegrees, decodePolyline, type LatLng, pathLength, pointAlong, type RideView } from '@carona/shared';
import * as KeepAwake from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';

const SIM_SPEED_MPS = 22;
const SEND_EVERY_MS = 3000;

/** GPS simulado: só existe quando a API está em modo de demonstração. */
export const useSimulation = create<{ on: boolean | null }>(() => ({ on: null }));

export function useDriverPosition(active: boolean, ride: RideView | null) {
  const { data: config } = useConfig();
  const choice = useSimulation((s) => s.on);
  const gps = useLocation(true, active);
  const noGps = gps.state === 'denied' || gps.state === 'unavailable';
  const canSimulate = config?.demoMode === true;
  const simulated = canSimulate && (choice ?? noGps);
  const [sim, setSim] = useState<LatLng & { heading: number | null }>({ ...DEFAULT_CENTER, heading: null });
  const real = gps.position;

  // A simulação parte do lugar real quando ele é conhecido.
  const anchored = useRef(false);
  useEffect(() => {
    if (real && !anchored.current) { anchored.current = true; setSim({ lat: real.lat, lng: real.lng, heading: null }); }
  }, [real]);

  const moving = ride?.status === 'ACCEPTED' || ride?.status === 'IN_PROGRESS';
  const leg = moving ? `${ride.id}-${ride.status}` : null;
  const simRef = useRef(sim);
  useEffect(() => { simRef.current = sim; }, [sim]);
  useEffect(() => {
    if (!simulated || !leg || !ride) return;
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const drive = (path: LatLng[]) => {
      const total = pathLength(path);
      const startedAt = Date.now();
      timer = setInterval(() => {
        const travelled = ((Date.now() - startedAt) / 1000) * SIM_SPEED_MPS;
        const next = pointAlong(path, travelled);
        setSim((prev) => ({ ...next, heading: travelled < total ? bearingDegrees(prev, next) : prev.heading }));
        if (travelled >= total) clearInterval(timer);
      }, 1000);
    };
    if (ride.status === 'IN_PROGRESS') drive(decodePolyline(ride.polyline));
    else {
      // A rota até o embarque é calculada pela API a partir da posição enviada.
      getSocket()?.emit('driver:location', simRef.current);
      api<RideView>('GET', `/driver/rides/${ride.id}`).then((r) => {
        if (!stopped) drive([simRef.current, ...(r.tracking?.polyline ? decodePolyline(r.tracking.polyline) : []), r.origin]);
      }, () => { if (!stopped) drive([simRef.current, ride.origin]); });
    }
    return () => { stopped = true; clearInterval(timer); };
  }, [simulated, leg]); // eslint-disable-line react-hooks/exhaustive-deps

  const position = simulated ? sim : real;
  const latest = useRef(position);
  useEffect(() => { latest.current = position; }, [position]);
  useEffect(() => {
    if (!active) return;
    const send = () => { if (latest.current) getSocket()?.volatile.emit('driver:location', { lat: latest.current.lat, lng: latest.current.lng, heading: latest.current.heading }); };
    send();
    const i = setInterval(send, simulated ? 1000 : SEND_EVERY_MS);
    return () => clearInterval(i);
  }, [active, simulated]);

  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    void KeepAwake.activateKeepAwakeAsync('driver').catch(() => undefined);
    return () => { void KeepAwake.deactivateKeepAwake('driver').catch(() => undefined); };
  }, [active]);

  return { position, simulated, canSimulate, gps: gps.state };
}
