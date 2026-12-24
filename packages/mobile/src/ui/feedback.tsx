import { API_URL } from '../api/client';
import { initials } from '@carona/shared';
import { Image } from 'expo-image';
import { CloudOff, type LucideIcon, Star } from 'lucide-react-native';
import { type ReactNode, useEffect } from 'react';
import { type DimensionValue, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { radius, useTheme } from '../theme';
import { Button } from './button';
import { Text } from './text';

export function Skeleton({ width = '100%', height = 16, round }: { width?: DimensionValue; height?: number; round?: boolean }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => { if (!reduced) opacity.value = withRepeat(withTiming(0.45, { duration: 750 }), -1, true); }, [opacity, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ width, height, borderRadius: round ? height / 2 : 8, backgroundColor: t.line }, style]} />;
}
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  const t = useTheme();
  return (
    <View accessibilityLabel="Carregando" style={{ backgroundColor: t.surface, borderRadius: radius.large, padding: 16, gap: 20 }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Skeleton width={40} height={40} round />
          <View style={{ flex: 1, gap: 8 }}><Skeleton width="65%" /><Skeleton width="40%" height={12} /></View>
        </View>
      ))}
    </View>
  );
}

export function EmptyState({ icon: Icon, title, detail, action }: { icon: LucideIcon; title: string; detail: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24, gap: 8 }}>
      <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}><Icon size={28} color={t.primary} /></View>
      <Text variant="heading" style={{ textAlign: 'center' }}>{title}</Text>
      <Text color="muted" style={{ textAlign: 'center', maxWidth: 340 }}>{detail}</Text>
      {action && <View style={{ marginTop: 12 }}>{action}</View>}
    </View>
  );
}
export const ErrorState = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <EmptyState icon={CloudOff} title="Não deu para carregar" detail={message} action={<Button label="Tentar de novo" kind="secondary" size="medium" onPress={onRetry} />} />
);

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'primary' | 'info' }) {
  const t = useTheme();
  const c = { neutral: [t.sunken, t.muted], success: [t.successSoft, t.success], warning: [t.warningSoft, t.warning], danger: [t.dangerSoft, t.danger], primary: [t.primarySoft, t.primary], info: [t.infoSoft, t.info] }[tone] as [string, string];
  return <View style={{ alignSelf: 'flex-start', backgroundColor: c[0], borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}><Text variant="smallStrong" style={{ color: c[1], fontSize: 13 }}>{label}</Text></View>;
}

export function Notice({ children, tone = 'warning' }: { children: ReactNode; tone?: 'warning' | 'danger' | 'info' | 'info' }) {
  const t = useTheme();
  const c = { warning: [t.warningSoft, t.warning], danger: [t.dangerSoft, t.danger], info: [t.infoSoft, t.info] }[tone] as [string, string];
  return <View style={{ backgroundColor: c[0], borderRadius: radius.medium, padding: 13 }}><Text variant="small" style={{ color: c[1] }}>{children}</Text></View>;
}

export function Avatar({ name, size = 48, photoUrl }: { name: string; size?: number; photoUrl?: string | null | undefined }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Text fixed variant="strong" color="primary" style={{ fontSize: size * 0.36, lineHeight: size * 0.5 }}>{initials(name.replace(/\s*\(demo\)$/, ''))}</Text>
      {photoUrl && <Image source={{ uri: API_URL + photoUrl }} style={{ position: 'absolute', width: size, height: size }} contentFit="cover" accessibilityLabel={`Foto de ${name}`} />}
    </View>
  );
}

const STAR_WORDS = ['Muito ruim', 'Ruim', 'Regular', 'Boa', 'Excelente'];
export function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 4 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: n === value }} accessibilityLabel={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`} onPress={() => onChange(n)} style={{ padding: 5 }}>
            <Star size={36} color={n <= value ? t.warning : t.line} fill={n <= value ? (t.dark ? '#F3B95F' : '#E89A1C') : 'transparent'} strokeWidth={1.6} />
          </Pressable>
        ))}
      </View>
      <Text variant="small" color="muted">{STAR_WORDS[value - 1] ?? 'Toque para avaliar'}</Text>
    </View>
  );
}
export function RatingText({ value }: { value: string }) {
  const t = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Star size={14} color={t.warning} fill={t.warning} /><Text variant="smallStrong">{value}</Text></View>;
}
