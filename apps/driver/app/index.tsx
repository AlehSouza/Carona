import { ErrorState, errorMessage, Screen, SkeletonList } from '@carona/mobile';
import { DriverHome } from '@/driver-home';
import { OnboardingHome } from '@/onboarding-home';
import { useDriver } from '@/queries';

/** A primeira tela depende do cadastro: só motorista aprovado vê o mapa. */
export default function Index() {
  const { data, isPending, error, refetch } = useDriver();
  if (data) return data.driver?.status === 'APPROVED' ? <DriverHome driver={data.driver} /> : <OnboardingHome driver={data.driver} onRefresh={refetch} />;
  return <Screen back={false}>{isPending ? <SkeletonList rows={4} /> : <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />}</Screen>;
}
