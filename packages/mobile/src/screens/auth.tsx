import {
  type CodeSentView, forgotPasswordSchema, formatPhone, loginSchema, phoneStartSchema, registerSchema, resetPasswordSchema, type SessionView,
} from '@carona/shared';
import * as Google from 'expo-auth-session/providers/google';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Mail, Smartphone } from 'lucide-react-native';
import { type ReactNode, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { api, ApiError } from '../api/client';
import { useConfig } from '../api/queries';
import { useSession } from '../auth/session';
import { errorMessage, useForm } from '../lib/form';
import { radius, useIsWide, useTheme } from '../theme';
import { Button } from '../ui/button';
import { Notice } from '../ui/feedback';
import { CodeField, Field } from '../ui/field';
import { Screen } from '../ui/layout';
import { Logo } from '../ui/logo';
import { Text } from '../ui/text';
import { toast } from '../ui/toast';

WebBrowser.maybeCompleteAuthSession();

/** Abertura: um trajeto desenhado leva o olhar da marca até as ações. */
export function WelcomeScreen({ headline, detail, suffix, demoEmail }: { headline: string; detail: string; suffix?: string; demoEmail: string }) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const { data: config } = useConfig();
  const bg = t.dark ? t.background : t.primary;
  const line = t.dark ? t.primary : t.route;
  const actions = (
    <View style={{ backgroundColor: t.surface, padding: 24, gap: 12, borderRadius: radius.large, ...(!wide && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: Math.max(insets.bottom, 12) + 14 }) }}>
      <Button label="Criar conta" onPress={() => router.push('/register')} />
      <Button label="Entrar com e-mail" kind="secondary" icon={Mail} onPress={() => router.push('/login')} />
      <Button label="Entrar com celular" kind="secondary" icon={Smartphone} onPress={() => router.push('/phone')} />
      {config?.googleClientIds && <GoogleButton ids={config.googleClientIds} />}
      {config?.demoMode && <DemoButton email={demoEmail} />}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <Svg style={{ position: 'absolute', inset: 0 }} width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
        <Path d="M-20 150 H190 Q230 150 230 190 V300 Q230 340 270 340 H430" stroke="rgba(255,255,255,0.09)" strokeWidth={26} fill="none" />
        <Path d="M90 -20 V230 Q90 270 130 270 H330 Q370 270 370 310 V820" stroke="rgba(255,255,255,0.06)" strokeWidth={16} fill="none" />
        <Path d="M60 150 H190 Q230 150 230 190 V300 Q230 340 270 340 H330" stroke={line} strokeWidth={7} strokeLinecap="round" fill="none" />
        <Circle cx={60} cy={150} r={9} fill="#FFFFFF" />
        <Circle cx={330} cy={340} r={13} fill={bg} stroke={line} strokeWidth={7} />
      </Svg>
      <View style={{ flex: 1, paddingTop: insets.top + 24, justifyContent: 'space-between', ...(wide && { width: 460, alignSelf: 'center', paddingBottom: 48 }) }}>
        <View style={{ paddingHorizontal: 24 }}><Logo color="#FFFFFF" {...(suffix && { suffix })} /></View>
        <View style={{ gap: 28 }}>
          <View style={{ paddingHorizontal: 24, gap: 8 }}>
            <Text variant="display" accessibilityRole="header" style={{ color: '#FFFFFF' }}>{headline}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.82)' }}>{detail}</Text>
          </View>
          {actions}
        </View>
      </View>
    </View>
  );
}

function DemoButton({ email }: { email: string }) {
  const signIn = useSession((s) => s.signIn);
  const [loading, setLoading] = useState(false);
  return (
    <Button
      label="Testar com conta fictícia" kind="ghost" size="medium" loading={loading}
      onPress={() => {
        setLoading(true);
        api<SessionView>('POST', '/auth/login', { body: { email, password: 'carona123' }, anonymous: true }).then(signIn, (e) => toast.error(errorMessage(e))).finally(() => setLoading(false));
      }}
    />
  );
}

function GoogleButton({ ids }: { ids: { ios?: string; android?: string; web?: string } }) {
  const signIn = useSession((s) => s.signIn);
  const [loading, setLoading] = useState(false);
  const [request, response, prompt] = Google.useIdTokenAuthRequest({ iosClientId: ids.ios ?? 'nao-configurado', androidClientId: ids.android ?? 'nao-configurado', webClientId: ids.web ?? 'nao-configurado', selectAccount: true });
  useEffect(() => {
    if (response?.type === 'error') toast.error('O Google não concluiu o login.');
    const idToken = response?.type === 'success' ? response.params['id_token'] : undefined;
    if (!idToken) return;
    setLoading(true);
    api<SessionView>('POST', '/auth/google', { body: { idToken }, anonymous: true }).then(signIn, (e) => toast.error(errorMessage(e))).finally(() => setLoading(false));
  }, [response, signIn]);
  return <Button label="Continuar com Google" kind="secondary" loading={loading} disabled={!request} onPress={() => void prompt()} />;
}

export function LoginScreen() {
  const router = useRouter();
  const signIn = useSession((s) => s.signIn);
  const form = useForm(loginSchema, { email: '', password: '' }, async (body) => signIn(await api<SessionView>('POST', '/auth/login', { body, anonymous: true })));
  return (
    <Screen title="Entrar" footer={<Button label="Entrar" onPress={form.submit} loading={form.submitting} />}>
      <Field label="E-mail" autoCapitalize="none" autoComplete="email" keyboardType="email-address" autoFocus {...form.field('email')} />
      <Field label="Senha" secureTextEntry autoComplete="current-password" onSubmitEditing={form.submit} {...form.field('password')} />
      <Button label="Esqueci minha senha" kind="ghost" size="medium" onPress={() => router.push('/forgot')} style={{ alignSelf: 'flex-start' }} />
    </Screen>
  );
}

export function RegisterScreen({ subtitle }: { subtitle: string }) {
  const signIn = useSession((s) => s.signIn);
  const form = useForm(registerSchema, { name: '', email: '', password: '' }, async (body) => signIn(await api<SessionView>('POST', '/auth/register', { body, anonymous: true })));
  return (
    <Screen title="Criar conta" subtitle={subtitle} footer={<Button label="Criar conta" onPress={form.submit} loading={form.submitting} />}>
      <Field label="Nome completo" autoComplete="name" autoCapitalize="words" autoFocus {...form.field('name')} />
      <Field label="E-mail" autoCapitalize="none" autoComplete="email" keyboardType="email-address" {...form.field('email')} />
      <Field label="Senha" secureTextEntry autoComplete="new-password" hint="Pelo menos 8 caracteres, com letras e números." onSubmitEditing={form.submit} {...form.field('password')} />
    </Screen>
  );
}

export const DevCode = ({ code }: { code: string | undefined }) => (code ? <Notice tone="info">{`Modo de demonstração: nenhuma mensagem foi enviada. Use o código ${code}.`}</Notice> : null);

/** Login por celular: pede o nome só quando o número ainda não tem conta. */
export function PhoneLoginScreen() {
  const signIn = useSession((s) => s.signIn);
  const [sent, setSent] = useState<(CodeSentView & { newAccount: boolean; phone: string }) | null>(null);
  const [name, setName] = useState('');
  const start = useForm(phoneStartSchema, { phone: '' }, async ({ phone }) => setSent({ ...(await api<CodeSentView & { newAccount: boolean }>('POST', '/auth/phone/start', { body: { phone }, anonymous: true })), phone }));
  if (!sent) {
    return (
      <Screen title="Entrar com celular" subtitle="Enviamos um código por SMS. Se for seu primeiro acesso, criamos a conta." footer={<Button label="Enviar código" onPress={start.submit} loading={start.submitting} />}>
        <Field label="Celular com DDD" placeholder="(11) 91234-5678" keyboardType="phone-pad" autoComplete="tel" autoFocus onSubmitEditing={start.submit} {...start.field('phone')} />
      </Screen>
    );
  }
  return (
    <CodeStep
      title="Digite o código" subtitle={`Enviado para ${formatPhone(sent.phone)}`} devCode={sent.devCode} onResend={start.submit}
      extra={sent.newAccount ? <Field label="Como quer ser chamado" autoComplete="name" value={name} onChangeText={setName} /> : null} canSubmit={!sent.newAccount || name.trim().length > 1}
      onSubmit={async (code) => signIn(await api<SessionView>('POST', '/auth/phone/verify', { body: { phone: sent.phone, code, ...(sent.newAccount && { name }) }, anonymous: true }))}
    />
  );
}

export function CodeStep({ title, subtitle, devCode, onSubmit, onResend, extra, canSubmit = true, action = 'Confirmar' }: {
  title: string; subtitle: string; devCode: string | undefined; onSubmit: (code: string) => Promise<unknown>; onResend: () => void; extra?: ReactNode; canSubmit?: boolean; action?: string;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true);
    setError(undefined);
    try {
      await onSubmit(code);
    } catch (e) {
      const fieldError = e instanceof ApiError ? e.fields?.['code'] : undefined;
      if (fieldError) { setError(fieldError); setCode(''); } else toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen title={title} subtitle={subtitle} footer={<Button label={action} onPress={submit} loading={loading} disabled={code.length !== 6 || !canSubmit} />}>
      <DevCode code={devCode} />
      <CodeField value={code} onChange={(v) => { setCode(v); setError(undefined); }} error={error} />
      {extra}
      <Button label="Enviar outro código" kind="ghost" size="medium" onPress={onResend} style={{ alignSelf: 'flex-start' }} />
    </Screen>
  );
}

export function ForgotPasswordScreen() {
  const signIn = useSession((s) => s.signIn);
  const [sent, setSent] = useState<{ email: string; devCode: string | undefined } | null>(null);
  const start = useForm(forgotPasswordSchema, { email: '' }, async ({ email }) => {
    const r = await api<CodeSentView>('POST', '/auth/password/forgot', { body: { email }, anonymous: true });
    setSent({ email, devCode: r.devCode });
  });
  const reset = useForm(resetPasswordSchema.omit({ email: true }), { code: '', password: '' }, async (body) => {
    signIn(await api<SessionView>('POST', '/auth/password/reset', { body: { ...body, email: sent!.email }, anonymous: true }));
    toast.success('Senha alterada.');
  });
  if (!sent) {
    return (
      <Screen title="Recuperar senha" subtitle="Informe o e-mail da sua conta para receber um código." footer={<Button label="Enviar código" onPress={start.submit} loading={start.submitting} />}>
        <Field label="E-mail" autoCapitalize="none" autoComplete="email" keyboardType="email-address" autoFocus onSubmitEditing={start.submit} {...start.field('email')} />
      </Screen>
    );
  }
  return (
    <Screen title="Nova senha" subtitle={`Se houver uma conta com ${sent.email}, o código chega em instantes.`} footer={<Button label="Salvar e entrar" onPress={reset.submit} loading={reset.submitting} />}>
      <DevCode code={sent.devCode} />
      <CodeField value={reset.values.code} onChange={(v) => reset.set('code', v)} error={reset.errors.code} />
      <Field label="Nova senha" secureTextEntry autoComplete="new-password" hint="Pelo menos 8 caracteres, com letras e números." {...reset.field('password')} />
      <Button label="Enviar outro código" kind="ghost" size="medium" onPress={start.submit} style={{ alignSelf: 'flex-start' }} />
    </Screen>
  );
}
