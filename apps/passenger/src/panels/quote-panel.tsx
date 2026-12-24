import { api, ApiError, Button, Dialog, ErrorState, errorMessage, Field, keys, MapPanel, Notice, radius, Skeleton, Text, toast, useTheme, uuid } from '@carona/mobile';
import { calculateDiscount, type CouponCheckView, formatDistance, formatDuration, formatMoney, type QuoteView, type RideView } from '@carona/shared';
import { type UseQueryResult, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Banknote, Bike, Car, CarFront, ChevronRight, CreditCard, Gem, type LucideIcon, QrCode, TicketPercent, UserRound } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useBooking } from '@/booking';
import { usePaymentMethods } from '@/queries';

const CATEGORY_ICON: Record<string, LucideIcon> = { ECONOMICO: Car, COMFORT: CarFront, EXECUTIVO: Gem, MOTO: Bike };
export const PAYMENT_ICON: Record<string, LucideIcon> = { CARD: CreditCard, PIX: QrCode, CASH: Banknote };

export function QuotePanel({ quote, onHeight }: { quote: UseQueryResult<QuoteView>; onHeight: (h: number) => void }) {
  const t = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const { category, set, paymentMethodId, coupon, destination, reset } = useBooking();
  const methods = usePaymentMethods();
  const [dialog, setDialog] = useState<'payment' | 'coupon' | null>(null);
  const [code, setCode] = useState('');
  const [couponError, setCouponError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ signature: string; key: string } | null>(null);

  const options = quote.data?.options ?? [];
  const selected = options.find((o) => o.code === category) ?? options[0];
  const method = methods.data?.find((m) => m.id === paymentMethodId) ?? methods.data?.find((m) => m.isDefault) ?? methods.data?.[0];
  const discount = (fare: number) => (coupon ? calculateDiscount(coupon, fare) : 0);

  const applyCoupon = async () => {
    setBusy(true);
    setCouponError(undefined);
    try {
      const r = await api<CouponCheckView>('POST', '/coupons/check', { body: { code, quoteId: quote.data?.id, categoryCode: selected?.code } });
      set({ coupon: r.coupon });
      setDialog(null);
      toast.success('Cupom aplicado.');
    } catch (e) {
      setCouponError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const request = async () => {
    if (!quote.data || !selected) return;
    if (!method) return router.push('/payments/new');
    setBusy(true);
    const body = { quoteId: quote.data.id, categoryCode: selected.code, paymentMethodId: method.id, ...(coupon && { couponCode: coupon.code }) };
    // A mesma tentativa reaproveita a chave: repetir depois de uma falha de rede não cria outra corrida.
    const signature = JSON.stringify(body);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: uuid() };
    try {
      const ride = await api<RideView>('POST', '/rides', { body, headers: { 'Idempotency-Key': attempt.current.key } });
      attempt.current = null;
      client.setQueryData(keys.activeRide, ride);
      void client.invalidateQueries({ queryKey: keys.coupons });
      reset();
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      if (err?.code === 'QUOTE_EXPIRED') void quote.refetch();
      if (err?.code === 'ACTIVE_RIDE') void client.invalidateQueries({ queryKey: keys.activeRide });
      if (err?.code === 'COUPON_INVALID') set({ coupon: null });
      if (err?.code === 'PAYMENT_DUE' && err.fields?.['rideId']) router.push(`/rides/${err.fields['rideId']}`);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (quote.error && !quote.data) return <MapPanel contentKey="quote-error" onHeight={onHeight}><ErrorState message={errorMessage(quote.error)} onRetry={() => void quote.refetch()} /></MapPanel>;
  const PayIcon = method ? PAYMENT_ICON[method.type]! : CreditCard;
  const chip = (Icon: LucideIcon, label: string, onPress: () => void, tone?: boolean) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderRadius: radius.medium, backgroundColor: tone ? t.successSoft : t.sunken, opacity: pressed ? 0.75 : 1 })}>
      <Icon size={19} color={tone ? t.success : t.primary} /><Text variant="smallStrong" color={tone ? 'success' : 'ink'} numberOfLines={1} style={{ flex: 1 }}>{label}</Text><ChevronRight size={16} color={t.muted} />
    </Pressable>
  );
  return (
    <>
      <MapPanel
        contentKey="quote" onHeight={onHeight}
        footer={(
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {chip(PayIcon, method?.label ?? 'Pagamento', () => (methods.data?.length ? setDialog('payment') : router.push('/payments/new')))}
              {chip(TicketPercent, coupon?.code ?? 'Cupom', () => { setCode(coupon?.code ?? ''); setCouponError(undefined); setDialog('coupon'); }, !!coupon)}
            </View>
            <Button label={selected ? (method ? `Pedir ${selected.name}` : 'Escolher pagamento') : 'Calculando preço'} onPress={() => void request()} loading={busy && dialog === null} disabled={!selected || methods.isPending} />
          </>
        )}
      >
        <View style={{ gap: 2 }}>
          <Text variant="heading" accessibilityRole="header" numberOfLines={1}>{destination?.label}</Text>
          {quote.data ? <Text variant="small" color="muted">{formatDistance(quote.data.distanceM)}, cerca de {formatDuration(quote.data.durationS)}</Text> : <Skeleton width={150} height={14} />}
        </View>
        {quote.data?.routeSource === 'estimate' && <Notice>O serviço de rotas não respondeu. Distância e preço foram estimados em linha reta.</Notice>}
        <View accessibilityRole="radiogroup" style={{ gap: 6, marginHorizontal: -8 }}>
          {!quote.data ? [0, 1, 2].map((i) => <View key={i} style={{ flexDirection: 'row', gap: 14, padding: 12, alignItems: 'center' }}><Skeleton width={42} height={42} round /><View style={{ flex: 1, gap: 7 }}><Skeleton width="45%" /><Skeleton width="65%" height={12} /></View><Skeleton width={62} height={18} /></View>)
            : options.map((o) => {
              const Icon = CATEGORY_ICON[o.code] ?? Car;
              const on = o.code === selected?.code;
              const off = discount(o.fareCents);
              return (
                <Pressable key={o.code} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${o.name}, ${formatMoney(o.fareCents - off)}`} onPress={() => set({ category: o.code })} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, padding: 11, borderRadius: radius.medium, borderWidth: 2, borderColor: on ? t.primary : 'transparent', backgroundColor: on ? t.primarySoft : 'transparent' }}>
                  <Icon size={27} color={t.primary} strokeWidth={1.7} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Text variant="strong">{o.name}</Text><UserRound size={13} color={t.muted} /><Text variant="small" color="muted" style={{ marginLeft: -4 }}>{o.seats}</Text></View>
                    <Text variant="small" color="muted" numberOfLines={1}>{o.pickupEtaS === null ? 'Nenhum motorista por perto agora' : `Chega em ${formatDuration(o.pickupEtaS)}`}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text variant="strong">{formatMoney(o.fareCents - off)}</Text>
                    {off > 0 && <Text variant="small" color="muted" style={{ textDecorationLine: 'line-through' }}>{formatMoney(o.fareCents)}</Text>}
                  </View>
                </Pressable>
              );
            })}
        </View>
      </MapPanel>
      <Dialog visible={dialog === 'payment'} onClose={() => setDialog(null)} title="Como você quer pagar?">
        <View style={{ gap: 8 }}>
          {methods.data?.map((m) => {
            const Icon = PAYMENT_ICON[m.type]!;
            const on = m.id === method?.id;
            return <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { set({ paymentMethodId: m.id }); setDialog(null); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, borderRadius: radius.medium, borderWidth: 1.5, borderColor: on ? t.primary : t.line, backgroundColor: on ? t.primarySoft : t.surface }}><Icon size={21} color={t.primary} /><Text variant="strong">{m.label}</Text></Pressable>;
          })}
        </View>
        <Button label="Adicionar forma de pagamento" kind="ghost" onPress={() => { setDialog(null); router.push('/payments/new'); }} />
      </Dialog>
      <Dialog visible={dialog === 'coupon'} onClose={() => setDialog(null)} title="Cupom de desconto">
        <Field label="Código" autoCapitalize="characters" autoCorrect={false} value={code} onChangeText={(v) => { setCode(v); setCouponError(undefined); }} error={couponError} onSubmitEditing={() => void applyCoupon()} />
        <Button label="Aplicar" onPress={() => void applyCoupon()} loading={busy} disabled={code.trim().length < 2} />
        {coupon && <Button label="Remover cupom" kind="danger" onPress={() => { set({ coupon: null }); setDialog(null); }} />}
      </Dialog>
    </>
  );
}
