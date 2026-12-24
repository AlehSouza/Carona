import { Eye, EyeOff } from 'lucide-react-native';
import { type ComponentRef, type Ref, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, type TextInputProps, View } from 'react-native';
import { fonts, radius, useFontSize, useTheme } from '../theme';
import { Text } from './text';

interface FieldProps extends TextInputProps { label: string; error?: string | undefined; hint?: string; inputRef?: Ref<ComponentRef<typeof TextInput>> }

export function Field({ label, error, hint, secureTextEntry, multiline, inputRef, style, ...props }: FieldProps) {
  const t = useTheme();
  const fontSize = useFontSize(16);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="smallStrong">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', borderRadius: radius.medium, borderWidth: 1.5, borderColor: error ? t.danger : focused ? t.primary : t.line, backgroundColor: t.surface }}>
        <TextInput
          ref={inputRef} accessibilityLabel={label} aria-invalid={!!error} placeholderTextColor={t.muted} maxFontSizeMultiplier={1.4} multiline={multiline} secureTextEntry={secureTextEntry && hidden}
          {...props}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e); }} onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
          style={[{ flex: 1, minWidth: 0, minHeight: multiline ? 120 : 51, paddingHorizontal: 15, paddingVertical: multiline ? 13 : 0, color: t.ink, fontSize, fontFamily: fonts.regular, textAlignVertical: multiline ? 'top' : 'center' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), style]}
        />
        {secureTextEntry && (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Mostrar senha' : 'Ocultar senha'} onPress={() => setHidden(!hidden)} style={{ padding: 14 }}>
            {hidden ? <Eye size={20} color={t.muted} /> : <EyeOff size={20} color={t.muted} />}
          </Pressable>
        )}
      </View>
      {error ? <Text variant="small" color="danger" accessibilityLiveRegion="polite">{error}</Text> : hint ? <Text variant="small" color="muted">{hint}</Text> : null}
    </View>
  );
}

export function CodeField({ value, onChange, error, onComplete }: { value: string; onChange: (v: string) => void; error?: string | undefined; onComplete?: () => void }) {
  const t = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View style={{ gap: 8 }}>
      <Pressable accessible={false} onPress={() => input.current?.focus()} style={{ flexDirection: 'row', gap: 8 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ flex: 1, maxWidth: 56, height: 58, borderRadius: radius.medium, borderWidth: 1.5, borderColor: error ? t.danger : i === value.length ? t.primary : t.line, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="title">{value[i] ?? ''}</Text>
          </View>
        ))}
        <TextInput
          ref={input} accessibilityLabel="Código de 6 números" autoFocus value={value} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} caretHidden
          onChangeText={(v) => { const d = v.replace(/\D/g, ''); onChange(d); if (d.length === 6) setTimeout(() => onComplete?.(), 0); }}
          style={{ position: 'absolute', inset: 0, opacity: 0.011, fontSize: 16 }}
        />
      </Pressable>
      {error && <Text variant="small" color="danger">{error}</Text>}
    </View>
  );
}

export function Choice<T extends string>({ options, value, onChange, label }: { options: readonly { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; label?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label && <Text variant="smallStrong">{label}</Text>}
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 15, borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? t.primary : t.line, backgroundColor: on ? t.primarySoft : t.surface }}>
              <Text variant="smallStrong" color={on ? 'primary' : 'ink'}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: t.sunken, borderRadius: radius.medium, padding: 4 }}>
      {options.map((o) => (
        <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: o.value === value }} onPress={() => onChange(o.value)} style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.small, backgroundColor: o.value === value ? (t.dark ? t.line : t.surface) : 'transparent' }}>
          <Text variant="smallStrong" color={o.value === value ? 'ink' : 'muted'}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
