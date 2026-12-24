import { api, Button, Choice, errorMessage, Field, keys, Notice, Screen, toast, useGoBack, uuid } from '@carona/mobile';
import { cardBrand, isCardExpired, isValidCardNumber, onlyDigits, type PaymentMethodType, type PaymentMethodView } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { useBooking } from '@/booking';

const group = (v: string) => onlyDigits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
const expiry = (v: string) => { const d = onlyDigits(v).slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };

export default function NewPayment() {
  const client = useQueryClient();
  const goBack = useGoBack();
  const [type, setType] = useState<PaymentMethodType>('PIX');
  const [card, setCard] = useState({ number: '', holder: '', expiry: '', cvv: '' });
  const [errors, setErrors] = useState<Partial<typeof card>>({});
  const [loading, setLoading] = useState(false);
  const change = (k: keyof typeof card, v: string) => { setCard((c) => ({ ...c, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const save = async () => {
    let body: object = { type };
    if (type === 'CARD') {
      const [mm, yy] = card.expiry.split('/');
      const month = Number(mm);
      const year = 2000 + Number(yy);
      const next: Partial<typeof card> = {};
      if (!isValidCardNumber(card.number)) next.number = 'Confira o número do cartão.';
      if (card.holder.trim().length < 3) next.holder = 'Informe o nome impresso no cartão.';
      if (!yy || yy.length !== 2 || month < 1 || month > 12) next.expiry = 'Use MM/AA.';
      else if (isCardExpired(month, year)) next.expiry = 'Cartão vencido.';
      if (!/^\d{3,4}$/.test(card.cvv)) next.cvv = 'CVV inválido.';
      if (Object.keys(next).length) return setErrors(next);
      const digits = onlyDigits(card.number);
      // Faz o papel do SDK do gateway: número e CVV ficam no aparelho e só o token segue para a API.
      const token = `sim_${digits.endsWith('0002') ? 'decline-' : ''}${uuid()}`;
      body = { type, token, brand: cardBrand(digits), last4: digits.slice(-4), holder: card.holder.trim().toUpperCase(), expMonth: month, expYear: year };
    }
    setLoading(true);
    try {
      const method = await api<PaymentMethodView>('POST', '/payment-methods', { body });
      useBooking.getState().set({ paymentMethodId: method.id });
      await client.invalidateQueries({ queryKey: keys.paymentMethods });
      toast.success(`${method.label} adicionado.`);
      goBack();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen title="Adicionar pagamento" footer={<Button label="Adicionar" onPress={() => void save()} loading={loading} />}>
      <Choice options={[{ value: 'PIX', label: 'Pix' }, { value: 'CARD', label: 'Cartão' }, { value: 'CASH', label: 'Dinheiro' }]} value={type} onChange={setType} />
      {type === 'CARD' ? (
        <>
          <Notice>Ambiente de simulação: use um cartão de teste, nunca um real. 4242 4242 4242 4242 é aprovado e 4000 0000 0000 0002 é recusado.</Notice>
          <Field label="Número do cartão" keyboardType="number-pad" autoComplete="off" value={card.number} onChangeText={(v) => change('number', group(v))} error={errors.number} />
          <Field label="Nome impresso" autoCapitalize="characters" value={card.holder} onChangeText={(v) => change('holder', v)} error={errors.holder} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}><Field label="Validade" placeholder="MM/AA" keyboardType="number-pad" value={card.expiry} onChangeText={(v) => change('expiry', expiry(v))} error={errors.expiry} /></View>
            <View style={{ flex: 1 }}><Field label="CVV" keyboardType="number-pad" maxLength={4} secureTextEntry value={card.cvv} onChangeText={(v) => change('cvv', onlyDigits(v))} error={errors.cvv} /></View>
          </View>
        </>
      ) : <Notice tone="primary">{type === 'PIX' ? 'A cobrança por Pix é simulada ao fim da corrida.' : 'Pague direto ao motorista quando chegar ao destino.'}</Notice>}
    </Screen>
  );
}
