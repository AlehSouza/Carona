import { api, Button, Choice, Field, keys, Screen, useForm } from '@carona/mobile';
import { type DriverMeView, driverProfileSchema, onlyDigits } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { z } from 'zod';

const maskDate = (v: string) => onlyDigits(v).slice(0, 8).replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');
const maskCpf = (v: string) => onlyDigits(v).slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');
const toIso = (v: unknown) => { const [d, m, y] = String(v).split('/'); return `${y ?? ''}-${m ?? ''}-${d ?? ''}`; };
const schema = z.preprocess((v) => { const o = v as Record<string, unknown>; return { ...o, birthDate: toIso(o['birthDate']), cnhExpiresAt: toIso(o['cnhExpiresAt']) }; }, driverProfileSchema);
const CATEGORIES = ['A', 'B', 'AB', 'C', 'D', 'E'] as const;

export default function Personal() {
  const client = useQueryClient();
  const router = useRouter();
  const form = useForm(schema, { cpf: '', birthDate: '', cnhNumber: '', cnhCategory: 'B' as string, cnhExpiresAt: '' }, async (body) => {
    client.setQueryData(keys.driver, await api<{ driver: DriverMeView }>('PUT', '/driver/profile', { body }));
    router.replace('/onboarding/vehicle');
  });
  return (
    <Screen title="Dados pessoais e CNH" subtitle="CPF e CNH são guardados com criptografia." footer={<Button label="Continuar" onPress={form.submit} loading={form.submitting} />}>
      <Field label="CPF" keyboardType="number-pad" value={form.values.cpf} onChangeText={(v) => form.set('cpf', maskCpf(v))} error={form.errors.cpf} />
      <Field label="Data de nascimento" placeholder="DD/MM/AAAA" keyboardType="number-pad" value={form.values.birthDate} onChangeText={(v) => form.set('birthDate', maskDate(v))} error={form.errors.birthDate} />
      <Field label="Número da CNH" keyboardType="number-pad" maxLength={11} {...form.field('cnhNumber')} />
      <Choice label="Categoria da CNH" options={CATEGORIES.map((c) => ({ value: c, label: c }))} value={form.values.cnhCategory as (typeof CATEGORIES)[number]} onChange={(v) => form.set('cnhCategory', v)} />
      <Field label="Validade da CNH" placeholder="DD/MM/AAAA" keyboardType="number-pad" value={form.values.cnhExpiresAt} onChangeText={(v) => form.set('cnhExpiresAt', maskDate(v))} error={form.errors.cnhExpiresAt} />
    </Screen>
  );
}
