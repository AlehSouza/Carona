import { errorMessage, type LocationState, MapPanel, radius, Skeleton, Text, toast, useSession, useTheme } from '@carona/mobile';
import { firstName, type PlaceView } from '@carona/shared';
import { useRouter } from 'expo-router';
import { Clock, MapPin, Search } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useBooking } from '@/booking';
import { useRecentPlaces } from '@/queries';

export function IdlePanel({ gps, loading, onHeight }: { gps: LocationState; loading: boolean; onHeight: (h: number) => void }) {
  const t = useTheme();
  const router = useRouter();
  const { origin, set } = useBooking();
  const recent = useRecentPlaces();
  const name = useSession((s) => firstName(s.user?.name ?? ''));
  const noGps = !origin && (gps === 'denied' || gps === 'unavailable');
  const choose = (p: PlaceView) => {
    set({ destination: p });
    if (!origin) router.push({ pathname: '/search', params: { field: 'origin' } });
  };
  return (
    <MapPanel contentKey="idle" onHeight={onHeight}>
      <Text variant="title" accessibilityRole="header">Para onde vamos, {name}?</Text>
      <Pressable
        accessibilityRole="button" accessibilityLabel="Escolher destino" onPress={() => router.push({ pathname: '/search', params: { field: 'destination' } })}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 18, borderRadius: radius.medium, backgroundColor: t.sunken, opacity: pressed ? 0.8 : 1 })}
      >
        <Search size={21} color={t.primary} /><Text variant="strong" color="muted">Buscar destino</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/search', params: { field: 'origin' } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, minHeight: 40 }}>
        <MapPin size={19} color={noGps ? t.warning : t.primary} />
        {gps === 'loading' && !origin ? <Skeleton width="60%" /> : (
          <Text variant="small" color={noGps ? 'warning' : 'muted'} numberOfLines={2} style={{ flex: 1 }}>{origin ? `Embarque em ${origin.label}` : 'Não encontramos sua localização. Toque para informar o embarque.'}</Text>
        )}
      </Pressable>
      {loading || recent.isPending ? <View style={{ gap: 18, paddingHorizontal: 18 }}><Skeleton width="70%" /><Skeleton width="55%" /></View> : (recent.data?.length ?? 0) > 0 && (
        <View>
          {recent.data!.slice(0, 3).map((p) => (
            <Pressable key={p.label} accessibilityRole="button" accessibilityLabel={`Ir para ${p.label}`} onPress={() => choose(p)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: t.line, opacity: pressed ? 0.6 : 1 })}>
              <Clock size={19} color={t.muted} />
              <View style={{ flex: 1 }}><Text variant="strong" numberOfLines={1}>{p.label}</Text>{!!p.address && <Text variant="small" color="muted" numberOfLines={1}>{p.address}</Text>}</View>
            </Pressable>
          ))}
        </View>
      )}
      {recent.error && <Pressable accessibilityRole="button" onPress={() => void recent.refetch().then((r) => r.error && toast.error(errorMessage(r.error)))}><Text variant="small" color="muted">Não deu para carregar seus destinos recentes. Tocar para tentar de novo.</Text></Pressable>}
    </MapPanel>
  );
}
