import { ProfileScreen, Row, RowGroup } from '@carona/mobile';
import { useRouter } from 'expo-router';
import { CreditCard, History, TicketPercent } from 'lucide-react-native';

export default function Profile() {
  const router = useRouter();
  return (
    <ProfileScreen>
      <RowGroup>
        <Row first icon={History} title="Suas corridas" onPress={() => router.push('/rides')} />
        <Row icon={CreditCard} title="Pagamento" onPress={() => router.push('/payments')} />
        <Row icon={TicketPercent} title="Cupons" onPress={() => router.push('/coupons')} />
      </RowGroup>
    </ProfileScreen>
  );
}
