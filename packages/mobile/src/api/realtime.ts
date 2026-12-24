import type { ClientEvents, ServerEvents } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { useSession } from '../auth/session';
import { API_URL, authTokens, refreshSession } from './client';

let socket: Socket<ServerEvents, ClientEvents> | null = null;
export const getSocket = () => socket;
const listeners = new Set<(s: typeof socket) => void>();

/** Mantém uma conexão enquanto há sessão. Ao reconectar, recarrega tudo o que pode ter mudado. */
export function useRealtimeConnection() {
  const signedIn = useSession((s) => s.user !== null);
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!signedIn) return;
    const s: Socket<ServerEvents, ClientEvents> = io(API_URL, { transports: ['websocket'], auth: (cb) => cb({ token: authTokens.get()?.accessToken }), reconnectionDelayMax: 5000 });
    let first = true;
    s.on('connect', () => {
      if (!first) void queryClient.invalidateQueries();
      first = false;
    });
    s.on('connect_error', (e) => {
      if (e.message === 'UNAUTHORIZED') void refreshSession().then((ok) => { if (ok) s.connect(); }).catch(() => setTimeout(() => s.connect(), 5000));
    });
    s.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') void refreshSession().then((ok) => { if (ok) s.connect(); }).catch(() => undefined);
    });
    const app = AppState.addEventListener('change', (state) => { if (state === 'active' && !s.connected) s.connect(); });
    socket = s;
    listeners.forEach((l) => l(s));
    return () => {
      app.remove();
      s.disconnect();
      socket = null;
      listeners.forEach((l) => l(null));
    };
  }, [signedIn, queryClient]);
}

function useSocket() {
  const [current, setCurrent] = useState(socket);
  useEffect(() => {
    setCurrent(socket);
    listeners.add(setCurrent);
    return () => { listeners.delete(setCurrent); };
  }, []);
  return current;
}

export function useSocketEvent<E extends keyof ServerEvents>(event: E, handler: ServerEvents[E]) {
  const current = useSocket();
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });
  useEffect(() => {
    if (!current) return;
    const listener = (...args: unknown[]) => (ref.current as (...a: unknown[]) => void)(...args);
    current.on(event, listener as never);
    return () => { current.off(event, listener as never); };
  }, [current, event]);
}

export function useConnected(): boolean {
  const current = useSocket();
  const [connected, setConnected] = useState(true);
  useEffect(() => {
    if (!current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const up = () => { clearTimeout(timer); setConnected(true); };
    // Quedas curtas são normais no celular; só avisa se durar.
    const down = () => { clearTimeout(timer); timer = setTimeout(() => setConnected(false), 3000); };
    if (!current.connected) down();
    current.on('connect', up);
    current.on('disconnect', down);
    return () => { clearTimeout(timer); current.off('connect', up); current.off('disconnect', down); };
  }, [current]);
  return connected;
}
