import { radius, Text, useTheme, VehicleArt } from '@carona/mobile';
import type { CategoryView } from '@carona/shared';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, type StyleProp, View, type ViewStyle } from 'react-native';
import { useBooking } from './booking';

/** Cor do desenho de cada categoria, só para diferenciar uma da outra. */
export const CATEGORY_PAINT: Record<string, string> = { ECONOMICO: 'Branco', COMFORT: 'Prata', EXECUTIVO: 'Preto', MOTO: 'Laranja' };

export function Tile({ label, detail, art, onPress, style }: { label: string; detail?: string; art: ReactNode; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${label}, ${detail}` : label} onPress={onPress} style={({ pressed }) => [{ backgroundColor: t.sunken, borderRadius: radius.medium, padding: 14, gap: 10, justifyContent: 'space-between', opacity: pressed ? 0.75 : 1 }, style]}>
      <View style={{ height: 40, alignItems: 'flex-end', justifyContent: 'center' }}>{art}</View>
      <View><Text variant="strong" numberOfLines={1}>{label}</Text>{detail && <Text variant="small" color="muted" numberOfLines={2}>{detail}</Text>}</View>
    </Pressable>
  );
}

/** Escolhe a categoria e segue para o destino. */
export function useStartRide() {
  const router = useRouter();
  return (category?: CategoryView['code'], later = false) => {
    if (category) useBooking.getState().set({ category });
    router.push({ pathname: '/search', params: { field: 'destination', ...(later && { later: '1' }) } });
  };
}
export const CategoryArt = ({ category, width = 78 }: { category: Pick<CategoryView, 'code' | 'vehicleType'>; width?: number }) => <VehicleArt type={category.vehicleType} color={CATEGORY_PAINT[category.code]} width={category.vehicleType === 'MOTO' ? width * 0.8 : width} />;
