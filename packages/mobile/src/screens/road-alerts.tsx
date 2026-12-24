import { distanceMeters, formatDistance, formatTime, type LatLng, nextRoadAlert, ROAD_ALERT_LABEL, ROAD_ALERT_TONE, ROAD_ALERT_TYPES, type RoadAlertBase, type RoadAlertType, type RoadAlertView } from '@carona/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { CarFront, type LucideIcon, Megaphone, OctagonX, Siren, TrafficCone, TriangleAlert, Waves, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '../api/client';
import { useSocketEvent } from '../api/realtime';
import { errorMessage } from '../lib/form';
import { DEFAULT_CENTER } from '../lib/location';
import type { MapMarker } from '../map/types';
import { radius, useTheme } from '../theme';
import { Button, IconButton } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Text } from '../ui/text';
import { toast } from '../ui/toast';

const ICON: Record<RoadAlertType, LucideIcon> = { ACCIDENT: Siren, TRAFFIC: CarFront, HAZARD: TriangleAlert, CLOSURE: OctagonX, WORKS: TrafficCone, FLOOD: Waves };
const KEY = ['road-alerts'] as const;
const SHOW_WITHIN_M = 8000;
/** A esta distância já dá para ver se o alerta continua valendo. */
const CAN_SEE_M = 150;

/** Alertas em volta de `at`. Com `moving`, avisa do próximo no caminho. */
export function useRoadAlerts({ at, moving = false, route }: { at: LatLng | null; moving?: boolean; route?: LatLng[] }) {
  const client = useQueryClient();
  const center = at ?? DEFAULT_CENTER;
  const { data } = useQuery({
    queryKey: [...KEY, center.lat.toFixed(2), center.lng.toFixed(2)], refetchInterval: 60_000, placeholderData: keepPreviousData,
    queryFn: () => api<RoadAlertView[]>('GET', `/road-alerts?lat=${center.lat}&lng=${center.lng}`),
  });
  const patch = (fn: (list: RoadAlertView[]) => RoadAlertView[]) => client.setQueriesData<RoadAlertView[]>({ queryKey: KEY }, (list) => list && fn(list));
  const put = (alert: RoadAlertBase & Partial<RoadAlertView>) => patch((list) => {
    const known = list.find((a) => a.id === alert.id);
    if (!known && distanceMeters(center, alert) > SHOW_WITHIN_M) return list;
    return [{ mine: false, myVote: null, ...known, ...alert }, ...list.filter((a) => a.id !== alert.id)];
  });
  const drop = (id: string) => patch((list) => list.filter((a) => a.id !== id));
  useSocketEvent('alert:updated', put);
  useSocketEvent('alert:removed', ({ id }) => drop(id));

  const [reporting, setReporting] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const alerts = useMemo(() => data ?? [], [data]);
  const next = useMemo(() => (moving && at ? nextRoadAlert(alerts.filter((a) => !dismissed.includes(a.id) && !a.mine && a.myVote !== false), at, route) : null), [moving, at, alerts, dismissed, route]);
  const markers = useMemo(() => alerts.map((a): MapMarker => ({ id: `alert-${a.id}`, kind: 'alert', alert: a.type, lat: a.lat, lng: a.lng })), [alerts]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return {
    markers, next, busy, reporting, setReporting, selected: alerts.find((a) => a.id === selectedId) ?? null,
    select: (id: string | null) => setSelectedId(id?.replace(/^alert-/, '') ?? null),
    dismiss: (id: string) => setDismissed((d) => [...d, id]),
    report: (type: RoadAlertType) => run(async () => {
      if (!at) return;
      const alert = await api<RoadAlertView>('POST', '/road-alerts', { body: { type, lat: at.lat, lng: at.lng } });
      put(alert);
      setReporting(false);
      toast.success(alert.mine ? 'Alerta publicado. Obrigado por avisar.' : 'Já havia um alerta aqui. Sua confirmação foi somada.');
    }),
    vote: (id: string, present: boolean) => run(async () => {
      try {
        const alert = await api<RoadAlertView>('POST', `/road-alerts/${id}/vote`, { body: { present } });
        if (Date.parse(alert.expiresAt) <= Date.now() || (alert.mine && !present)) drop(id); else put(alert);
        toast.success(present ? 'Confirmado. Obrigado.' : alert.mine ? 'Alerta encerrado.' : 'Resposta registrada. Obrigado.');
      } finally {
        setSelectedId(null);
        void client.invalidateQueries({ queryKey: KEY });
      }
    }),
  };
}
type RoadAlerts = ReturnType<typeof useRoadAlerts>;

export const RoadAlertButton = ({ road }: { road: RoadAlerts }) => <IconButton icon={Megaphone} label="Avisar de um problema na via" onPress={() => road.setReporting(true)} floating />;

function AlertIcon({ type, size = 42 }: { type: RoadAlertType; size?: number }) {
  const t = useTheme();
  const [bg, fg] = { danger: [t.dangerFill, t.onDanger], warning: [t.warningFill, t.onWarning], info: [t.infoFill, t.onInfo] }[ROAD_ALERT_TONE[type]] as [string, string];
  const Icon = ICON[type];
  return <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Icon size={size * 0.55} color={fg} /></View>;
}

/** Faixa do próximo alerta e as janelas de avisar e responder. `place` diz de onde sai o ponto do aviso. */
export function RoadAlertLayer({ road, top, place }: { road: RoadAlerts; top: number; place: string | null }) {
  const t = useTheme();
  const { next, selected } = road;
  const near = next !== null && next.distanceM <= CAN_SEE_M;
  return (
    <>
      {next && (
        // À direita ficam os botões do mapa, com o de emergência: a faixa nunca pode cobri-los.
        <View pointerEvents="box-none" style={{ position: 'absolute', top, left: 18, right: 18 + 46 + 10, alignItems: 'center' }}>
          <View accessibilityLiveRegion="polite" style={{ width: '100%', maxWidth: 420, backgroundColor: t.surface, borderRadius: radius.large, boxShadow: t.shadow, padding: 12, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable accessibilityRole="button" onPress={() => road.select(next.alert.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <AlertIcon type={next.alert.type} />
                <View style={{ flex: 1 }}><Text variant="heading">{ROAD_ALERT_LABEL[next.alert.type]}</Text><Text variant="small" color="muted">{next.distanceM < 30 ? 'Bem aqui' : `A ${formatDistance(next.distanceM)}`}</Text></View>
              </Pressable>
              <IconButton icon={X} label="Fechar aviso" onPress={() => road.dismiss(next.alert.id)} />
            </View>
            {near && next.alert.myVote === null && <Answer road={road} id={next.alert.id} size="medium" />}
          </View>
        </View>
      )}
      <Dialog visible={road.reporting} onClose={() => road.setReporting(false)} title="O que está acontecendo?">
        <Text color="muted">{place ?? 'Ative a localização ou escolha um ponto de embarque para avisar.'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {ROAD_ALERT_TYPES.map((type) => (
            <Pressable
              key={type} accessibilityRole="button" accessibilityLabel={ROAD_ALERT_LABEL[type]} disabled={road.busy || place === null} onPress={() => void road.report(type)}
              style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', alignItems: 'center', gap: 10, paddingVertical: 16, paddingHorizontal: 8, borderRadius: radius.medium, backgroundColor: t.sunken, opacity: road.busy || place === null ? 0.45 : pressed ? 0.75 : 1 })}
            >
              <AlertIcon type={type} size={48} /><Text variant="smallStrong" style={{ textAlign: 'center' }}>{ROAD_ALERT_LABEL[type]}</Text>
            </Pressable>
          ))}
        </View>
      </Dialog>
      <Dialog visible={selected !== null} onClose={() => road.select(null)} title={selected ? ROAD_ALERT_LABEL[selected.type] : ''}>
        {selected && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <AlertIcon type={selected.type} size={48} />
              <View style={{ flex: 1 }}>
                <Text>{selected.mine ? 'Você avisou' : 'Avisado'} às {formatTime(selected.createdAt)}</Text>
                <Text variant="small" color="muted">{selected.confirmations === 0 ? 'Ninguém confirmou ainda' : selected.confirmations === 1 ? 'Confirmado por 1 pessoa' : `Confirmado por ${selected.confirmations} pessoas`}</Text>
              </View>
            </View>
            {selected.mine ? <Button label="Encerrar alerta" kind="danger" loading={road.busy} onPress={() => void road.vote(selected.id, false)} /> : <Answer road={road} id={selected.id} />}
          </>
        )}
      </Dialog>
    </>
  );
}

function Answer({ road, id, size = 'large' }: { road: RoadAlerts; id: string; size?: 'large' | 'medium' }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button style={{ flex: 1 }} size={size} label="Acabou" kind="secondary" disabled={road.busy} onPress={() => void road.vote(id, false)} />
      <Button style={{ flex: 1 }} size={size} label="Continua" disabled={road.busy} onPress={() => void road.vote(id, true)} />
    </View>
  );
}
