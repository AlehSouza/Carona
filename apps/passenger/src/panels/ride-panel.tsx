import { api, Avatar, Button, callPhone, IconButton, keys, MapPanel, RatingText, ReasonDialog, RoutePlaces, ShareRideButton, Text, toast, useTheme, useUnreadCount, radius, VehicleArt } from '@carona/mobile';
import { firstName, formatDistance, formatDuration, formatMoney, formatPlate, formatRating, formatSchedule, formatTime, type RideView } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { MessageCircle, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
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
    SEARCHING: 'Procurando motorista', ACCEPTED: eta !== null ? `Partida em ${formatDuration(eta)}` : 'Motorista a caminho', ARRIVED: `${firstName(driver?.name ?? '')} chegou ao embarque`,
    IN_PROGRESS: eta !== null ? `Chegada às ${formatTime(new Date(now + eta * 1000).toISOString())}` : 'Em viagem',
  }[ride.status as string] ?? '';
  const detail = {
    SEARCHING: 'Avisamos os motoristas mais próximos, um de cada vez.', ACCEPTED: `${firstName(driver?.name ?? '')} está a caminho${tracking?.remainingM ? `, a ${formatDistance(tracking.remainingM)}` : ''}`,
    ARRIVED: 'Confira a placa antes de entrar.', IN_PROGRESS: tracking?.remainingM ? `Faltam ${formatDistance(tracking.remainingM)} até ${ride.destination.label}` : `A caminho de ${ride.destination.label}`,
  }[ride.status as string] ?? '';

  const waiting = ride.status === 'ACCEPTED' || ride.status === 'ARRIVED';
  const box: ViewStyle = { borderRadius: radius.large, borderWidth: 1, borderColor: t.line, padding: 15 };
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
          {waiting && (
            <View style={{ ...box, gap: 3 }}>
              <Text variant="small" color="muted">{ride.scheduledFor ? `Reserva para ${formatSchedule(ride.scheduledFor, now).toLowerCase()}` : 'Onde esperar'}</Text>
              <Text variant="title">Espere em {ride.origin.label}</Text>
              <Text variant="small" color="muted">Vá até o ponto de embarque marcado no mapa.</Text>
            </View>
          )}
          <View style={{ ...box, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ paddingTop: 22 }}>
                <VehicleArt type={vehicle.type} color={vehicle.color} width={104} />
                <View style={{ position: 'absolute', left: 0, bottom: 14, borderRadius: 30, borderWidth: 3, borderColor: t.surface }}><Avatar name={driver.name} size={48} photoUrl={driver.photoUrl} /></View>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-end', gap: 1 }}>
                <Text variant="title" accessibilityLabel={`Placa ${vehicle.plate.split('').join(' ')}`} style={{ letterSpacing: 1 }}>{formatPlate(vehicle.plate)}</Text>
                <Text variant="small" color="muted" style={{ textAlign: 'right' }}>{vehicle.make} {vehicle.model} {vehicle.color.toLowerCase()}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text variant="strong" numberOfLines={1} style={{ flexShrink: 1 }}>{driver.name}</Text><RatingText value={formatRating(driver.ratingAvg)} />
              <Text variant="small" color="muted" style={{ flex: 1, textAlign: 'right' }}>{trips(driver.completedRides ?? 0)}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Abrir chat, ${unread} novas` : 'Abrir chat'} onPress={() => router.push(`/chat/${ride.id}`)} style={({ pressed }) => ({ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, borderRadius: radius.medium, backgroundColor: t.sunken, opacity: pressed ? 0.75 : 1 })}>
                <MessageCircle size={20} color={t.primary} /><Text variant="smallStrong" numberOfLines={1} style={{ flex: 1 }}>{unread ? (unread === 1 ? '1 mensagem nova' : `${unread} mensagens novas`) : 'Envie uma mensagem'}</Text>
                {unread > 0 && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.primary }} />}
              </Pressable>
              {ride.contactPhone && <IconButton icon={Phone} label="Ligar para o motorista" onPress={() => void callPhone(ride.contactPhone!)} />}
            </View>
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

const trips = (n: number) => (n === 1 ? '1 viagem' : `${n.toLocaleString('pt-BR')} viagens`);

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
