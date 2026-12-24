import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, type RefreshControlProps, ScrollView, type StyleProp, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, useTheme } from '../theme';
import { IconButton } from './button';
import { Text } from './text';

interface ScreenProps {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  back?: boolean;
  scroll?: boolean;
  /** Tela de uma aba: sem voltar e com folga para a barra inferior. */
  tab?: boolean;
  right?: ReactNode;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}
/** Altura que a barra inferior flutuante ocupa, com a margem. */
export const TAB_BAR_SPACE = 84;
const column: ViewStyle = { width: '100%', maxWidth: 600, alignSelf: 'center' };

export function useGoBack() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

export function Screen({ title, subtitle, children, footer, tab = false, right, back = !tab, scroll = true, refreshControl }: ScreenProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useGoBack();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.background }}>
      <View style={[column, { paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 12, gap: 14 }]}>
        {back && <View style={{ flexDirection: 'row' }}><IconButton icon={ArrowLeft} label="Voltar" onPress={goBack} floating /></View>}
        {title && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="title" accessibilityRole="header" style={{ fontSize: 27, lineHeight: 32 }}>{title}</Text>
              {subtitle && <Text color="muted">{subtitle}</Text>}
            </View>
            {right}
          </View>
        )}
      </View>
      {scroll ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[column, { padding: 20, paddingTop: 8, gap: 16, paddingBottom: footer ? 20 : insets.bottom + (tab ? TAB_BAR_SPACE + 24 : 32) }]} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
          {children}
        </ScrollView>
      ) : <View style={[column, { flex: 1 }]}>{children}</View>}
      {footer && <View style={[column, { padding: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 8, gap: 10 }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderRadius: radius.large, padding: 16, gap: 12 }, style]}>{children}</View>;
}

/** Itens de lista dentro de um cartão, com divisória alinhada ao texto. */
export function RowGroup({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ backgroundColor: t.surface, borderRadius: radius.large, overflow: 'hidden' }}>{children}</View>;
}

export function Row({ icon: Icon, title, detail, onPress, right, first, danger, leading }: {
  icon?: LucideIcon; leading?: ReactNode; title: string; detail?: string | undefined; onPress?: () => void; right?: ReactNode; first?: boolean; danger?: boolean;
}) {
  const t = useTheme();
  const content = (
    <>
      {leading ?? (Icon && <Icon size={21} color={danger ? t.danger : t.primary} />)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="strong" color={danger ? 'danger' : 'ink'} numberOfLines={1}>{title}</Text>
        {detail ? <Text variant="small" color="muted" numberOfLines={2}>{detail}</Text> : null}
      </View>
      {right ?? (onPress && !danger ? <ChevronRight size={19} color={t.muted} /> : null)}
    </>
  );
  const base: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderTopColor: t.line };
  if (!onPress) return <View style={base}>{content}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}, ${detail}` : title} onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: t.sunken }]}>{content}</Pressable>;
}
