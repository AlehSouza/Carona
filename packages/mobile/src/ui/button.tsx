import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Platform, Pressable, type StyleProp, View, type ViewStyle } from 'react-native';
import { radius, useTheme } from '../theme';
import { Text } from './text';

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'warning' | 'info';
  size?: 'large' | 'medium';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}
const tap = () => { if (Platform.OS !== 'web') void Haptics.selectionAsync(); };

export function Button({ label, onPress, kind = 'primary', size = 'large', icon: Icon, loading, disabled, style }: ButtonProps) {
  const t = useTheme();
  const colors = {
    primary: { bg: t.primary, fg: t.onPrimary }, secondary: { bg: t.sunken, fg: t.ink }, ghost: { bg: 'transparent', fg: t.primary }, 
    danger: { bg: t.dangerFill, fg: t.onDanger }, success: { bg: t.successFill, fg: t.onSuccess }, warning: { bg: t.warningFill, fg: t.onWarning }, info: { bg: t.infoFill, fg: t.onInfo },
  }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!loading }} disabled={off}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [{
        minHeight: size === 'large' ? 54 : 44, paddingHorizontal: size === 'large' ? 20 : 14, borderRadius: radius.medium, backgroundColor: colors.bg, opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        transform: [{ scale: pressed ? 0.985 : 1 }], alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8,
        ...(kind === 'secondary' && { borderWidth: 1, borderColor: t.line }),
      }, style]}
    >
      {loading ? <ActivityIndicator color={colors.fg} /> : (
        <>
          {Icon && <Icon size={19} color={colors.fg} />}
          <Text variant={size === 'large' ? 'strong' : 'smallStrong'} style={{ color: colors.fg, textAlign: 'center', flexShrink: 1 }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, floating, badge, disabled }: { icon: LucideIcon; label: string; onPress: () => void; floating?: boolean; badge?: number; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} novas` : label} onPress={onPress} disabled={disabled} hitSlop={6}
      style={({ pressed }) => ({
        width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: floating ? t.surface : t.sunken, opacity: disabled ? 0.45 : pressed ? 0.75 : 1, ...(floating && { boxShadow: t.shadow }),
      })}
    >
      <Icon size={21} color={t.ink} />
      {!!badge && (
        <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: t.route, alignItems: 'center', justifyContent: 'center' }}>
          <Text fixed variant="smallStrong" style={{ color: t.background, fontSize: 12, lineHeight: 16 }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}
