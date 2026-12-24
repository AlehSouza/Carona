import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, useIsWide, useTheme } from '../theme';
import { Button } from './button';
import { Text } from './text';

export function Dialog({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Fechar" onPress={onClose} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(6, 18, 21, 0.55)' }} />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: wide ? 440 : 600, maxHeight: '88%', backgroundColor: t.surface, borderRadius: radius.large, ...(!wide && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }) }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, paddingBottom: wide ? 22 : Math.max(insets.bottom, 12) + 12, gap: 14 }}>
            <Text variant="title" accessibilityRole="header">{title}</Text>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function ConfirmDialog({ visible, onClose, title, detail, confirm, onConfirm, loading, danger }: {
  visible: boolean; onClose: () => void; title: string; detail: string; confirm: string; onConfirm: () => void; loading?: boolean; danger?: boolean;
}) {
  return (
    <Dialog visible={visible} onClose={onClose} title={title}>
      <Text color="muted">{detail}</Text>
      <Button label={confirm} kind={danger ? 'danger' : 'primary'} onPress={onConfirm} loading={loading} />
      <Button label="Voltar" kind="ghost" onPress={onClose} />
    </Dialog>
  );
}
