import { Button, Dialog, radius, Text, useTheme } from '@carona/mobile';
import { canReserveAt, dayKey, firstReservationTime, formatDayName, formatSchedule, formatTime, RESERVATION_MAX_AHEAD_MS, RESERVATION_STEP_MIN } from '@carona/shared';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

const DAY_MS = 86_400_000;
const STEP_MS = RESERVATION_STEP_MIN * 60_000;
/** Os horários são sempre os de Brasília, que não tem horário de verão. */
const startOfDay = (at: number) => Date.parse(`${dayKey(at)}T00:00:00-03:00`);

/** Escolhe o dia e a hora do embarque. `onChange(null)` volta para "agora". */
export function ScheduleDialog({ visible, value, onClose, onChange }: { visible: boolean; value: string | null; onClose: () => void; onChange: (v: string | null) => void }) {
  return <Dialog visible={visible} onClose={onClose} title="Quando você quer sair?">{visible && <Picker value={value} onChange={(v) => { onChange(v); onClose(); }} />}</Dialog>;
}

function Picker({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [now] = useState(Date.now);
  const first = firstReservationTime(now);
  const [at, setAt] = useState(() => (value && canReserveAt(Date.parse(value), now) ? Date.parse(value) : first));
  const days = Array.from({ length: Math.ceil(RESERVATION_MAX_AHEAD_MS / DAY_MS) }, (_, i) => startOfDay(first) + i * DAY_MS);
  const day = startOfDay(at);
  const times = Array.from({ length: DAY_MS / STEP_MS }, (_, i) => day + i * STEP_MS).filter((v) => v >= first && canReserveAt(v, now));
  const chooseDay = (d: number) => setAt(Math.max(first, d + (at - day)));
  return (
    <>
      <Text color="muted">O preço fica garantido. Começamos a procurar motorista cerca de 10 minutos antes, e você pode cancelar sem custo até lá.</Text>
      <Strip label="Dia" options={days.map((d) => ({ value: d, label: formatDayName(d, now) }))} value={day} onChange={chooseDay} />
      <Strip key={day} label="Hora" options={times.map((v) => ({ value: v, label: formatTime(new Date(v).toISOString()) }))} value={at} onChange={setAt} />
      <Button label={`Reservar para ${formatSchedule(new Date(at).toISOString(), now).replace(/^./, (c) => c.toLowerCase())}`} onPress={() => onChange(new Date(at).toISOString())} />
      {value && <Button label="Ir agora" kind="ghost" onPress={() => onChange(null)} />}
    </>
  );
}

const CHIP = 108;
function Strip({ label, options, value, onChange }: { label: string; options: { value: number; label: string }[]; value: number; onChange: (v: number) => void }) {
  const t = useTheme();
  const [start] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  return (
    <View style={{ gap: 8 }}>
      <Text variant="smallStrong">{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: start * (CHIP + 8), y: 0 }} style={{ marginHorizontal: -22 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 22 }} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)} style={{ minWidth: CHIP, minHeight: 48, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: radius.medium, borderWidth: 1.5, borderColor: on ? t.primary : t.line, backgroundColor: on ? t.primarySoft : 'transparent' }}>
              <Text variant="smallStrong" color={on ? 'primary' : 'ink'} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
