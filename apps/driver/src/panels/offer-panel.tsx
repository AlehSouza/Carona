import { api, ApiError, Button, errorMessage, MapPanel, Notice, RatingText, RoutePlaces, Text, toast, useTheme } from '@carona/mobile';
import { firstName, formatDistance, formatDuration, formatMoney, formatRating, formatTime, type OfferView, PAYMENT_TYPE_LABEL, type RideView } from '@carona/shared';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Platform, Vibration, View } from 'react-native';

export function OfferPanel({ offer, onAccepted, onClosed, onHeight }: { offer: OfferView; onAccepted: (r: RideView) => void; onClosed: () => void; onHeight: (h: number) => void }) {
  const t = useTheme();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [left, setLeft] = useState(() => Date.parse(offer.expiresAt) - Date.now());
  const [total] = useState(() => Math.max(left, 1000));
  const closed = useRef(onClosed);
  useEffect(() => { closed.current = onClosed; });

  useEffect(() => {
    if (Platform.OS !== 'web') { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); Vibration.vibrate([0, 350, 200, 350]); }
  }, []);
  useEffect(() => {
    const i = setInterval(() => {
      const ms = Date.parse(offer.expiresAt) - Date.now();
      setLeft(ms);
      if (ms <= 0) { clearInterval(i); closed.current(); }
    }, 250);
    return () => clearInterval(i);
  }, [offer.expiresAt]);

  const accept = async () => {
    setBusy('accept');
    try {
      onAccepted(await api<RideView>('POST', `/driver/offers/${offer.id}/accept`));
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(null);
      if (e instanceof ApiError && e.status === 409) onClosed();
    }
  };
  const decline = () => {
    setBusy('decline');
    api('POST', `/driver/offers/${offer.id}/decline`).catch(() => undefined).finally(onClosed);
  };
  return (
    <MapPanel
      contentKey={offer.id} onHeight={onHeight}
      footer={(
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Recusar" kind="secondary" onPress={decline} loading={busy === 'decline'} disabled={busy === 'accept'} style={{ flex: 1 }} />
          <Button label={`Aceitar (${Math.max(0, Math.ceil(left / 1000))})`} onPress={() => void accept()} loading={busy === 'accept'} disabled={busy === 'decline'} style={{ flex: 2 }} />
        </View>
      )}
    >
      <View accessibilityLabel="Tempo para responder" style={{ height: 5, borderRadius: 3, backgroundColor: t.sunken, overflow: 'hidden' }}><View style={{ height: 5, width: `${Math.max(0, Math.min(100, (left / total) * 100))}%`, backgroundColor: t.route }} /></View>
      <View accessibilityLiveRegion="assertive" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <View><Text variant="small" color="muted">Você recebe</Text><Text variant="display">{formatMoney(offer.earningCents)}</Text></View>
        <View style={{ alignItems: 'flex-end' }}><Text variant="smallStrong">{offer.category.name}</Text><Text variant="small" color="muted">{PAYMENT_TYPE_LABEL[offer.paymentType]}</Text></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 20 }}>
        <View style={{ flex: 1 }}><Text variant="small" color="muted">Até o passageiro</Text><Text variant="strong">{formatDistance(offer.pickupDistanceM)}, {formatDuration(offer.pickupEtaS)}</Text></View>
        <View style={{ flex: 1 }}><Text variant="small" color="muted">Viagem</Text><Text variant="strong">{formatDistance(offer.distanceM)}, {formatDuration(offer.durationS)}</Text></View>
      </View>
      {offer.scheduledFor && <Notice tone="info">Reserva: o passageiro sai às {formatTime(offer.scheduledFor)}.</Notice>}
      <RoutePlaces origin={offer.origin} destination={offer.destination} />
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Text variant="small" color="muted">{firstName(offer.passenger.name)}</Text><RatingText value={formatRating(offer.passenger.ratingAvg)} /></View>
    </MapPanel>
  );
}
