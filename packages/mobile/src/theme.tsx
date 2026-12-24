import { type Appearance, DEFAULT_APPEARANCE, parseAppearance, type ThemeChoice, type ThemeColors, themeColors } from '@carona/shared';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { create } from 'zustand';
import { storage } from './lib/storage';

export interface Palette extends ThemeColors {
  /** Muda a cada combinação de tema; serve de chave para o que precisa ser redesenhado do zero. */
  id: string;
  dark: boolean;
  shadow: string;
}
export const paletteFor = (choice: ThemeChoice): Palette => ({
  ...themeColors(choice), id: `${choice.mode}-${choice.accent}-${choice.colorBlind}`, dark: choice.mode === 'dark',
  shadow: choice.mode === 'dark' ? '0px 0px 0px 1px rgba(255, 255, 255, 0.09), 0px 12px 32px rgba(0, 0, 0, 0.7)' : '0px 10px 30px rgba(0, 0, 0, 0.14)',
});

/** Preferência deste aparelho, válida antes e depois do login. */
export const useAppearance = create<Appearance & { ready: boolean; restore: () => Promise<void>; update: (v: Partial<Appearance>) => void }>((set, get) => ({
  ...DEFAULT_APPEARANCE,
  ready: false,
  restore: async () => set({ ...parseAppearance(await storage.get(APPEARANCE_KEY)), ready: true }),
  update: (v) => {
    set(v);
    const { mode, accent, colorBlind, fontScale } = get();
    void storage.set(APPEARANCE_KEY, JSON.stringify({ mode, accent, colorBlind, fontScale })).catch(() => undefined);
  },
}));
const APPEARANCE_KEY = 'carona.appearance';

export const radius = { small: 10, medium: 14, large: 22, pill: 999 } as const;
export const fonts = {
  regular: 'SchibstedGrotesk_400Regular', medium: 'SchibstedGrotesk_500Medium', semibold: 'SchibstedGrotesk_600SemiBold', bold: 'SchibstedGrotesk_700Bold',
} as const;

const ThemeContext = createContext<Palette>(paletteFor(DEFAULT_APPEARANCE));
export const useTheme = () => useContext(ThemeContext);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const mode = useAppearance((s) => s.mode);
  const accent = useAppearance((s) => s.accent);
  const colorBlind = useAppearance((s) => s.colorBlind);
  const palette = useMemo(() => paletteFor({ mode, accent, colorBlind }), [mode, accent, colorBlind]);
  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>;
}
/** Tamanho de letra para campos de texto, que não passam pelo componente Text. */
export const useFontSize = (size: number) => size * useAppearance((s) => s.fontScale);
/** Em telas largas o painel fica ao lado do mapa em vez de embaixo. */
export const useIsWide = () => useWindowDimensions().width >= 860;
