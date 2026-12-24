import type { ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, useIsWide, useTheme } from '../theme';

export const PANEL_WIDTH = 412;

/** Painel sobre o mapa: embaixo no celular, à esquerda no computador. Informa a altura para o mapa se ajustar. */
export function MapPanel({ children, footer, onHeight, contentKey }: { children: ReactNode; footer?: ReactNode; onHeight?: (h: number) => void; contentKey: string }) {
  const t = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Animated.View
      layout={LinearTransition.duration(220)}
      onLayout={(e) => onHeight?.(wide ? 0 : e.nativeEvent.layout.height)}
      style={[
        { position: 'absolute', backgroundColor: t.surface, boxShadow: t.shadow, overflow: 'hidden' },
        wide ? { left: 24, bottom: 24, width: PANEL_WIDTH, maxHeight: height - 130, borderRadius: radius.large } : { left: 0, right: 0, bottom: 0, maxHeight: height * 0.66, borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large },
      ]}
    >
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: footer ? 12 : wide ? 20 : Math.max(insets.bottom, 12) + 8 }}>
        <Animated.View key={contentKey} entering={FadeInDown.duration(240)} style={{ gap: 16 }}>{children}</Animated.View>
      </ScrollView>
      {footer && <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: wide ? 20 : Math.max(insets.bottom, 12) + 8, gap: 10 }}>{footer}</View>}
    </Animated.View>
  );
}
