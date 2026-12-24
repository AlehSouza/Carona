import { Button, MapPanel, Notice, RatingForm, RideReceipt, Text } from '@carona/mobile';
import { formatMoney, type RideView } from '@carona/shared';
import { View } from 'react-native';

export function DriverFinishedPanel({ ride, onClose, onHeight }: { ride: RideView; onClose: () => void; onHeight: (h: number) => void }) {
  if (ride.status === 'CANCELLED') {
    return (
      <MapPanel contentKey="cancelled" onHeight={onHeight} footer={<Button label="Continuar" onPress={onClose} />}>
        <View style={{ gap: 4 }}><Text variant="title" accessibilityRole="header">Corrida cancelada</Text><Text color="muted">{ride.cancellationFeeCents ? `Você recebe ${formatMoney(ride.cancellationFeeCents)} pelo deslocamento.` : `Motivo: ${ride.cancelReason ?? 'não informado'}.`}</Text></View>
      </MapPanel>
    );
  }
  return (
    <MapPanel contentKey="done" onHeight={onHeight}>
      <Text variant="title" accessibilityRole="header">Viagem finalizada</Text>
      {ride.paymentMethod.type === 'CASH' && <Notice>Confira se recebeu {formatMoney(ride.totalCents)} em dinheiro.</Notice>}
      <RideReceipt ride={ride} side="driver" />
      <RatingForm rideId={ride.id} person={ride.passenger} side="driver" onDone={onClose} onSkip={onClose} />
    </MapPanel>
  );
}
