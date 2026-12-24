import { api, ApiError, Avatar, Button, callPhone, errorMessage, IconButton, MapPanel, navigateTo, Notice, RatingText, ReasonDialog, RoutePlaces, Text, toast, useUnreadCount } from '@carona/mobile';
import { firstName, formatDistance, formatDuration, formatMoney, formatRating, type RideView } from '@carona/shared';
import { useRouter } from 'expo-router';
import { MessageCircle, Navigation, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

/** Uma ação principal por etapa: chegar, iniciar, finalizar. */
export function DriverRidePanel({ ride, onChange, onRefresh, onHeight }: { ride: RideView; onChange: (r: RideView | null) => void; onRefresh: () => void; onHeight: (h: number) => void }) {
  const router = useRouter();
  const unread = useUnreadCount(ride.id);
  const [busy, setBusy] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const name = firstName(ride.passenger.name);
  const left = ride.tracking?.remainingM != null ? `${formatDistance(ride.tracking.remainingM)}, ${formatDuration(ride.tracking.etaS ?? 0)}` : null;
  const step = {
    ACCEPTED: { title: `Busque ${name}`, detail: left ? `${left} até o embarque` : 'A caminho do embarque', action: 'Cheguei ao embarque', path: 'arrive' },
    ARRIVED: { title: `Aguarde ${name}`, detail: 'Confirme o nome antes de sair.', action: 'Iniciar viagem', path: 'start' },
    IN_PROGRESS: { title: `Leve ${name} ao destino`, detail: left ? `Faltam ${left}` : 'Em viagem', action: 'Finalizar viagem', path: 'complete' },
  }[ride.status as string];
  if (!step) return null;
  const act = async () => {
    setBusy(true);
    try {
      const r = await api<RideView>('POST', `/driver/rides/${ride.id}/${step.path}`);
      // A finalização é tratada pelo evento em tempo real, que abre o resumo.
      if (r.status !== 'COMPLETED') onChange(r);
    } catch (e) {
      toast.error(errorMessage(e));
      if (e instanceof ApiError && e.code === 'INVALID_STATE') onRefresh();
    } finally {
      setBusy(false);
    }
  };
  const beforeTrip = ride.status !== 'IN_PROGRESS';
  return (
    <MapPanel contentKey={ride.status} onHeight={onHeight} footer={<Button label={step.action} onPress={() => void act()} loading={busy} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, gap: 3 }}><Text variant="title" accessibilityRole="header">{step.title}</Text><Text color="muted">{step.detail}</Text></View>
        {ride.status !== 'ARRIVED' && <IconButton icon={Navigation} label="Abrir navegação" onPress={() => void navigateTo(beforeTrip ? ride.origin : ride.destination)} />}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={ride.passenger.name} />
        <View style={{ flex: 1 }}><Text variant="strong" numberOfLines={1}>{ride.passenger.name}</Text><RatingText value={formatRating(ride.passenger.ratingAvg)} /></View>
        {ride.contactPhone && <IconButton icon={Phone} label="Ligar para o passageiro" onPress={() => void callPhone(ride.contactPhone!)} />}
        <IconButton icon={MessageCircle} label="Abrir chat" badge={unread} onPress={() => router.push(`/chat/${ride.id}`)} />
      </View>
      <RoutePlaces origin={ride.origin} destination={ride.destination} />
      {ride.paymentMethod.type === 'CASH' && <Notice>Receba {formatMoney(ride.totalCents)} em dinheiro ao chegar.</Notice>}
      {beforeTrip && <Button label="Desistir da corrida" kind="ghost" size="medium" onPress={() => setReleasing(true)} />}
      <ReasonDialog
        visible={releasing} onClose={() => setReleasing(false)} title="Desistir desta corrida?" detail={`${name} volta para a busca e outro motorista será avisado.`} confirm="Desistir"
        reasons={['Problema no veículo', 'Passageiro não apareceu', 'Trânsito parado', 'Local inseguro']}
        onConfirm={async (reason) => { await api('POST', `/driver/rides/${ride.id}/release`, { body: { reason } }); onChange(null); }}
      />
    </MapPanel>
  );
}
