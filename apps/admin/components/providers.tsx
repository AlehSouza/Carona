'use client';
import type { Appearance } from '@carona/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { Toaster } from 'sonner';
import { ApiError } from '@/lib/api';
import { APPEARANCE_COOKIE, appearanceStyle } from '@/lib/appearance';

const AppearanceContext = createContext<{ appearance: Appearance; update: (v: Partial<Appearance>) => void } | null>(null);
export const useAppearance = () => useContext(AppearanceContext)!;

export function Providers({ initialAppearance, children }: { initialAppearance: Appearance; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } } }));
  const [appearance, setAppearance] = useState(initialAppearance);
  const update = (v: Partial<Appearance>) => {
    const next = { ...appearance, ...v };
    setAppearance(next);
    for (const [k, value] of Object.entries(appearanceStyle(next))) document.documentElement.style.setProperty(k.startsWith('--') ? k : k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), String(value));
    document.cookie = `${APPEARANCE_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <AppearanceContext value={{ appearance, update }}>
      <QueryClientProvider client={client}>{children}<Toaster theme={appearance.mode} position="top-center" toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 14 } }} /></QueryClientProvider>
    </AppearanceContext>
  );
}
