import { radius, Text, useTheme } from '@carona/mobile';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { CircleUserRound, House, LayoutGrid, type LucideIcon, ReceiptText } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBooking } from './booking';

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: 'Início', icon: House }, options: { label: 'Opções', icon: LayoutGrid }, rides: { label: 'Atividade', icon: ReceiptText }, profile: { label: 'Conta', icon: CircleUserRound },
};

/** Barra flutuante. Some quando o mapa está em uso, para o painel da corrida ficar com a tela toda. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const mapInUse = useBooking((s) => s.mapInUse);
  if (mapInUse && state.routes[state.index]?.name === 'index') return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 14), alignItems: 'center', paddingHorizontal: 20 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', width: '100%', maxWidth: 400, padding: 5, gap: 2, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, boxShadow: t.shadow }}>
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const on = i === state.index;
          const press = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!on && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: on }} aria-selected={on} onPress={press} style={({ pressed }) => ({ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: radius.pill, backgroundColor: on ? t.primarySoft : 'transparent', opacity: pressed ? 0.7 : 1 })}>
              <tab.icon size={21} color={on ? t.primary : t.muted} strokeWidth={on ? 2.4 : 2} />
              <Text fixed variant="smallStrong" color={on ? 'primary' : 'muted'} style={{ fontSize: 12, lineHeight: 15 }}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
