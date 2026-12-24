'use client';
import type { AdminLiveView, PublicConfigView, ServerEvents, UserView } from '@carona/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { request } from './api';

interface Boot { token: string; user: UserView; config: PublicConfigView }
const boot = () => request<Boot>('/api/socket-token');
const Context = createContext<{ connected: boolean; user?: UserView; config?: PublicConfigView }>({ connected: false });
export const useRealtime = () => useContext(Context);

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);
  const { data } = useQuery({ queryKey: ['boot'], queryFn: boot, staleTime: Infinity });
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_API_URL || `${window.location.protocol}//${window.location.hostname}:3333`;
    const socket: Socket<ServerEvents> = io(url, { transports: ['websocket'], auth: (cb) => { boot().then((b) => cb({ token: b.token, channel: 'admin' }), () => cb({})); } });
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pending: ReturnType<typeof setTimeout> | undefined;
    socket.on('connect', () => { setConnected(true); void client.invalidateQueries({ queryKey: ['admin', 'live'] }); void client.invalidateQueries({ queryKey: ['admin', 'emergencies'] }); });
    socket.on('disconnect', () => setConnected(false));
    // Recusa do servidor não é reconectada sozinha pelo Socket.IO.
    socket.on('connect_error', () => { if (!socket.active) retry = setTimeout(() => socket.connect(), 5000); });
    socket.on('admin:ride', () => {
      // Várias mudanças seguidas viram uma só atualização.
      pending ??= setTimeout(() => { pending = undefined; for (const k of ['live', 'overview', 'rides']) void client.invalidateQueries({ queryKey: ['admin', k] }); }, 400);
    });
    socket.on('admin:emergency', () => void client.invalidateQueries({ queryKey: ['admin', 'emergencies'] }));
    const alerts = () => void client.invalidateQueries({ queryKey: ['admin', 'live'] });
    socket.on('admin:alert', alerts);
    socket.on('alert:updated', alerts);
    socket.on('alert:removed', alerts);
    socket.on('admin:driver-location', ({ id, lat, lng, heading }) => {
      const live = client.getQueryData<AdminLiveView>(['admin', 'live']);
      if (live && !live.drivers.some((d) => d.id === id)) void client.invalidateQueries({ queryKey: ['admin', 'live'] });
      else client.setQueryData<AdminLiveView>(['admin', 'live'], (v) => v && { ...v, drivers: v.drivers.map((d) => (d.id === id ? { ...d, position: { lat, lng }, heading } : d)) });
    });
    return () => { clearTimeout(retry); clearTimeout(pending); socket.disconnect(); };
  }, [client]);
  return <Context.Provider value={{ connected, ...(data && { user: data.user, config: data.config }) }}>{children}</Context.Provider>;
}
