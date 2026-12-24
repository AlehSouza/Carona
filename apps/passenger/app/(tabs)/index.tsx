import { Avatar, EmergencyButton, IconButton, Logo, type MapCamera, type MapMarker, MapView, Notice, PANEL_WIDTH, radius, RoadAlertLayer, Text, useConnected, useIsWide, useLocation, useRoadAlerts, useSession, useTheme } from '@carona/mobile';
import { decodePolyline, formatDistance, type LatLng, pointAlong, pathLength } from '@carona/shared';
import { useRouter } from 'expo-router';
import { ArrowLeft, LocateFixed } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBooking } from '@/booking';
import { HomeSheet } from '@/home-sheet';
import { FinishedPanel } from '@/panels/finished-panel';
import { QuotePanel } from '@/panels/quote-panel';
import { RidePanel } from '@/panels/ride-panel';
import { reversePlace, useActiveRide, useNearbyDrivers, useQuote } from '@/queries';

export default function Home() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const user = useSession((s) => s.user);
  const connected = useConnected();
  const { state: gps, position } = useLocation();
  const { origin, destination, finished, set, reset } = useBooking();
  const { ride, isPending } = useActiveRide();
  const quote = useQuote(ride || finished ? null : origin, destination);
  const [panelHeight, setPanelHeight] = useState(0);
  const [recenter, setRecenter] = useState(0);

  const phase = finished ? 'finished' : ride ? 'ride' : destination && origin ? 'quote' : 'idle';
  // A barra inferior sai de cena enquanto há preço, corrida ou recibo na tela.
  useEffect(() => { set({ mapInUse: phase !== 'idle' }); }, [phase, set]);
  const nearby = useNearbyDrivers(origin ?? position, phase === 'idle' || phase === 'quote');

  // O primeiro sinal de GPS vira o embarque sugerido, se a pessoa ainda não escolheu outro.
  const hasFix = position !== null;
  useEffect(() => {
    if (!position || useBooking.getState().origin) return;
    let stale = false;
    void reversePlace(position).catch(() => ({ lat: position.lat, lng: position.lng, label: 'Sua localização', address: '' })).then((p) => {
      if (!stale && !useBooking.getState().origin) set({ origin: { ...p, lat: position.lat, lng: position.lng } });
    });
    return () => { stale = true; };
  }, [hasFix]); // eslint-disable-line react-hooks/exhaustive-deps

  const { markers, route, camera } = useMemo(() => {
    const markers: MapMarker[] = [];
    let route: LatLng[] = [];
    let points: LatLng[] = [];
    let key = 'idle';
    const shown = phase === 'finished' ? finished : phase === 'ride' ? ride : null;
    if (shown) {
      const pickup = shown.status === 'ACCEPTED' || shown.status === 'ARRIVED' || shown.status === 'SEARCHING';
      markers.push({ id: 'origin', kind: 'origin', ...at(shown.origin), ...(pickup && { label: 'Ponto de embarque' }) });
      if (!pickup) markers.push({ id: 'destination', kind: 'destination', ...at(shown.destination), label: shown.destination.label });
      const tr = shown.tracking;
      route = tr?.polyline ? decodePolyline(tr.polyline) : shown.status === 'SEARCHING' || phase === 'finished' ? decodePolyline(shown.polyline) : [];
      if (tr) markers.push({ id: 'driver', kind: shown.vehicle?.type === 'MOTO' ? 'moto' : 'car', ...tr.position, heading: tr.heading });
      // Quanto falta para o carro chegar ao embarque, no meio do caminho dele.
      if (shown.status === 'ACCEPTED' && tr?.remainingM && tr.remainingM > 150 && route.length > 1) markers.push({ id: 'distance', kind: 'tag', ...pointAlong(route, pathLength(route) / 2), label: formatDistance(tr.remainingM) });
      points = shown.status === 'SEARCHING' ? [at(shown.origin)] : phase === 'finished' ? [at(shown.origin), at(shown.destination)] : [tr?.position ?? shown.origin, pickup ? at(shown.origin) : at(shown.destination)];
      if (shown.status === 'ARRIVED') points = [at(shown.origin)];
      // Reenquadra aos poucos, conforme o carro avança.
      key = `${shown.id}-${shown.status}-${tr ? Math.ceil((tr.remainingM ?? 0) / 400) : 'x'}`;
    } else if (phase === 'quote' && origin && destination) {
      markers.push({ id: 'origin', kind: 'origin', ...at(origin), label: origin.label }, { id: 'destination', kind: 'destination', ...at(destination), label: destination.label });
      route = quote.data ? decodePolyline(quote.data.polyline) : [];
      points = [...route, at(origin), at(destination)];
      key = `quote-${quote.data?.id ?? 'x'}`;
    } else {
      const focus = position ?? origin;
      if (position) markers.push({ id: 'me', kind: 'me', lat: position.lat, lng: position.lng });
      if (origin && (!position || Math.abs(origin.lat - position.lat) + Math.abs(origin.lng - position.lng) > 0.0006)) markers.push({ id: 'origin', kind: 'origin', ...at(origin), label: 'Embarque' });
      if (focus) points = [at(focus)];
      key = `idle-${focus ? 'fix' : 'none'}`;
    }
    if (!shown) nearby.data?.forEach((d) => markers.push({ id: `near-${d.id}`, kind: d.type === 'MOTO' ? 'moto' : 'car', lat: d.lat, lng: d.lng, heading: d.heading ?? parseInt(d.id.slice(0, 4), 16) % 360 }));
    const camera: MapCamera | undefined = points.length ? { key: `${key}-${recenter}-${Math.round(panelHeight / 16)}-${wide}`, points, zoom: 15.2 } : undefined;
    return { markers, route, camera };
  }, [phase, finished, ride, origin, destination, quote.data, position, nearby.data, recenter, panelHeight, wide]);

  // O passageiro só vê os alertas; quem marca são os motoristas.
  const inCar = phase === 'ride' && ride?.status === 'IN_PROGRESS' ? (ride.tracking?.position ?? null) : null;
  const road = useRoadAlerts({ at: inCar ?? position ?? origin, moving: inCar !== null, route });
  const hasNext = road.next !== null;
  const scene = useMemo(() => ({ markers: [...road.markers, ...markers], route, camera, padding: { bottom: panelHeight, left: wide ? PANEL_WIDTH + 24 : 0, top: insets.top + (hasNext ? 128 : phase === 'quote' ? 92 : 48) } }), [road.markers, phase, hasNext, markers, route, camera, panelHeight, wide, insets.top]);

  return (
    <View style={{ flex: 1 }}>
      <MapView scene={scene} onMarker={road.select} />
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 14, left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        {phase === 'idle' ? <View style={{ backgroundColor: t.surface, borderRadius: radius.pill, paddingHorizontal: 15, paddingVertical: 8, boxShadow: t.shadow }}><Logo size={19} /></View> : phase === 'quote' ? <IconButton icon={ArrowLeft} label="Voltar" onPress={reset} floating /> : (
          <Pressable accessibilityRole="button" accessibilityLabel="Sua conta" onPress={() => router.push('/profile')} style={{ borderRadius: 26, borderWidth: 3, borderColor: t.surface, boxShadow: t.shadow }}><Avatar name={user?.name ?? ''} size={46} /></Pressable>
        )}
        {phase === 'quote' && connected && origin && destination && (
          <Pressable accessibilityRole="button" accessibilityLabel={`De ${origin.label} para ${destination.label}. Trocar`} onPress={() => router.push({ pathname: '/search', params: { field: 'destination' } })} style={{ flexShrink: 1, minHeight: 46, justifyContent: 'center', backgroundColor: t.surface, borderRadius: radius.large, paddingHorizontal: 18, paddingVertical: 6, boxShadow: t.shadow }}>
            <Text variant="small" color="muted" numberOfLines={1}>{origin.label}</Text><Text variant="smallStrong" numberOfLines={1}>{destination.label}</Text>
          </Pressable>
        )}
        {!connected && <View style={{ flexShrink: 1 }}><Notice>Sem conexão. Tentando de novo…</Notice></View>}
        <View style={{ gap: 10 }}>
          <IconButton icon={LocateFixed} label="Centralizar o mapa" onPress={() => setRecenter((n) => n + 1)} floating />
          {phase === 'ride' && ride && ride.status !== 'SEARCHING' && <EmergencyButton ride={ride} at={inCar ?? position} />}
        </View>
      </View>
      <RoadAlertLayer road={road} top={insets.top + 76} />
      {phase === 'finished' && finished ? <FinishedPanel ride={finished} onClose={() => { set({ finished: null }); reset(); }} onRetry={() => set({ finished: null, origin: finished.origin, destination: finished.destination })} onHeight={setPanelHeight} />
        : phase === 'ride' && ride ? <RidePanel ride={ride} onHeight={setPanelHeight} />
        : phase === 'quote' ? <QuotePanel quote={quote} onHeight={setPanelHeight} />
        : <HomeSheet gps={gps} near={position} loading={isPending} onHeight={setPanelHeight} />}
    </View>
  );
}
const at = (p: LatLng): LatLng => ({ lat: p.lat, lng: p.lng });
