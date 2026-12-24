import { ProfileScreen, Row, RowGroup, toast } from '@carona/mobile';
import { formatPlate } from '@carona/shared';
import { useRouter } from 'expo-router';
import { Car, ChartNoAxesColumn, History, Star } from 'lucide-react-native';
import { useDriver } from '@/queries';

export default function Profile() {
  const router = useRouter();
  const driver = useDriver().data?.driver;
  return (
    <ProfileScreen>
      {driver && (
        <RowGroup>
          <Row first icon={ChartNoAxesColumn} title="Ganhos" onPress={() => router.push('/earnings')} />
          <Row icon={History} title="Viagens realizadas" detail={`${driver.completedRides} concluídas`} onPress={() => router.push('/rides')} />
          <Row icon={Star} title="Avaliações recebidas" onPress={() => router.push('/ratings')} />
          {driver.vehicle && (
            <Row icon={Car} title={`${driver.vehicle.make} ${driver.vehicle.model}`} detail={`${driver.vehicle.color}, ${formatPlate(driver.vehicle.plate)}`} onPress={() => (driver.online ? toast.error('Fique indisponível para trocar de veículo.') : driver.status === 'IN_REVIEW' ? toast.error('Seu veículo está em análise.') : router.push('/onboarding/vehicle'))} />
          )}
        </RowGroup>
      )}
    </ProfileScreen>
  );
}
