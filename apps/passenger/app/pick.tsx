import { Button, DEFAULT_CENTER, IconButton, MapPanel, MapView, PANEL_WIDTH, Skeleton, Text, useGoBack, useIsWide, useLocation, useTheme } from '@carona/mobile';
import type { LatLng, PlaceView } from '@carona/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, LocateFixed } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBooking } from '@/booking';
import { reversePlace } from '@/queries';

/** O pino fica parado e o mapa anda por baixo: dá precisão sem o dedo cobrir o ponto. */
export default function PickScreen() {
  const t = useTheme();
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const { field } = useLocalSearchParams<{ field: 'origin' | 'destination' }>();
  const { origin, destination, set } = useBooking();
  const { position } = useLocation();
  const [start] = useState<LatLng>(() => (field === 'origin' ? origin : destination) ?? origin ?? position ?? DEFAULT_CENTER);
  const [camera, setCamera] = useState({ key: 'start', points: [{ lat: start.lat, lng: start.lng }], zoom: 16 });
  const [point, setPoint] = useState<LatLng>(start);
  const [place, setPlace] = useState<PlaceView | null>(null);
  const [panelHeight, setPanelHeight] = useState(170);

  useEffect(() => {
    let stale = false;
    setPlace(null);
    const timer = setTimeout(() => {
      reversePlace(point).catch(() => ({ ...point, label: 'Ponto no mapa', address: '' })).then((p) => { if (!stale) setPlace({ ...p, lat: point.lat, lng: point.lng }); }, () => undefined);
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [point]);

  const left = wide ? PANEL_WIDTH + 24 : 0;
  const bottom = wide ? 0 : panelHeight;
  const scene = useMemo(() => ({ markers: position ? [{ id: 'me', kind: 'me' as const, lat: position.lat, lng: position.lng }] : [], camera: { ...camera, key: `${camera.key}-${bottom}-${left}` }, padding: { left, bottom }, reportCenter: true }), [camera, position, left, bottom]);
  const color = field === 'origin' ? t.primary : t.route;
  const confirm = () => {
    if (!place) return;
    set({ [field]: place });
    const other = field === 'origin' ? destination : origin;
    if (other) router.dismissTo('/');
    else router.replace({ pathname: '/search', params: { field: field === 'origin' ? 'destination' : 'origin' } });
  };
  return (
    <View style={{ flex: 1 }}>
      <MapView scene={scene} initialCenter={start} onMove={setPoint} />
      <View pointerEvents="none" style={{ position: 'absolute', left, right: 0, top: 0, bottom, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', transform: [{ translateY: -23 }] }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFF', borderWidth: 9, borderColor: color, boxShadow: t.shadow }} /><View style={{ width: 3, height: 16, backgroundColor: color }} />
        </View>
      </View>
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 14, left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between' }}>
        <IconButton icon={ArrowLeft} label="Voltar" onPress={goBack} floating />
        {position && <IconButton icon={LocateFixed} label="Ir para minha localização" onPress={() => setCamera({ key: `me-${Date.now()}`, points: [{ lat: position.lat, lng: position.lng }], zoom: 16.5 })} floating />}
      </View>
      <MapPanel contentKey="pick" onHeight={setPanelHeight} footer={<Button label={field === 'origin' ? 'Confirmar embarque' : 'Confirmar destino'} onPress={confirm} disabled={!place} />}>
        <View style={{ gap: 4, minHeight: 62 }}>
          <Text variant="small" color="muted">{field === 'origin' ? 'Embarque' : 'Destino'}. Arraste o mapa para ajustar.</Text>
          {place ? <><Text variant="heading" numberOfLines={1}>{place.label}</Text>{!!place.address && <Text variant="small" color="muted" numberOfLines={1}>{place.address}</Text>}</> : <Skeleton width="70%" height={20} />}
        </View>
      </MapPanel>
    </View>
  );
}
