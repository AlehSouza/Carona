import { CircleAlert, CircleCheck } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { paletteFor, radius, useAppearance, useTheme } from '../theme';
import { Text } from './text';

interface ToastState { current: { id: number; text: string; tone: 'success' | 'danger' } | null }
const useToast = create<ToastState>(() => ({ current: null }));
let next = 1;
const show = (text: string, tone: 'success' | 'danger') => useToast.setState({ current: { id: next++, text, tone } });
export const toast = { success: (text: string) => show(text, 'success'), error: (text: string) => show(text, 'danger') };

export function ToastHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const current = useToast((s) => s.current);
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => useToast.setState({ current: null }), 4500);
    return () => clearTimeout(timer);
  }, [current]);
  const colorBlind = useAppearance((s) => s.colorBlind);
  if (!current) return null;
  // O aviso é escuro nos dois modos, então usa sempre as cores do tema escuro.
  const tones = paletteFor({ mode: 'dark', colorBlind });
  const Icon = current.tone === 'success' ? CircleCheck : CircleAlert;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 12, left: 16, right: 16, alignItems: 'center', zIndex: 10_000 }}>
      <Animated.View key={current.id} entering={FadeInUp.duration(220)} exiting={FadeOutUp.duration(160)} style={{ maxWidth: 480 }}>
        <Pressable accessibilityRole="alert" accessibilityLiveRegion="polite" onPress={() => useToast.setState({ current: null })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tones.sunken, borderRadius: radius.medium, paddingHorizontal: 16, paddingVertical: 13, boxShadow: t.shadow }}>
          <Icon size={20} color={current.tone === 'success' ? tones.success : tones.danger} />
          <Text variant="smallStrong" style={{ color: '#FFF', flexShrink: 1 }}>{current.text}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
