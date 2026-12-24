import { Avatar, Badge, Button, Logo, Notice, Row, RowGroup, Screen, Text, useSession, useTheme } from '@carona/mobile';
import { type DriverMeView, firstName, formatPlate } from '@carona/shared';
import { useRouter } from 'expo-router';
import { Car, CircleCheck, FileText, IdCard } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

export function OnboardingHome({ driver, onRefresh }: { driver: DriverMeView | null; onRefresh: () => Promise<unknown> }) {
  const t = useTheme();
  const router = useRouter();
  const user = useSession((s) => s.user);
  const [refreshing, setRefreshing] = useState(false);
  const status = driver?.status ?? 'PENDING_DOCUMENTS';
  const reviewing = status === 'IN_REVIEW';
  const locked = reviewing || status === 'SUSPENDED';
  const sent = driver ? 4 - driver.missingDocuments.length : 0;
  const vehicleOk = !!driver?.vehicle && driver.vehicle.status !== 'REJECTED';
  const copy = {
    PENDING_DOCUMENTS: ['Falta pouco para dirigir', `${firstName(user?.name ?? '')}, complete as três etapas para enviar seu cadastro.`], IN_REVIEW: ['Cadastro em análise', 'Conferimos seus documentos e avisamos aqui assim que terminar.'],
    REJECTED: ['Cadastro não aprovado', 'Corrija o que foi apontado e envie de novo.'], SUSPENDED: ['Conta suspensa', 'Você não pode receber corridas agora. Fale com o suporte.'], APPROVED: ['', ''],
  }[status] as [string, string];
  const done = <CircleCheck size={22} color={t.success} />;
  return (
    <Screen back={false} footer={reviewing ? <Button label="Atualizar" kind="secondary" loading={refreshing} onPress={() => { setRefreshing(true); void onRefresh().finally(() => setRefreshing(false)); }} /> : status === 'SUSPENDED' ? <Button label="Falar com o suporte" onPress={() => router.push('/support/new')} /> : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12 }}>
        <Logo size={24} suffix="motorista" />
        <Pressable accessibilityRole="button" accessibilityLabel="Sua conta" onPress={() => router.push('/profile')}><Avatar name={user?.name ?? ''} size={44} /></Pressable>
      </View>
      <View style={{ gap: 6 }}><Text variant="display" accessibilityRole="header">{copy[0]}</Text><Text color="muted">{copy[1]}</Text></View>
      {driver?.statusReason && <Notice tone="danger">{driver.statusReason}</Notice>}
      <RowGroup>
        <Row first icon={IdCard} title="Dados pessoais e CNH" detail={driver ? `CPF ${driver.cpfMasked}` : 'CPF, nascimento e habilitação'} right={driver ? done : undefined} onPress={locked ? undefined : () => router.push('/onboarding/personal')} />
        <Row icon={Car} title="Veículo" detail={driver?.vehicle ? `${driver.vehicle.make} ${driver.vehicle.model}, ${formatPlate(driver.vehicle.plate)}${driver.vehicle.rejectionReason ? `. ${driver.vehicle.rejectionReason}` : ''}` : 'Modelo, cor e placa'} right={vehicleOk ? done : driver?.vehicle ? <Badge label="Corrigir" tone="danger" /> : undefined} onPress={locked || !driver ? undefined : () => router.push('/onboarding/vehicle')} />
        <Row icon={FileText} title="Documentos" detail={`${sent} de 4 enviados`} right={sent === 4 ? done : undefined} onPress={locked || !driver?.vehicle ? undefined : () => router.push('/onboarding/documents')} />
      </RowGroup>
    </Screen>
  );
}
