import type { LatLng } from '@carona/shared';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useConfig } from '../api/queries';
import { DEFAULT_CENTER } from '../lib/location';
import { useTheme } from '../theme';
import { Badge } from '../ui/feedback';
import { MapFrame } from './map-frame';
import type { MapScene } from './types';

export type { MapCamera, MapMarker, MapScene } from './types';

interface Props { scene: MapScene; initialCenter?: LatLng | null; onPress?: (p: LatLng) => void; onMove?: (p: LatLng) => void; onDragStart?: () => void; onMarker?: (id: string) => void }

export function MapView({ scene, initialCenter, onPress, onMove, onDragStart, onMarker }: Props) {
  const t = useTheme();
  const { data } = useConfig();
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [center] = useState(initialCenter ?? DEFAULT_CENTER);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.map }]}>
      <MapFrame
        key={t.id} background={t.map} config={data ? { ...data.map, dark: t.dark, center, colors: { route: t.route, casing: t.dark ? '#000000' : '#FFFFFF', accent: t.primary, onAccent: t.onPrimary, background: t.map, tones: { danger: [t.dangerFill, t.onDanger], warning: [t.warningFill, t.onWarning], info: [t.infoFill, t.onInfo] } } } : null} scene={scene}
        onMessage={(m) => {
          if (m.type === 'ready') setReady(true);
          if (m.type === 'offline' || m.type === 'error') setOffline(true);
          if (m.type === 'press') onPress?.({ lat: m.lat, lng: m.lng });
          if (m.type === 'move') onMove?.({ lat: m.lat, lng: m.lng });
          if (m.type === 'marker') onMarker?.(m.id);
          if (m.type === 'dragstart') onDragStart?.();
        }}
      />
      {!ready && !offline && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={t.primary} size="large" /></View>}
      {offline && <View pointerEvents="none" style={{ position: 'absolute', top: '22%', alignSelf: 'center' }}><Badge label="Ruas do mapa indisponíveis agora" tone="warning" /></View>}
    </View>
  );
}
