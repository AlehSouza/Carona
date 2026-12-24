import { api, Avatar, Badge, Button, EmergencyButton, errorMessage, IconButton, keys, type MapCamera, type MapMarker, MapPanel, MapView, Notice, PANEL_WIDTH, radius, RoadAlertButton, RoadAlertLayer, Row, Skeleton, Text, toast, useConnected, useIsWide, useRoadAlerts, useSession, useTheme } from '@carona/mobile';
import { decodePolyline, type DriverMeView, formatMoney, type LatLng } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChartNoAxesColumn, LocateFixed, Satellite } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDriverPosition, useSimulation } from './driver-position';
import { DriverFinishedPanel } from './panels/finished-panel';
import { OfferPanel } from './panels/offer-panel';
import { DriverRidePanel } from './panels/ride-panel';
import { useCurrent, useEarnings, useFinished } from './queries';

const at = (p: LatLng): LatLng => ({ lat: p.lat, lng: p.lng });

export function DriverHome({ driver }: { driver: DriverMeView }) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const client = useQueryClient();
  const user = useSession((s) => s.user);
  const connected = useConnected();
  const current = useCurrent(true);
  const finished = useFinished((s) => s.ride);
  const ride = current.data?.ride ?? null;
  const offer = driver.online && !ride && !finished ? (current.data?.offer ?? null) : null;
  const { position, elsewhere, simulated, canSimulate, gps } = useDriverPosition(current.isSuccess && (driver.online || ride !== null), ride);
  const today = useEarnings('day');
  const [panelHeight, setPanelHeight] = useState(0);
  const [recenter, setRecenter] = useState(0);
  const [busy, setBusy] = useState(false);
  const moto = driver.vehicle?.type === 'MOTO';

  const setOnline = async (online: boolean) => {
    if (online && !position) return toast.error(gps === 'denied' ? 'Libere a localização para ficar disponível.' : 'Ainda não encontramos sua localização.');
    setBusy(true);
    try {
      client.setQueryData(keys.driver, await api<{ driver: DriverMeView }>('POST', '/driver/availability', { body: { online, ...(online && position && { location: at(position) }) } }));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const { markers, route, camera } = useMemo(() => {
    const markers: MapMarker[] = [];
    let route: LatLng[] = [];
    let points: LatLng[] = position ? [at(position)] : [];
    let key = `idle-${position ? 'fix' : 'none'}`;
    if (position) markers.push({ id: 'self', kind: moto ? 'moto' : 'car', ...at(position), heading: position.heading });
    const trip = offer ?? ride;
    if (trip) {
      const toPickup = offer !== null || ride?.status === 'ACCEPTED' || ride?.status === 'ARRIVED';
      if (toPickup) markers.push({ id: 'origin', kind: 'origin', ...at(trip.origin), label: 'Embarque' });
      if (offer || !toPickup) markers.push({ id: 'destination', kind: 'destination', ...at(trip.destination), label: 'Destino' });
      if (offer) { route = decodePolyline(offer.polyline); points = [...(position ? [at(position)] : []), ...route, at(offer.origin), at(offer.destination)]; key = `offer-${offer.id}`; } else if (ride) {
        route = ride.tracking?.polyline ? decodePolyline(ride.tracking.polyline) : [];
        const target = at(toPickup ? ride.origin : ride.destination);
        points = ride.status === 'ARRIVED' || !position ? [target] : [at(position), target];
        key = `${ride.id}-${ride.status}-${Math.ceil((ride.tracking?.remainingM ?? 0) / 300)}`;
      }
    }
    const camera: MapCamera | undefined = points.length ? { key: `${key}-${recenter}-${Math.round(panelHeight / 16)}-${wide}`, points, zoom: 15.5 } : undefined;
    return { markers, route, camera };
  }, [position, offer, ride, moto, recenter, panelHeight, wide]);
  const road = useRoadAlerts({ at: position, moving: driver.online || ride !== null, route });
  const hasNext = road.next !== null;
  const scene = useMemo(() => ({ markers: [...road.markers, ...markers], route, camera, padding: { bottom: panelHeight, left: wide ? PANEL_WIDTH + 24 : 0, top: insets.top + (hasNext ? 128 : 48) } }), [road.markers, hasNext, markers, route, camera, panelHeight, wide, insets.top]);

  const refresh = () => void current.refetch();
  return (
    <View style={{ flex: 1 }}>
      <MapView scene={scene} onMarker={road.select} />
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 14, left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Sua conta" onPress={() => router.push('/profile')} style={{ borderRadius: 26, borderWidth: 3, borderColor: t.surface, boxShadow: t.shadow }}><Avatar name={user?.name ?? ''} size={46} /></Pressable>
        <View style={{ alignItems: 'center', gap: 8, flexShrink: 1 }}>
          {!connected && <Notice>Sem conexão. Tentando de novo…</Notice>}
          {connected && elsewhere && <Notice>Sua localização está vindo de outro aparelho.</Notice>}
          {connected && !elsewhere && simulated && <Badge label="GPS simulado" tone="warning" />}
        </View>
        <View style={{ gap: 10 }}>
          <IconButton icon={LocateFixed} label="Centralizar o mapa" onPress={() => setRecenter((n) => n + 1)} floating />
          <RoadAlertButton road={road} />
          {(ride || driver.online) && <EmergencyButton ride={ride} at={position} />}
        </View>
      </View>
      <RoadAlertLayer road={road} top={insets.top + 76} canReport located={position !== null && (driver.online || ride !== null)} />
      {ride ? <DriverRidePanel ride={ride} onHeight={setPanelHeight} onChange={(r) => current.patch(() => ({ ride: r, offer: null }))} onRefresh={refresh} />
        : finished ? <DriverFinishedPanel ride={finished} onHeight={setPanelHeight} onClose={() => useFinished.setState({ ride: null })} />
        : offer ? <OfferPanel key={offer.id} offer={offer} onHeight={setPanelHeight} onAccepted={(r) => current.patch(() => ({ ride: r, offer: null }))} onClosed={() => current.patch((c) => ({ ...c, offer: null }))} />
        : (
          <MapPanel contentKey={driver.online ? 'online' : 'offline'} onHeight={setPanelHeight} footer={<Button label={driver.online ? 'Ficar indisponível' : 'Ficar disponível'} kind={driver.online ? 'secondary' : 'primary'} loading={busy} onPress={() => void setOnline(!driver.online)} />}>
            <View style={{ gap: 3 }}>
              <Text variant="title" accessibilityRole="header">{driver.online ? 'Você está disponível' : 'Você está indisponível'}</Text>
              <Text color="muted">{driver.online ? 'As corridas próximas aparecem aqui. Mantenha o app aberto.' : 'Fique disponível para receber corridas.'}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push('/earnings')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.sunken, borderRadius: radius.medium, padding: 15, opacity: pressed ? 0.8 : 1 })}>
              <ChartNoAxesColumn size={22} color={t.primary} />
              <View style={{ flex: 1 }}><Text variant="small" color="muted">Ganhos de hoje</Text>{today.data ? <Text variant="title">{formatMoney(today.data.earningCents)}</Text> : <Skeleton width={110} height={24} />}</View>
              {today.data && <Text variant="small" color="muted">{today.data.rides} {today.data.rides === 1 ? 'viagem' : 'viagens'}</Text>}
            </Pressable>
            {canSimulate && <View style={{ marginHorizontal: -16, marginVertical: -8 }}><Row first icon={Satellite} title="Simular GPS" detail="Demonstração: o carro anda sozinho pela rota" right={<Switch accessibilityLabel="Simular GPS" value={simulated} onValueChange={(on) => useSimulation.setState({ on })} trackColor={{ true: t.primary, false: t.line }} thumbColor="#FFFFFF" {...{ activeThumbColor: '#FFFFFF' }} />} /></View>}
          </MapPanel>
        )}
    </View>
  );
}
