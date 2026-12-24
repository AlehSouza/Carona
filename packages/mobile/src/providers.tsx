import { useFonts } from 'expo-font';
import { SchibstedGrotesk_400Regular } from '@expo-google-fonts/schibsted-grotesk/400Regular';
import { SchibstedGrotesk_500Medium } from '@expo-google-fonts/schibsted-grotesk/500Medium';
import { SchibstedGrotesk_600SemiBold } from '@expo-google-fonts/schibsted-grotesk/600SemiBold';
import { SchibstedGrotesk_700Bold } from '@expo-google-fonts/schibsted-grotesk/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiError } from './api/client';
import { useRealtimeConnection } from './api/realtime';
import { useSession } from './auth/session';
import { ThemeProvider, useAppearance, useTheme } from './theme';
import { ToastHost } from './ui/toast';

void SplashScreen.preventAutoHideAsync();

export function AppProviders({ sessionKey, children }: { sessionKey: string; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } },
  }));
  const [fontsReady, fontError] = useFonts({ SchibstedGrotesk_400Regular, SchibstedGrotesk_500Medium, SchibstedGrotesk_600SemiBold, SchibstedGrotesk_700Bold });
  const { ready, restore } = useSession();
  const appearance = useAppearance((s) => s.ready);
  useEffect(() => { void useAppearance.getState().restore(); void restore(sessionKey); }, [restore, sessionKey]);
  const loaded = ready && appearance && (fontsReady || fontError !== null);
  useEffect(() => { if (loaded) void SplashScreen.hideAsync(); }, [loaded]);
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={client}>
          <Backdrop>
            {loaded && <Connected clear={() => client.clear()}>{children}</Connected>}
            <ToastHost />
          </Backdrop>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Backdrop({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ flex: 1, backgroundColor: t.background }}><StatusBar style={t.dark ? 'light' : 'dark'} />{children}</View>;
}

function Connected({ children, clear }: { children: ReactNode; clear: () => void }) {
  useRealtimeConnection();
  const userId = useSession((s) => s.user?.id ?? null);
  // Dados de uma conta nunca aparecem para a próxima que entrar no aparelho.
  useEffect(() => () => { if (userId) clear(); }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  return children;
}
