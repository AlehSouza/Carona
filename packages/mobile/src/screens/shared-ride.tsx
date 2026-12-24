import { decodePolyline, formatDistance, formatPlate, formatRating, formatTime, RIDE_STATUS_LABEL, type SharedRideView } from '@carona/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { CircleCheck, CircleX, Link2Off } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '../api/client';
import { errorMessage } from '../lib/form';
import { MapView } from '../map/map-view';
import type { MapMarker } from '../map/types';
import { radius, useIsWide, useTheme } from '../theme';
import { Avatar, EmptyState, ErrorState, RatingText, SkeletonList } from '../ui/feedback';
import { Logo } from '../ui/logo';
import { MapPanel, PANEL_WIDTH } from '../ui/panel';
import { Text } from '../ui/text';
import { RoutePlaces } from './ride-parts';

/** Página pública do link de acompanhar: não pede conta e mostra só o necessário. */
export function SharedRideScreen() {
  const t = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [height, setHeight] = useState(0);
  const { data: ride, error, refetch } = useQuery({
    queryKey: ['shared', token], queryFn: () => api<SharedRideView>('GET', `/shared/${encodeURIComponent(token)}`, { anonymous: true }),
    refetchInterval: (q) => (q.state.data?.endedAt || (q.state.error instanceof ApiError && q.state.error.status === 404) ? false : 3000), retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 3,
  });
  const gone = error instanceof ApiError && error.status === 404;
  const scene = useMemo(() => {
    const markers: MapMarker[] = [];
    if (!ride?.origin || !ride.destination) return { markers };
    const { origin, destination, tracking } = ride;
    const pickup = ride.status !== 'IN_PROGRESS';
    markers.push({ id: 'origin', kind: 'origin', lat: origin.lat, lng: origin.lng, ...(pickup && { label: 'Embarque' }) }, { id: 'destination', kind: 'destination', lat: destination.lat, lng: destination.lng, label: destination.label });
    if (tracking) markers.push({ id: 'driver', kind: ride.vehicle?.type === 'MOTO' ? 'moto' : 'car', ...tracking.position, heading: tracking.heading });
    const route = decodePolyline(tracking?.polyline ?? ride.polyline ?? '');
    return { markers, route, camera: { key: `${ride.status}-${tracking ? Math.ceil((tracking.remainingM ?? 0) / 800) : 'x'}-${Math.round(height / 16)}-${wide}`, points: [tracking?.position ?? origin, pickup ? origin : destination] }, padding: { bottom: height, left: wide ? PANEL_WIDTH + 24 : 0, top: insets.top + 48 } };
  }, [ride, height, wide, insets.top]);

  const eta = ride?.tracking?.etaS ?? null;
  const title = !ride ? '' : ride.endedAt ? (ride.status === 'COMPLETED' ? `${ride.sharedBy} chegou ao destino` : 'Esta corrida foi cancelada') : ride.status === 'IN_PROGRESS' ? (eta !== null ? `${ride.sharedBy} chega às ${formatTime(new Date(Date.now() + eta * 1000).toISOString())}` : `${ride.sharedBy} está em viagem`) : RIDE_STATUS_LABEL[ride.status];
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {ride && !ride.endedAt && !gone && <MapView scene={scene} initialCenter={ride.origin} />}
      <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 16, left: 18, backgroundColor: t.surface, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8, boxShadow: t.shadow }}><Logo size={22} /></View>
      {gone ? <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}><EmptyState icon={Link2Off} title="Este link não vale mais" detail="A corrida acabou ou quem enviou parou de compartilhar." /></View>
        : ride?.endedAt ? <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}><EmptyState icon={ride.status === 'COMPLETED' ? CircleCheck : CircleX} title={title} detail={`Às ${formatTime(ride.endedAt)}. O acompanhamento terminou.`} /></View>
        : !ride ? <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>{error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} /> : <SkeletonList rows={3} />}</View> : (
          <MapPanel contentKey={ride.status} onHeight={setHeight}>
            <View accessibilityLiveRegion="polite" style={{ gap: 3 }}>
              <Text variant="title" accessibilityRole="header">{title}</Text>
              <Text color="muted">{error ? 'Sem conexão. Tentando de novo…' : ride.status === 'IN_PROGRESS' && ride.tracking?.remainingM ? `Faltam ${formatDistance(ride.tracking.remainingM)}` : `Corrida de ${ride.sharedBy}`}</Text>
            </View>
            {ride.driver && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Avatar name={ride.driver.name} size={52} photoUrl={ride.driver.photoUrl} /><View style={{ flex: 1 }}><Text variant="small" color="muted">Motorista</Text><Text variant="heading">{ride.driver.name}</Text></View><RatingText value={formatRating(ride.driver.ratingAvg)} /></View>}
            {ride.vehicle && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: t.sunken, borderRadius: radius.medium, padding: 14 }}>
                <View style={{ flex: 1 }}><Text variant="strong">{ride.vehicle.make} {ride.vehicle.model}</Text><Text variant="small" color="muted">{ride.vehicle.color}</Text></View>
                <Text variant="heading" accessibilityLabel={`Placa ${ride.vehicle.plate}`} style={{ letterSpacing: 1.2 }}>{formatPlate(ride.vehicle.plate)}</Text>
              </View>
            )}
            {ride.origin && ride.destination && <RoutePlaces origin={ride.origin} destination={ride.destination} compact />}
          </MapPanel>
        )}
    </View>
  );
}
