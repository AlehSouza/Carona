import { changePasswordSchema, type CodeSentView, formatPhone, formatRating, phoneStartSchema, updateProfileSchema, type UserView } from '@carona/shared';
import { useRouter } from 'expo-router';
import { Headset, KeyRound, LogOut, Pencil, Smartphone, Trash2 } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { api } from '../api/client';
import { useSession } from '../auth/session';
import { errorMessage, useForm } from '../lib/form';
import { Button } from '../ui/button';
import { ConfirmDialog } from '../ui/dialog';
import { Avatar, Badge, RatingText } from '../ui/feedback';
import { Field } from '../ui/field';
import { Row, RowGroup, Screen, useGoBack } from '../ui/layout';
import { Text } from '../ui/text';
import { toast } from '../ui/toast';
import { CodeStep } from './auth';

/** Conta: o que muda entre os apps entra em `children`. */
export function ProfileScreen({ children, photoUrl }: { children?: ReactNode; photoUrl?: string | null }) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Avatar name={user.name} size={68} photoUrl={photoUrl} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="title" accessibilityRole="header">{user.name}</Text>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><RatingText value={formatRating(user.ratingAvg)} />{user.isDemo && <Badge label="Conta fictícia" tone="warning" />}</View>
        </View>
      </View>
      {children}
      <RowGroup>
        <Row first icon={Pencil} title="Dados pessoais" detail={user.email ?? 'Adicione um e-mail'} onPress={() => router.push('/profile/edit')} />
        <Row icon={Smartphone} title="Celular" detail={user.phone ? formatPhone(user.phone) : 'Adicione para facilitar o contato na corrida'} onPress={() => router.push('/profile/phone')} />
        <Row icon={KeyRound} title={user.hasPassword ? 'Alterar senha' : 'Criar senha'} onPress={() => router.push('/profile/password')} />
        <Row icon={Headset} title="Ajuda e segurança" detail="Fale com o suporte ou faça uma denúncia" onPress={() => router.push('/support')} />
      </RowGroup>
      <RowGroup>
        <Row first icon={LogOut} title="Sair" onPress={() => void signOut()} right={null} />
        <Row icon={Trash2} title="Excluir conta" danger onPress={() => setRemoving(true)} />
      </RowGroup>
      <ConfirmDialog
        visible={removing} onClose={() => setRemoving(false)} title="Excluir sua conta?" confirm="Excluir para sempre" danger loading={busy}
        detail="Apagamos seu nome, e-mail, celular, documentos e formas de pagamento. O histórico financeiro das corridas fica guardado sem identificar você. Não dá para desfazer."
        onConfirm={() => {
          setBusy(true);
          api('DELETE', '/me').then(signOut).then(() => toast.success('Conta excluída.'), (e) => { setRemoving(false); toast.error(errorMessage(e)); }).finally(() => setBusy(false));
        }}
      />
    </Screen>
  );
}

export function EditProfileScreen() {
  const { user, setUser } = useSession();
  const goBack = useGoBack();
  const form = useForm(updateProfileSchema, { name: user?.name ?? '', email: user?.email ?? undefined } as { name: string; email: string | undefined }, async (body) => {
    setUser(await api<UserView>('PATCH', '/me', { body }));
    toast.success('Dados atualizados.');
    goBack();
  });
  return (
    <Screen title="Dados pessoais" footer={<Button label="Salvar" onPress={form.submit} loading={form.submitting} />}>
      <Field label="Nome completo" autoComplete="name" {...form.field('name')} />
      <Field label="E-mail" autoCapitalize="none" autoComplete="email" keyboardType="email-address" {...form.field('email')} />
    </Screen>
  );
}

export function PasswordScreen() {
  const { user, setUser } = useSession();
  const goBack = useGoBack();
  const form = useForm(changePasswordSchema, { currentPassword: '', newPassword: '' }, async (body) => {
    await api('POST', '/me/password', { body });
    if (user) setUser({ ...user, hasPassword: true });
    toast.success('Senha salva. Os outros aparelhos foram desconectados.');
    goBack();
  });
  return (
    <Screen title={user?.hasPassword ? 'Alterar senha' : 'Criar senha'} footer={<Button label="Salvar senha" onPress={form.submit} loading={form.submitting} />}>
      {user?.hasPassword && <Field label="Senha atual" secureTextEntry autoComplete="current-password" {...form.field('currentPassword')} />}
      <Field label="Nova senha" secureTextEntry autoComplete="new-password" hint="Pelo menos 8 caracteres, com letras e números." {...form.field('newPassword')} />
    </Screen>
  );
}

export function PhoneScreen() {
  const setUser = useSession((s) => s.setUser);
  const goBack = useGoBack();
  const [sent, setSent] = useState<(CodeSentView & { phone: string }) | null>(null);
  const form = useForm(phoneStartSchema, { phone: '' }, async ({ phone }) => setSent({ ...(await api<CodeSentView>('POST', '/me/phone/start', { body: { phone } })), phone }));
  if (sent) {
    return (
      <CodeStep
        title="Confirme o celular" subtitle={`Código enviado para ${formatPhone(sent.phone)}`} devCode={sent.devCode} onResend={form.submit}
        onSubmit={async (code) => { setUser(await api<UserView>('POST', '/me/phone/verify', { body: { phone: sent.phone, code } })); toast.success('Celular confirmado.'); goBack(); }}
      />
    );
  }
  return (
    <Screen title="Celular" subtitle="A outra pessoa da corrida só vê seu número enquanto a corrida está ativa." footer={<Button label="Enviar código" onPress={form.submit} loading={form.submitting} />}>
      <Field label="Celular com DDD" placeholder="(11) 91234-5678" keyboardType="phone-pad" autoComplete="tel" autoFocus onSubmitEditing={form.submit} {...form.field('phone')} />
    </Screen>
  );
}
