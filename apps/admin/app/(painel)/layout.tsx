import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { REFRESH } from '@/lib/session';

/** Só evita abrir o painel vazio: quem protege os dados é a API, em cada chamada. */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  if (!(await cookies()).has(REFRESH)) redirect('/login');
  return <Shell>{children}</Shell>;
}
