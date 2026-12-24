import { api, errorMessage, IconButton, keys, type LocationState, PANEL_WIDTH, radius, Skeleton, TAB_BAR_SPACE, Text, toast, useIsWide, useTheme } from '@carona/mobile';
import { distanceMeters, formatDistance, formatMoney, formatSchedule, type LatLng, type PlaceView, type TrustedContactView } from '@carona/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CalendarClock, ChevronDown, ChevronRight, Clock, CreditCard, type LucideIcon, MapPin, Search, ShieldCheck, TicketPercent, TriangleAlert, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBooking } from './booking';
import { CategoryArt, Tile, useStartRide } from './category-tile';
import { useCategories, useCoupons, useRecentPlaces, useReservations, useUnpaidRide } from './queries';

/** Quanto do mapa fica à mostra acima da folha. */
const MAP_PEEK = 176;

export function HomeSheet({ gps, near, loading, onHeight }: { gps: LocationState; near: LatLng | null; loading: boolean; onHeight: (h: number) => void }) {
  const t = useTheme();
  const router = useRouter();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { origin, set } = useBooking();
  const recent = useRecentPlaces();
  const categories = useCategories();
  const start = useStartRide();
  const noGps = !origin && (gps === 'denied' || gps === 'unavailable');
  const choose = (p: PlaceView) => {
    set({ destination: p });
    if (!origin) router.push({ pathname: '/search', params: { field: 'origin' } });
  };
  return (
    <View
      onLayout={(e) => onHeight(wide ? 0 : e.nativeEvent.layout.height)}
      style={[
        { position: 'absolute', backgroundColor: t.background, overflow: 'hidden', boxShadow: t.shadow },
        wide ? { left: 24, top: 86, width: PANEL_WIDTH, maxHeight: height - 110, borderRadius: radius.large } : { left: 0, right: 0, bottom: 0, top: insets.top + MAP_PEEK, borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large },
      ]}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 18, paddingTop: 12, gap: 16, paddingBottom: wide ? 20 : Math.max(insets.bottom, 14) + TAB_BAR_SPACE }}>
        <Pressable accessibilityRole="button" accessibilityLabel={origin ? `Embarque em ${origin.label}. Trocar` : 'Informar o embarque'} onPress={() => router.push({ pathname: '/search', params: { field: 'origin' } })} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 8, minHeight: 40 }}>
          <MapPin size={18} color={noGps ? t.warning : t.primary} />
          {gps === 'loading' && !origin ? <Skeleton width={180} /> : <Text variant="smallStrong" color={noGps ? 'warning' : 'ink'} numberOfLines={1} style={{ flexShrink: 1 }}>{origin ? origin.label : 'Informe onde você está'}</Text>}
          <ChevronDown size={16} color={t.muted} />
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, backgroundColor: t.sunken, borderWidth: 1, borderColor: t.line, padding: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Escolher destino" onPress={() => start()} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingLeft: 14, opacity: pressed ? 0.7 : 1 })}>
            <Search size={22} color={t.primary} /><Text variant="heading">Para onde?</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Reservar para mais tarde" onPress={() => start(undefined, true)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 15, borderRadius: radius.pill, backgroundColor: t.background, opacity: pressed ? 0.7 : 1 })}>
            <CalendarClock size={18} color={t.ink} /><Text variant="smallStrong">Mais tarde</Text>
          </Pressable>
        </View>

        {loading || recent.isPending ? <View style={{ gap: 18, padding: 16, borderRadius: radius.large, borderWidth: 1, borderColor: t.line }}><Skeleton width="70%" /><Skeleton width="55%" /></View> : (recent.data?.length ?? 0) > 0 && (
          <View style={{ borderRadius: radius.large, borderWidth: 1, borderColor: t.line, overflow: 'hidden' }}>
            {recent.data!.slice(0, 2).map((p, i) => (
              <Pressable key={p.label} accessibilityRole="button" accessibilityLabel={`Ir para ${p.label}`} onPress={() => choose(p)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 72, paddingHorizontal: 13, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: t.line, backgroundColor: pressed ? t.sunken : 'transparent' })}>
                <View style={{ width: 42, height: 42, borderRadius: radius.small, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Clock size={20} color={t.primary} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="strong" numberOfLines={1}>{p.label}</Text>
                  <Text variant="small" color="muted" numberOfLines={1}>{[near ?? origin ? formatDistance(distanceMeters((near ?? origin)!, p)) : null, p.address].filter(Boolean).join(', ')}</Text>
                </View>
                <ChevronRight size={18} color={t.muted} />
              </Pressable>
            ))}
          </View>
        )}
        {recent.error && <Pressable accessibilityRole="button" onPress={() => void recent.refetch().then((r) => r.error && toast.error(errorMessage(r.error)))}><Text variant="small" color="muted">Não deu para carregar seus destinos recentes. Tocar para tentar de novo.</Text></Pressable>}

        <Reminders />

        {(categories.data?.length ?? 0) > 0 && (
          <View style={{ gap: 12 }}>
            <Text variant="heading" accessibilityRole="header">Escolha como ir</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 18 }}>
              {categories.data!.map((c) => <Tile key={c.code} label={c.name} art={<CategoryArt category={c} />} onPress={() => start(c.code)} style={{ width: 128 }} />)}
            </ScrollView>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** No máximo dois lembretes, e só um deles pode ser sugestão. Todos vêm de algo real da conta. */
function Reminders() {
  const router = useRouter();
  const [now] = useState(Date.now);
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const unpaid = useUnpaidRide();
  const reservations = useReservations().data;
  const coupon = useCoupons().data?.[0];
  const contacts = useQuery({ queryKey: keys.contacts, queryFn: () => api<TrustedContactView[]>('GET', '/me/contacts') }).data;
  const failed = reservations?.find((r) => r.status === 'FAILED');
  const next = reservations?.find((r) => r.status === 'SCHEDULED');
  const all: (ReminderProps & { id: string })[] = [];
  if (unpaid) all.push({ id: 'unpaid', tone: 'warning', icon: CreditCard, title: `Conclua o pagamento de ${formatMoney(unpaid.payment!.amountCents)}`, detail: 'Depois disso você já pode pedir outra corrida.', action: 'Conferir', onPress: () => router.push(`/rides/${unpaid.id}`) });
  if (failed) all.push({ id: failed.id, tone: 'danger', icon: TriangleAlert, title: 'Sua reserva não aconteceu', detail: failed.failureReason ?? '', action: 'Ver', onPress: () => router.navigate('/rides') });
  if (next) all.push({ id: next.id, tone: 'primary', icon: CalendarClock, title: formatSchedule(next.scheduledFor, now), detail: `Reserva para ${next.destination.label}`, action: 'Ver reserva', onPress: () => router.navigate('/rides') });
  if (coupon) all.push({ id: coupon.id, tone: 'neutral', icon: TicketPercent, title: `Cupom ${coupon.code}`, detail: coupon.description, action: 'Ver cupons', onPress: () => router.push('/coupons') });
  if (contacts?.length === 0) all.push({ id: 'contacts', tone: 'neutral', icon: ShieldCheck, title: 'Quem avisar se algo acontecer?', detail: 'Cadastre um contato de confiança.', action: 'Cadastrar', onPress: () => router.push('/profile/safety') });
  const shown = all.filter((r) => !dismissed.includes(r.id));
  const suggestion = shown.find((r) => r.tone === 'neutral');
  return <>{shown.filter((r) => r.tone !== 'neutral' || r === suggestion).slice(0, 2).map(({ id, ...r }) => <Reminder key={id} {...r} {...(r.tone === 'neutral' && { onDismiss: () => setDismissed((d) => [...d, id]) })} />)}</>;
}

interface ReminderProps { tone: 'warning' | 'danger' | 'primary' | 'neutral'; icon: LucideIcon; title: string; detail: string; action: string; onPress: () => void; onDismiss?: () => void }
function Reminder({ tone, icon: Icon, title, detail, action, onPress, onDismiss }: ReminderProps): ReactNode {
  const t = useTheme();
  const [bg, fg] = { warning: [t.warningFill, t.onWarning], danger: [t.dangerFill, t.onDanger], primary: [t.primary, t.onPrimary], neutral: [t.sunken, t.ink] }[tone] as [string, string];
  return (
    <View style={{ flexDirection: 'row', gap: 14, borderRadius: radius.large, backgroundColor: bg, padding: 16 }}>
      <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
        <Text variant="heading" style={{ color: fg }}>{title}</Text>
        {!!detail && <Text variant="small" style={{ color: fg }}>{detail}</Text>}
        <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ marginTop: 8, minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: tone === 'neutral' ? t.background : '#121212', opacity: pressed ? 0.8 : 1 })}>
          <Text variant="smallStrong" style={{ color: tone === 'neutral' ? t.ink : '#FFFFFF' }}>{action}</Text>
        </Pressable>
      </View>
      {onDismiss ? <IconButton icon={X} label={`Fechar: ${title}`} onPress={onDismiss} /> : <Icon size={40} color={fg} strokeWidth={1.6} />}
    </View>
  );
}
