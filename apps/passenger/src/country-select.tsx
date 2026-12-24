import { Dialog, Field, radius, Text, useTheme } from '@carona/mobile';
import { COUNTRIES, COUNTRY_NAME } from '@carona/shared';
import * as FLAGS from 'country-flag-icons/string/3x2';
import { Check, ChevronDown } from 'lucide-react-native';
import { memo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

/** Bandeira desenhada, e não emoji: o Windows não mostra emojis de bandeira. */
const Flag = memo(function Flag({ code, size = 30 }: { code: string; size?: number }) {
  const xml = (FLAGS as Record<string, string>)[code];
  return <View style={{ width: size, height: (size * 2) / 3, borderRadius: 4, overflow: 'hidden' }}>{xml && <SvgXml xml={xml} width={size} height={(size * 2) / 3} />}</View>;
});
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function CountrySelect({ label, value, onChange }: { label: string; value: string; onChange: (code: string) => void }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const found = COUNTRIES.filter((c) => plain(c.name).includes(plain(q.trim())));
  // O país já escolhido abre a lista, para não obrigar a procurar.
  const list = q ? found : [...found.filter((c) => c.code === value), ...found.filter((c) => c.code !== value)];
  const close = () => { setOpen(false); setQ(''); };
  return (
    <View style={{ gap: 6 }}>
      <Text variant="smallStrong">{label}</Text>
      <Pressable accessibilityRole="combobox" accessibilityLabel={`${label}: ${COUNTRY_NAME[value]}`} aria-expanded={open} onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 15, borderRadius: radius.medium, borderWidth: 1.5, borderColor: t.line, backgroundColor: t.surface, opacity: pressed ? 0.75 : 1 })}>
        <Flag code={value} /><Text style={{ flex: 1 }} numberOfLines={1}>{COUNTRY_NAME[value]}</Text><ChevronDown size={19} color={t.muted} />
      </Pressable>
      <Dialog visible={open} onClose={close} title={label} list>
        <Field label="Buscar país" autoCorrect={false} value={q} onChangeText={setQ} />
        <FlatList
          data={list} keyExtractor={(c) => c.code} keyboardShouldPersistTaps="handled" style={{ flex: 1, marginHorizontal: -22 }} initialNumToRender={12} windowSize={5}
          ListEmptyComponent={<Text color="muted" style={{ textAlign: 'center', padding: 24 }}>Nenhum país com esse nome.</Text>}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={{ selected: item.code === value }} onPress={() => { onChange(item.code); close(); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 22, backgroundColor: pressed ? t.sunken : 'transparent' })}>
              <Flag code={item.code} /><Text variant={item.code === value ? 'strong' : 'body'} style={{ flex: 1 }}>{item.name}</Text>{item.code === value && <Check size={19} color={t.primary} />}
            </Pressable>
          )}
        />
      </Dialog>
    </View>
  );
}
