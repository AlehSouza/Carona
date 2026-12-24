import { Badge, Card, EmptyState, ErrorState, errorMessage, Screen, SkeletonList, Text } from '@carona/mobile';
import { formatDay, formatMoney } from '@carona/shared';
import { useRouter } from 'expo-router';
import { TicketPercent } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useBooking } from '@/booking';
import { useCoupons } from '@/queries';

export default function Coupons() {
  const router = useRouter();
  const { coupon, set } = useBooking();
  const { data, isPending, error, refetch } = useCoupons();
  return (
    <Screen title="Cupons" subtitle="Toque em um cupom para usar na próxima corrida.">
      {isPending ? <SkeletonList rows={2} /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        : data.length === 0 ? <EmptyState icon={TicketPercent} title="Nenhum cupom disponível" detail="Quando houver uma promoção para você, ela aparece aqui." /> : data.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Usar cupom ${c.code}`} onPress={() => { set({ coupon: c }); router.dismissTo('/'); }}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text variant="heading">{c.code}</Text>{coupon?.id === c.id ? <Badge label="Selecionado" tone="success" /> : <Badge label={c.type === 'PERCENT' ? `${c.value}%` : formatMoney(c.value)} tone="primary" />}</View>
              <Text color="muted">{c.description}</Text>
              <Text variant="small" color="muted">Vale até {formatDay(c.expiresAt)}</Text>
            </Card>
          </Pressable>
        ))}
    </Screen>
  );
}
