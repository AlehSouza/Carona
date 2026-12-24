import './globals.css';
import { parseAppearance } from '@carona/shared';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { APPEARANCE_COOKIE, appearanceStyle } from '@/lib/appearance';

export const metadata: Metadata = { title: { default: 'Carona administração', template: '%s | Carona administração' }, robots: { index: false } };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const appearance = parseAppearance((await cookies()).get(APPEARANCE_COOKIE)?.value);
  return <html lang="pt-BR" style={appearanceStyle(appearance)}><body><Providers initialAppearance={appearance}>{children}</Providers></body></html>;
}
