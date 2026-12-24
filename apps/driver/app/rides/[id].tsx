import { AmountRow, Badge, Card, Dialog, ErrorState, errorMessage, RatingForm, RidePlacesCard, RideReceipt, rideStatusText, rideTone, Row, RowGroup, Screen, SkeletonList, useRide } from '@carona/mobile';
import { firstName, formatDateTime } from '@carona/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Headset, Star } from 'lucide-react-native';
import { useState } from 'react';

export default function RideDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [rating, setRating] = useState(false);
  const { data: ride, isPending, error, refetch } = useRide(id, 'driver');
  if (!ride) return <Screen title="Viagem">{isPending ? <SkeletonList rows={3} /> : <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />}</Screen>;
  const canRate = ride.status === 'COMPLETED' && ride.myRating === null;
  return (
    <Screen title={`Viagem ${ride.code}`} subtitle={formatDateTime(ride.requestedAt)}>
      <Badge label={rideStatusText(ride)} tone={rideTone(ride.status)} />
      <RidePlacesCard ride={ride} />
      <RideReceipt ride={ride} side="driver" />
      {ride.myRating !== null && <Card><AmountRow label={`Sua avaliação para ${firstName(ride.passenger.name)}`} value={`${ride.myRating} de 5`} /></Card>}
      <RowGroup>
        {canRate && <Row first icon={Star} title="Avaliar passageiro" onPress={() => setRating(true)} />}
        <Row first={!canRate} icon={Headset} title="Preciso de ajuda" detail="Objeto esquecido, pagamento ou denúncia" onPress={() => router.push({ pathname: '/support/new', params: { rideId: ride.id, rideCode: ride.code } })} />
      </RowGroup>
      <Dialog visible={rating} onClose={() => setRating(false)} title="Avaliar passageiro"><RatingForm rideId={ride.id} person={ride.passenger} side="driver" onDone={() => { setRating(false); void refetch(); }} /></Dialog>
    </Screen>
  );
}
