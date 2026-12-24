import { createContext, type ReactNode, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

export interface Palette {
  dark: boolean;
  /** Fundo atrás dos cartões. */
  background: string;
  surface: string;
  sunken: string;
  line: string;
  ink: string;
  muted: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  /** Coral: reservado ao destino e à rota. */
  route: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  shadow: string;
}

/** Passageiro: claro, petróleo como cor de ação. */
export const lightPalette: Palette = {
  dark: false, background: '#EFF4F4', surface: '#FFFFFF', sunken: '#F1F5F5', line: '#D9E3E4', ink: '#0E2328', muted: '#54696E',
  primary: '#0B5560', onPrimary: '#FFFFFF', primarySoft: '#DDEDEE', route: '#F2573A',
  success: '#16794B', successSoft: '#DDF2E7', danger: '#BE2F27', dangerSoft: '#FBE6E4', warning: '#8F5600', warningSoft: '#FCEFD8',
  shadow: '0px 10px 30px rgba(14, 35, 40, 0.16)',
};
/** Motorista: escuro para não ofuscar à noite, com ação em água-marinha. */
export const darkPalette: Palette = {
  dark: true, background: '#0A191D', surface: '#11262B', sunken: '#1A343A', line: '#28474E', ink: '#EDF5F5', muted: '#A2B8BC',
  primary: '#4BD6C1', onPrimary: '#04211F', primarySoft: '#17413F', route: '#FF7A5C',
  success: '#5BD39A', successSoft: '#143B2B', danger: '#FF8A80', dangerSoft: '#48211F', warning: '#F3B95F', warningSoft: '#40300F',
  shadow: '0px 10px 30px rgba(0, 0, 0, 0.45)',
};
export const radius = { small: 10, medium: 14, large: 22, pill: 999 } as const;
export const fonts = {
  regular: 'SchibstedGrotesk_400Regular', medium: 'SchibstedGrotesk_500Medium', semibold: 'SchibstedGrotesk_600SemiBold', bold: 'SchibstedGrotesk_700Bold',
} as const;

const ThemeContext = createContext<Palette>(lightPalette);
export const useTheme = () => useContext(ThemeContext);
export function ThemeProvider({ palette, children }: { palette: Palette; children: ReactNode }) {
  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>;
}
/** Em telas largas o painel fica ao lado do mapa em vez de embaixo. */
export const useIsWide = () => useWindowDimensions().width >= 860;
