'use client';
import { useRouter } from 'next/navigation';
import { type SubmitEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/form';
import { request } from '@/lib/api';

export function LoginForm({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const login = async (body: { email: string; password: string }) => {
    setBusy(true); setError('');
    try {
      await request('/api/session', { method: 'POST', body });
      router.replace('/');
    } catch (e) {
      setError((e as Error).message); setBusy(false);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={(e: SubmitEvent) => { e.preventDefault(); void login({ email, password }); }}>
      <Field label="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      <Button type="submit" size="lg" loading={busy}>Entrar</Button>
      {demo && <Button variant="ghost" disabled={busy} onClick={() => void login({ email: 'admin@demo.carona', password: 'carona123' })}>Entrar com a conta fictícia</Button>}
    </form>
  );
}
