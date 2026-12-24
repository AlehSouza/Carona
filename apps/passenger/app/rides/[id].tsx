import { api, AmountRow, Avatar, Badge, Button, Card, Dialog, ErrorState, errorMessage, keys, Notice, RatingForm, rideStatusText, rideTone, RidePlacesCard, RideReceipt, Row, RowGroup, Screen, SkeletonList, Text, toast, useRide } from '@carona/mobile';
import { formatDateTime, formatPlate, type RideView } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Headset, RotateCcw, Star } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useBooking } from '@/booking';
import { usePaymentMethods } from '@/queries';

export default function RideDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const { data: ride, isPending, error, refetch } = useRide(id, 'passenger');
  const methods = usePaymentMethods();
  const [dialog, setDialog] = useState<'rate' | 'pay' | null>(null);
  const [paying, setPaying] = useState<string | null>(null);

  const pay = async (paymentMethodId: string) => {
    setPaying(paymentMethodId);
    try {
      const r = await api<RideView>('POST', `/rides/${id}/payment/retry`, { body: { paymentMethodId } });
      client.setQueryData(keys.ride(id), r);
      void client.invalidateQueries({ queryKey: keys.rides });
      if (r.payment?.status === 'PAID') { toast.success('Pagamento aprovado.'); setDialog(null); } else toast.error(r.payment?.failureReason ?? 'Pagamento recusado.');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPaying(null);
    }
  };
  if (!ride) return <Screen title="Corrida">{isPending ? <SkeletonList rows={3} /> : <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />}</Screen>;
  return (
    <Screen title={`Corrida ${ride.code}`} subtitle={formatDateTime(ride.requestedAt)}>
      <Badge label={rideStatusText(ride)} tone={rideTone(ride.status)} />
      {ride.payment?.status === 'FAILED' && <><Notice tone="danger">O pagamento desta corrida foi recusado.</Notice><Button label="Pagar agora" onPress={() => setDialog('pay')} /></>}
      <RidePlacesCard ride={ride} />
      <RideReceipt ride={ride} side="passenger" />
      {ride.driver && ride.vehicle && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={ride.driver.name} photoUrl={ride.driver.photoUrl} />
          <View style={{ flex: 1 }}><Text variant="strong">{ride.driver.name}</Text><Text variant="small" color="muted">{ride.vehicle.make} {ride.vehicle.model}, {formatPlate(ride.vehicle.plate)}</Text></View>
        </Card>
      )}
      {ride.myRating !== null && <Card><AmountRow label="Sua avaliação" value={`${ride.myRating} de 5`} /></Card>}
      <RowGroup>
        {ride.status === 'COMPLETED' && ride.myRating === null && <Row first icon={Star} title="Avaliar motorista" onPress={() => setDialog('rate')} />}
        <Row first={ride.status !== 'COMPLETED' || ride.myRating !== null} icon={RotateCcw} title="Repetir corrida" onPress={() => { useBooking.getState().set({ origin: ride.origin, destination: ride.destination }); router.dismissTo('/'); }} />
        <Row icon={Headset} title="Preciso de ajuda" detail="Objeto perdido, cobrança ou denúncia" onPress={() => router.push({ pathname: '/support/new', params: { rideId: ride.id, rideCode: ride.code } })} />
      </RowGroup>
      <Dialog visible={dialog === 'rate'} onClose={() => setDialog(null)} title="Avaliar corrida">{ride.driver && <RatingForm rideId={ride.id} person={ride.driver} side="passenger" onDone={() => { setDialog(null); void refetch(); }} />}</Dialog>
      <Dialog visible={dialog === 'pay'} onClose={() => setDialog(null)} title="Pagar com">
        {methods.data?.filter((m) => m.type !== 'CASH').map((m) => <Button key={m.id} label={m.label} kind="secondary" loading={paying === m.id} disabled={paying !== null} onPress={() => void pay(m.id)} />)}
        <Button label="Adicionar forma de pagamento" kind="ghost" onPress={() => { setDialog(null); router.push('/payments/new'); }} />
      </Dialog>
    </Screen>
  );
}
