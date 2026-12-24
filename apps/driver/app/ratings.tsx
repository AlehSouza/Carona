import { Card, EmptyState, ErrorState, errorMessage, RatingText, Screen, SkeletonList, Text, useTheme } from '@carona/mobile';
import { formatDay, formatRating } from '@carona/shared';
import { Star } from 'lucide-react-native';
import { View } from 'react-native';
import { useRatings } from '@/queries';

export default function Ratings() {
  const t = useTheme();
  const { data, isPending, error, refetch } = useRatings();
  return (
    <Screen title="Avaliações recebidas">
      {isPending ? <SkeletonList rows={4} /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        : data.count === 0 ? <EmptyState icon={Star} title="Nenhuma avaliação ainda" detail="As notas dos passageiros aparecem aqui, sem identificar quem avaliou." /> : (
          <>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 22 }}>
              <View><Text variant="display">{formatRating(data.average)}</Text><Text variant="small" color="muted">{data.count} avaliações</Text></View>
              <View style={{ flex: 1, gap: 6 }}>
                {data.distribution.map((n, i) => (
                  <View key={i} accessibilityLabel={`${5 - i} estrelas: ${n}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text variant="small" color="muted" style={{ width: 10 }}>{5 - i}</Text>
                    <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: t.sunken }}><View style={{ height: 7, borderRadius: 4, width: `${(n / data.count) * 100}%`, backgroundColor: t.warning }} /></View>
                  </View>
                ))}
              </View>
            </Card>
            {data.items.map((r) => (
              <Card key={r.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><RatingText value={String(r.stars)} /><Text variant="small" color="muted">{formatDay(r.createdAt)}</Text></View>
                {r.comment && <Text>{r.comment}</Text>}
                {r.tags.length > 0 && <Text variant="small" color="muted">{r.tags.join(', ')}</Text>}
              </Card>
            ))}
          </>
        )}
    </Screen>
  );
}
