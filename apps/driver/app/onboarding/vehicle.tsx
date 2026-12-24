import { api, Button, Field, keys, Notice, Screen, Segmented, useForm } from '@carona/mobile';
import { type DriverMeView, vehicleSchema, type VehicleType } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useDriver } from '@/queries';

export default function Vehicle() {
  const client = useQueryClient();
  const router = useRouter();
  const { data } = useDriver();
  const current = data?.driver?.vehicle;
  const approved = data?.driver?.status === 'APPROVED';
  const form = useForm(vehicleSchema, { type: (current?.type ?? 'CAR') as VehicleType, make: current?.make ?? '', model: current?.model ?? '', year: current ? String(current.year) : '', color: current?.color ?? '', plate: current?.plate ?? '' }, async (body) => {
    client.setQueryData(keys.driver, await api<{ driver: DriverMeView }>('PUT', '/driver/vehicle', { body }));
    router.replace('/onboarding/documents');
  });
  return (
    <Screen title="Seu veículo" footer={<Button label="Continuar" onPress={form.submit} loading={form.submitting} />}>
      {approved && <Notice>Trocar de veículo exige novo CRLV e nova análise. Até lá, você não recebe corridas.</Notice>}
      <Segmented options={[{ value: 'CAR', label: 'Carro' }, { value: 'MOTO', label: 'Moto' }]} value={form.values.type} onChange={(v) => form.set('type', v)} />
      {form.errors.type && <Notice tone="danger">{form.errors.type}</Notice>}
      <Field label="Marca" autoCapitalize="words" {...form.field('make')} />
      <Field label="Modelo" autoCapitalize="words" {...form.field('model')} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Ano" keyboardType="number-pad" maxLength={4} {...form.field('year')} /></View>
        <View style={{ flex: 1 }}><Field label="Cor" autoCapitalize="words" {...form.field('color')} /></View>
      </View>
      <Field label="Placa" placeholder="ABC1D23" autoCapitalize="characters" autoCorrect={false} maxLength={8} {...form.field('plate')} />
    </Screen>
  );
}
