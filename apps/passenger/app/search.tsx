import { ErrorState, errorMessage, fonts, IconButton, radius, Row, RowGroup, SkeletonList, Text, toast, useGoBack, useLocation, useFontSize, useTheme } from '@carona/mobile';
import type { PlaceView } from '@carona/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Clock, LocateFixed, Map as MapIcon, MapPin, SearchX } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBooking } from '@/booking';
import { reversePlace, usePlaceSearch, useRecentPlaces } from '@/queries';

type FieldName = 'origin' | 'destination';

export default function SearchScreen() {
  const t = useTheme();
  const fontSize = useFontSize(16);
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ field?: FieldName }>();
  const { origin, destination, set } = useBooking();
  const { state: gps, position } = useLocation();
  const [field, setField] = useState<FieldName>(params.field === 'origin' ? 'origin' : 'destination');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const recent = useRecentPlaces();
  const results = usePlaceSearch(query, position ?? origin);

  // Espera a pessoa parar de digitar antes de consultar.
  useEffect(() => { const i = setTimeout(() => setQuery(text.trim()), 350); return () => clearTimeout(i); }, [text]);

  const choose = (place: PlaceView) => {
    set({ [field]: place });
    setText('');
    const other = field === 'origin' ? destination : origin;
    if (other) router.dismissTo('/');
    else setField(field === 'origin' ? 'destination' : 'origin');
  };
  const useHere = async () => {
    if (!position) return toast.error(gps === 'denied' ? 'Libere a localização nas configurações do aparelho.' : 'Sua localização não está disponível. Marque no mapa.');
    choose(await reversePlace(position).catch(() => ({ lat: position.lat, lng: position.lng, label: 'Sua localização', address: '' })));
  };
  const input = (name: FieldName, label: string, value: PlaceView | null, color: string) => {
    const on = field === name;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 15, borderRadius: radius.medium, borderWidth: 1.5, borderColor: on ? t.primary : t.line, backgroundColor: t.surface }}>
        <View style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 4, borderColor: color }} />
        <TextInput
          accessibilityLabel={label} placeholder={on && value ? value.label : label} placeholderTextColor={t.muted} value={on ? text : (value?.label ?? '')} onChangeText={setText} autoFocus={on} onFocus={() => { if (!on) { setField(name); setText(''); } }} autoCorrect={false} returnKeyType="search"
          style={[{ flex: 1, minWidth: 0, height: 50, fontSize, color: t.ink, fontFamily: fonts.medium }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
      </View>
    );
  };
  const searching = query.length >= 3;
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', flex: 1 }}>
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, gap: 14, paddingBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><IconButton icon={ArrowLeft} label="Voltar" onPress={goBack} floating /><Text variant="heading" accessibilityRole="header">Seu trajeto</Text></View>
          <View style={{ gap: 8 }}>{input('origin', 'Onde você está?', origin, t.primary)}{input('destination', 'Para onde vai?', destination, t.route)}</View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 10, gap: 14, paddingBottom: insets.bottom + 24 }}>
          {searching && (results.isPending ? <SkeletonList rows={4} /> : results.error ? <ErrorState message={errorMessage(results.error)} onRetry={() => void results.refetch()} />
            : results.data.length === 0 ? <RowGroup><Row first icon={SearchX} title="Nenhum endereço encontrado" detail="Tente o nome da rua com o bairro, ou marque no mapa." /></RowGroup>
            : <RowGroup>{results.data.map((p, i) => <Row key={`${p.lat},${p.lng},${i}`} first={i === 0} icon={MapPin} title={p.label} detail={p.address} onPress={() => choose(p)} right={null} />)}</RowGroup>)}
          <RowGroup>
            {field === 'origin' && <Row first icon={LocateFixed} title="Usar minha localização" onPress={() => void useHere()} right={null} />}
            <Row first={field !== 'origin'} icon={MapIcon} title="Marcar no mapa" onPress={() => router.push({ pathname: '/pick', params: { field } })} />
          </RowGroup>
          {!searching && (recent.data?.length ?? 0) > 0 && <RowGroup>{recent.data!.map((p, i) => <Row key={p.label} first={i === 0} icon={Clock} title={p.label} detail={p.address} onPress={() => choose(p)} right={null} />)}</RowGroup>}
        </ScrollView>
      </View>
    </View>
  );
}
