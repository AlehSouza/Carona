import { Button, MapPanel, Notice, RatingForm, RideReceipt, Text } from '@carona/mobile';
import type { RideView } from '@carona/shared';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

export function FinishedPanel({ ride, onClose, onRetry, onHeight }: { ride: RideView; onClose: () => void; onRetry: () => void; onHeight: (h: number) => void }) {
  const router = useRouter();
  if (ride.status !== 'COMPLETED') {
    const none = ride.status === 'NO_DRIVERS';
    return (
      <MapPanel contentKey="over" onHeight={onHeight}>
        <View style={{ gap: 4 }}>
          <Text variant="title" accessibilityRole="header">{none ? 'Nenhum motorista disponível' : 'Corrida cancelada'}</Text>
          <Text color="muted">{none ? 'Todos por perto estão ocupados. Tente de novo ou escolha outra categoria. Você não foi cobrado.' : `Motivo: ${ride.cancelReason ?? 'não informado'}.`}</Text>
        </View>
        <Button label={none ? 'Tentar de novo' : 'Pedir outra corrida'} onPress={onRetry} />
        <Button label="Fechar" kind="ghost" onPress={onClose} />
      </MapPanel>
    );
  }
  const failed = ride.payment?.status === 'FAILED';
  return (
    <MapPanel contentKey="done" onHeight={onHeight}>
      <Text variant="title" accessibilityRole="header">Você chegou a {ride.destination.label}</Text>
      {failed && <Notice tone="danger">O pagamento foi recusado. Escolha outra forma para poder pedir a próxima corrida.</Notice>}
      <RideReceipt ride={ride} side="passenger" />
      {failed && <Button label="Resolver pagamento" onPress={() => { onClose(); router.push(`/rides/${ride.id}`); }} />}
      {ride.driver && <RatingForm rideId={ride.id} person={ride.driver} side="passenger" onDone={onClose} onSkip={onClose} />}
    </MapPanel>
  );
}
