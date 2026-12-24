import { api, Avatar, Button, callPhone, IconButton, keys, MapPanel, RatingText, ReasonDialog, RoutePlaces, ShareRideButton, Text, toast, useTheme, useUnreadCount, radius } from '@carona/mobile';
import { firstName, formatDistance, formatDuration, formatMoney, formatPlate, formatRating, formatTime, type RideView } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { MessageCircle, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

export function RidePanel({ ride, onHeight }: { ride: RideView; onHeight: (h: number) => void }) {
  const t = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const unread = useUnreadCount(ride.id);
  const [cancelling, setCancelling] = useState(false);
  const now = useNow(15_000);
  const { driver, vehicle, tracking } = ride;
  const eta = tracking?.etaS ?? null;

  const headline = {
    SEARCHING: 'Procurando motorista', ACCEPTED: eta !== null ? `${firstName(driver?.name ?? '')} chega em ${formatDuration(eta)}` : 'Motorista a caminho', ARRIVED: `${firstName(driver?.name ?? '')} chegou ao embarque`,
    IN_PROGRESS: eta !== null ? `Chegada às ${formatTime(new Date(now + eta * 1000).toISOString())}` : 'Em viagem',
  }[ride.status as string] ?? '';
  const detail = {
    SEARCHING: 'Avisamos os motoristas mais próximos, um de cada vez.', ACCEPTED: tracking?.remainingM ? `A ${formatDistance(tracking.remainingM)} de ${ride.origin.label}` : `Embarque em ${ride.origin.label}`,
    ARRIVED: `Encontre o veículo em ${ride.origin.label}`, IN_PROGRESS: tracking?.remainingM ? `Faltam ${formatDistance(tracking.remainingM)} até ${ride.destination.label}` : `A caminho de ${ride.destination.label}`,
  }[ride.status as string] ?? '';

  const charged = ride.status === 'ARRIVED' || (ride.freeCancelUntil !== null && Date.parse(ride.freeCancelUntil) < now);
  return (
    <MapPanel contentKey={ride.status} onHeight={onHeight}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, gap: 3 }}>
          <Text variant="title" accessibilityRole="header">{headline}</Text>
          <Text color="muted">{detail}</Text>
        </View>
        {ride.status !== 'SEARCHING' && <ShareRideButton ride={ride} />}
      </View>
      {ride.status === 'SEARCHING' ? <SearchBar /> : driver && vehicle && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Avatar name={driver.name} size={56} photoUrl={driver.photoUrl} />
            <View style={{ flex: 1, gap: 2 }}><Text variant="heading" numberOfLines={1}>{driver.name}</Text><RatingText value={formatRating(driver.ratingAvg)} /></View>
            {ride.contactPhone && <IconButton icon={Phone} label="Ligar para o motorista" onPress={() => void callPhone(ride.contactPhone!)} />}
            <IconButton icon={MessageCircle} label="Abrir chat" badge={unread} onPress={() => router.push(`/chat/${ride.id}`)} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: t.sunken, borderRadius: radius.medium, padding: 14 }}>
            <View style={{ flex: 1 }}><Text variant="strong">{vehicle.make} {vehicle.model}</Text><Text variant="small" color="muted">{vehicle.color}</Text></View>
            <View accessibilityLabel={`Placa ${vehicle.plate}`} style={{ borderWidth: 2, borderColor: t.ink, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 4, backgroundColor: t.surface }}><Text variant="heading" style={{ letterSpacing: 1.2 }}>{formatPlate(vehicle.plate)}</Text></View>
          </View>
        </>
      )}
      {ride.boardingCode && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.primarySoft, borderRadius: radius.medium, padding: 14 }}>
          <View style={{ flex: 1 }}><Text variant="strong">Código de embarque</Text><Text variant="small" color="muted">Confira a placa antes de dizer ao motorista.</Text></View>
          <Text variant="title" accessibilityLabel={`Código ${ride.boardingCode.split('').join(' ')}`} style={{ letterSpacing: 4 }}>{ride.boardingCode}</Text>
        </View>
      )}
      <RoutePlaces origin={ride.origin} destination={ride.destination} compact />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Text variant="small" color="muted">{ride.category.name}, {ride.paymentMethod.label}</Text><Text variant="strong">{formatMoney(ride.totalCents)}</Text>
      </View>
      {ride.status !== 'IN_PROGRESS' && <Button label="Cancelar corrida" kind="ghost" size="medium" onPress={() => setCancelling(true)} />}
      <ReasonDialog
        visible={cancelling} onClose={() => setCancelling(false)} title="Cancelar a corrida?" confirm={charged ? 'Cancelar e pagar R$ 5,00' : 'Cancelar sem custo'}
        detail={charged ? 'O motorista já se deslocou até você. Cancelar agora tem taxa de R$ 5,00, repassada a ele.' : ride.status === 'ACCEPTED' ? 'O cancelamento é grátis até 2 minutos depois do aceite.' : 'Ainda não há custo para cancelar.'}
        reasons={ride.status === 'SEARCHING' ? ['Mudei de ideia', 'Está demorando', 'Endereço errado'] : ['Mudei de ideia', 'Motorista demorou', 'Motorista pediu', 'Endereço errado']}
        onConfirm={async (reason) => {
          const r = await api<RideView>('POST', `/rides/${ride.id}/cancel`, { body: { reason } });
          client.setQueryData(keys.activeRide, null);
          void client.invalidateQueries({ queryKey: keys.rides });
          toast.success(r.cancellationFeeCents ? 'Corrida cancelada com taxa de R$ 5,00.' : 'Corrida cancelada sem custo.');
        }}
      />
    </MapPanel>
  );
}

function SearchBar() {
  const t = useTheme();
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => { if (!reduced) x.value = withRepeat(withTiming(1, { duration: 1500 }), -1, false); }, [x, reduced]);
  const style = useAnimatedStyle(() => ({ left: `${x.value * 130 - 30}%` as `${number}%` }));
  return <View accessibilityRole="progressbar" style={{ height: 6, borderRadius: 3, backgroundColor: t.sunken, overflow: 'hidden' }}><Animated.View style={[{ position: 'absolute', width: '30%', height: 6, borderRadius: 3, backgroundColor: t.route }, style]} /></View>;
}

function useNow(every: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), every); return () => clearInterval(i); }, [every]);
  return now;
}
