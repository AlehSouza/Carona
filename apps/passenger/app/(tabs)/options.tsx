import { errorMessage, ErrorState, Row, RowGroup, Screen, SkeletonList, Text, useTheme } from '@carona/mobile';
import { useRouter } from 'expo-router';
import { CalendarClock, ShieldCheck, TicketPercent } from 'lucide-react-native';
import { View } from 'react-native';
import { CategoryArt, Tile, useStartRide } from '@/category-tile';
import { useCategories } from '@/queries';

export default function Options() {
  const t = useTheme();
  const router = useRouter();
  const start = useStartRide();
  const { data, isPending, error, refetch } = useCategories();
  const half = { flexGrow: 1, flexBasis: '46%' } as const;
  return (
    <Screen tab title="Opções">
      <Text variant="heading" accessibilityRole="header">Vá para onde quiser</Text>
      {isPending ? <SkeletonList rows={3} /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {data.map((c) => <Tile key={c.code} label={c.name} detail={c.description} art={<CategoryArt category={c} width={92} />} onPress={() => start(c.code)} style={half} />)}
          <Tile label="Reservar" detail="Marque o dia e a hora, com preço garantido" art={<CalendarClock size={36} color={t.primary} strokeWidth={1.7} />} onPress={() => start(undefined, true)} style={{ flexBasis: '100%' }} />
        </View>
      )}
      <Text variant="heading" accessibilityRole="header" style={{ marginTop: 8 }}>Para suas viagens</Text>
      <RowGroup>
        <Row first icon={TicketPercent} title="Cupons" detail="Descontos disponíveis para você" onPress={() => router.push('/coupons')} />
        <Row icon={ShieldCheck} title="Segurança" detail="Contatos de confiança e código de embarque" onPress={() => router.push('/profile/safety')} />
      </RowGroup>
    </Screen>
  );
}
