import { api, ApiError, Avatar, Button, callPhone, Dialog, errorMessage, IconButton, MapPanel, navigateTo, navigateWithWaze, Notice, RatingText, ReasonDialog, RoutePlaces, Field, Row, RowGroup, ShareRideButton, Text, toast, useUnreadCount } from '@carona/mobile';
import { firstName, formatDistance, formatDuration, formatMoney, formatRating, formatTime, type RideView } from '@carona/shared';
import { useRouter } from 'expo-router';
import { Map, MessageCircle, Navigation, Phone, TrafficCone } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

/** Uma ação principal por etapa: chegar, iniciar, finalizar. */
export function DriverRidePanel({ ride, onChange, onRefresh, onHeight }: { ride: RideView; onChange: (r: RideView | null) => void; onRefresh: () => void; onHeight: (h: number) => void }) {
  const router = useRouter();
  const unread = useUnreadCount(ride.id);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [navigating, setNavigating] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const name = firstName(ride.passenger.name);
  const left = ride.tracking?.remainingM != null ? `${formatDistance(ride.tracking.remainingM)}, ${formatDuration(ride.tracking.etaS ?? 0)}` : null;
  const step = {
    ACCEPTED: { title: `Busque ${name}`, detail: ride.scheduledFor ? `Reserva para as ${formatTime(ride.scheduledFor)}${left ? `, ${left}` : ''}` : left ? `${left} até o embarque` : 'A caminho do embarque', action: 'Cheguei ao embarque', path: 'arrive' },
    ARRIVED: { title: `Aguarde ${name}`, detail: 'Confirme o nome antes de sair.', action: 'Iniciar viagem', path: 'start' },
    IN_PROGRESS: { title: `Leve ${name} ao destino`, detail: left ? `Faltam ${left}` : 'Em viagem', action: 'Finalizar viagem', path: 'complete' },
  }[ride.status as string];
  if (!step) return null;
  const act = async (code?: string) => {
    if (ride.status === 'ARRIVED' && ride.needsBoardingCode && !code) return setAsking(true);
    setBusy(true);
    setCodeError(undefined);
    try {
      const r = await api<RideView>('POST', `/driver/rides/${ride.id}/${step.path}`, { body: code ? { code } : {} });
      setAsking(false);
      // A finalização é tratada pelo evento em tempo real, que abre o resumo.
      if (r.status !== 'COMPLETED') onChange(r);
    } catch (e) {
      if (code) setCodeError(errorMessage(e)); else toast.error(errorMessage(e));
      if (e instanceof ApiError && e.code === 'INVALID_STATE') onRefresh();
    } finally {
      setBusy(false);
    }
  };
  const beforeTrip = ride.status !== 'IN_PROGRESS';
  const target = beforeTrip ? ride.origin : ride.destination;
  return (
    <MapPanel contentKey={ride.status} onHeight={onHeight} footer={<Button label={step.action} onPress={() => void act()} loading={busy} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, gap: 3 }}><Text variant="title" accessibilityRole="header">{step.title}</Text><Text color="muted">{step.detail}</Text></View>
        <ShareRideButton ride={ride} />
        {ride.status !== 'ARRIVED' && <IconButton icon={Navigation} label="Abrir navegação" onPress={() => setNavigating(true)} />}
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
      <Dialog visible={asking} onClose={() => setAsking(false)} title="Código de embarque">
        <Text color="muted">Peça a {name} os 4 números que aparecem no app.</Text>
        <Field label="Código" value={code} onChangeText={(v) => { setCode(v.replace(/\D/g, '')); setCodeError(undefined); }} error={codeError} keyboardType="number-pad" maxLength={4} autoFocus autoComplete="off" />
        <Button label="Iniciar viagem" disabled={code.length !== 4} loading={busy} onPress={() => void act(code)} />
        <Button label="Voltar" kind="ghost" onPress={() => setAsking(false)} />
      </Dialog>
      <Dialog visible={navigating} onClose={() => setNavigating(false)} title="Abrir a rota em">
        <View style={{ marginHorizontal: -16 }}>
          <RowGroup>
            <Row first icon={TrafficCone} title="Waze" detail="Curva a curva, com os alertas de lá" onPress={() => { setNavigating(false); void navigateWithWaze(target); }} />
            <Row icon={Map} title="Mapa do aparelho" detail="Google Maps ou Mapas da Apple" onPress={() => { setNavigating(false); void navigateTo(target); }} />
          </RowGroup>
        </View>
      </Dialog>
      <ReasonDialog
        visible={releasing} onClose={() => setReleasing(false)} title="Desistir desta corrida?" detail={`${name} volta para a busca e outro motorista será avisado.`} confirm="Desistir"
        reasons={['Problema no veículo', 'Passageiro não apareceu', 'Trânsito parado', 'Local inseguro']}
        onConfirm={async (reason) => { await api('POST', `/driver/rides/${ride.id}/release`, { body: { reason } }); onChange(null); }}
      />
    </MapPanel>
  );
}
