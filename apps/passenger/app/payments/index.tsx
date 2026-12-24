import { api, Badge, Button, Dialog, EmptyState, ErrorState, errorMessage, keys, Notice, Row, RowGroup, Screen, SkeletonList, toast, useConfig } from '@carona/mobile';
import { COUNTRY_NAME, type PaymentMethodView } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CreditCard } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { PAYMENT_ICON } from '@/panels/quote-panel';
import { usePaymentMethods } from '@/queries';

export default function Payments() {
  const router = useRouter();
  const client = useQueryClient();
  const { data: config } = useConfig();
  const { data, isPending, error, refetch } = usePaymentMethods();
  const [selected, setSelected] = useState<PaymentMethodView | null>(null);
  const [busy, setBusy] = useState(false);
  const run = (method: 'POST' | 'DELETE', path: string, done: string) => {
    setBusy(true);
    api(method, path).then(() => { toast.success(done); setSelected(null); return client.invalidateQueries({ queryKey: keys.paymentMethods }); }).catch((e: unknown) => toast.error(errorMessage(e))).finally(() => setBusy(false));
  };
  return (
    <Screen title="Pagamento" footer={<Button label="Adicionar forma de pagamento" onPress={() => router.push('/payments/new')} />}>
      {config?.paymentsSimulated && <Notice tone="info">Pagamentos simulados: nenhum valor real é cobrado.</Notice>}
      {isPending ? <SkeletonList rows={3} /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        : data.length === 0 ? <EmptyState icon={CreditCard} title="Nenhuma forma de pagamento" detail="Adicione Pix, cartão ou dinheiro para pedir sua primeira corrida." />
        : <RowGroup>{data.map((m, i) => <Row key={m.id} first={i === 0} icon={PAYMENT_ICON[m.type]!} title={m.label} detail={m.country ? COUNTRY_NAME[m.country] : undefined} onPress={() => setSelected(m)} right={m.isDefault ? <View><Badge label="Principal" tone="primary" /></View> : undefined} />)}</RowGroup>}
      <Dialog visible={selected !== null} onClose={() => setSelected(null)} title={selected?.label ?? ''}>
        {selected && !selected.isDefault && <Button label="Usar como principal" kind="secondary" loading={busy} onPress={() => run('POST', `/payment-methods/${selected.id}/default`, 'Forma principal alterada.')} />}
        {selected && <Button label="Remover" kind="danger" loading={busy} onPress={() => run('DELETE', `/payment-methods/${selected.id}`, 'Forma de pagamento removida.')} />}
      </Dialog>
    </Screen>
  );
}
