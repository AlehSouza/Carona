import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { PublicConfigView } from '@carona/shared';
import { Logo } from '@/components/logo';
import { ACCESS, API_URL } from '@/lib/session';
import { LoginForm } from './form';

export const metadata: Metadata = { title: 'Entrar' };

export default async function Login() {
  const access = (await cookies()).get(ACCESS)?.value;
  const [signedIn, config] = await Promise.all([
    access ? fetch(`${API_URL}/me`, { headers: { Authorization: `Bearer ${access}` }, cache: 'no-store' }).then((r) => r.ok, () => false) : false,
    fetch(`${API_URL}/config`, { cache: 'no-store' }).then((r) => r.json() as Promise<PublicConfigView>, () => null),
  ]);
  if (signedIn) redirect('/');
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="grid w-full max-w-sm gap-8 rounded-card bg-surface p-8">
        <Logo />
        <div className="grid gap-1"><h1 className="text-2xl font-bold tracking-tight">Administração</h1><p className="text-muted">Entre com sua conta da equipe.</p></div>
        <LoginForm demo={config?.demoMode === true} />
      </div>
    </main>
  );
}
