import { AmountRow, Card, ErrorState, errorMessage, IconButton, radius, Screen, Segmented, Skeleton, Text, useTheme } from '@carona/mobile';
import { formatDay, formatDistance, formatMoney } from '@carona/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { type Period, useEarnings } from '@/queries';

const NOW: Record<Period, string> = { day: 'Hoje', week: 'Esta semana', month: 'Este mês' };
const CHART_HEIGHT = 150;

export default function Earnings() {
  const t = useTheme();
  const [period, setPeriod] = useState<Period>('week');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const { data, isPending, error, refetch } = useEarnings(period, offset);
  const max = Math.max(1, ...(data?.buckets.map((b) => b.earningCents) ?? []));
  const active = selected !== null ? data?.buckets[selected] : undefined;
  const range = data && (period === 'day' ? formatDay(data.from) : `${formatDay(data.from)} a ${formatDay(new Date(Date.parse(data.to) - 1000).toISOString())}`);
  const move = (n: number) => { setOffset(offset + n); setSelected(null); };
  return (
    <Screen title="Seus ganhos">
      <Segmented options={[{ value: 'day', label: 'Dia' }, { value: 'week', label: 'Semana' }, { value: 'month', label: 'Mês' }]} value={period} onChange={(p) => { setPeriod(p); setOffset(0); setSelected(null); }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon={ChevronLeft} label="Período anterior" onPress={() => move(1)} />
        <Text variant="strong">{offset === 0 ? NOW[period] : (range ?? '')}</Text>
        <IconButton icon={ChevronRight} label="Próximo período" onPress={() => move(-1)} disabled={offset === 0} />
      </View>
      {error && !data ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} /> : isPending || !data ? <Card><Skeleton width="45%" height={34} /><Skeleton height={CHART_HEIGHT} /></Card> : (
        <>
          <Card style={{ gap: 18 }}>
            <View>
              <Text variant="small" color="muted">{active ? `${period === 'month' ? `Dia ${active.label}` : active.label}, ${active.rides} ${active.rides === 1 ? 'viagem' : 'viagens'}` : range}</Text>
              <Text variant="display">{formatMoney(active?.earningCents ?? data.earningCents)}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: period === 'month' ? 2 : 8, height: CHART_HEIGHT + 22 }}>
              {data.buckets.map((b, i) => (
                <Pressable key={b.date} accessibilityRole="button" accessibilityLabel={`${b.label}: ${formatMoney(b.earningCents)}`} onPress={() => setSelected(selected === i ? null : i)} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', gap: 5 }}>
                  <View style={{ height: Math.max(3, (b.earningCents / max) * CHART_HEIGHT), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: b.earningCents === 0 ? t.line : t.primary, opacity: selected === null || selected === i ? 1 : 0.4 }} />
                  <Text variant="small" color="muted" numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, textAlign: 'center' }}>{period !== 'month' || i % 5 === 0 ? b.label : ' '}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
          <Card>
            <AmountRow label="Valor das corridas" value={formatMoney(data.grossCents)} />
            <AmountRow label="Taxa da plataforma" value={`- ${formatMoney(data.commissionCents)}`} />
            {data.earningCents > data.grossCents - data.commissionCents && <AmountRow label="Taxas de cancelamento" value={formatMoney(data.earningCents - data.grossCents + data.commissionCents)} />}
            <View style={{ height: 1, backgroundColor: t.line, borderRadius: radius.pill }} />
            <AmountRow label="Você ganhou" value={formatMoney(data.earningCents)} strong />
            {data.cashReceivedCents > 0 && <AmountRow label="Já recebido em dinheiro" value={formatMoney(data.cashReceivedCents)} />}
          </Card>
          <Card><AmountRow label="Viagens" value={String(data.rides)} /><AmountRow label="Distância em viagem" value={formatDistance(data.distanceM)} /></Card>
        </>
      )}
    </Screen>
  );
}
