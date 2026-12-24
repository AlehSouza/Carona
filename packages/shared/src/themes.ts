/** Temas dos três produtos. A versão para daltonismo ignora a cor de destaque e usa o par azul/laranja, que continua distinto em protanopia, deuteranopia e tritanopia. */
export const THEME_MODES = ['dark', 'light'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const ACCENTS = ['coral', 'blue', 'violet', 'white'] as const;
export type Accent = (typeof ACCENTS)[number];
export const ACCENT_LABEL: Record<Accent, string> = { coral: 'Coral', blue: 'Azul', violet: 'Violeta', white: 'Preto e branco' };
export const FONT_SCALES = [0.9, 1, 1.15, 1.3] as const;
export const FONT_SCALE_LABEL: Record<(typeof FONT_SCALES)[number], string> = { 0.9: 'Pequena', 1: 'Padrão', 1.15: 'Grande', 1.3: 'Muito grande' };

export interface Appearance { mode: ThemeMode; accent: Accent; colorBlind: boolean; fontScale: (typeof FONT_SCALES)[number] }
export const DEFAULT_APPEARANCE: Appearance = { mode: 'dark', accent: 'coral', colorBlind: false, fontScale: 1 };
/** Lê uma preferência salva; o que não for reconhecido volta ao padrão. */
export function parseAppearance(raw: string | null | undefined): Appearance {
  try {
    const v = JSON.parse(raw ?? '{}') as Partial<Record<keyof Appearance, unknown>> | null;
    return {
      mode: THEME_MODES.find((m) => m === v?.mode) ?? DEFAULT_APPEARANCE.mode, accent: ACCENTS.find((x) => x === v?.accent) ?? DEFAULT_APPEARANCE.accent, colorBlind: v?.colorBlind === true, fontScale: FONT_SCALES.find((s) => s === v?.fontScale) ?? DEFAULT_APPEARANCE.fontScale,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export interface ThemeColors {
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
  /** Reservado ao destino e à rota. */
  route: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  /** Fundo do mapa enquanto as ruas carregam. */
  map: string;
}

type AccentColors = Pick<ThemeColors, 'primary' | 'onPrimary' | 'primarySoft' | 'route'>;
type BaseColors = Omit<ThemeColors, keyof AccentColors>;

/** Preto absoluto e variantes neutras: a cor aparece só em ações, rota e avisos. */
const dark: BaseColors = {
  background: '#000000', surface: '#121212', sunken: '#1E1E1E', line: '#303030', ink: '#F5F5F5', muted: '#A8A8A8',
  success: '#6CCB8B', successSoft: '#14281B', danger: '#FF7D93', dangerSoft: '#3A151D', warning: '#F3B95F', warningSoft: '#30240E', map: '#0A0A0A',
};
const light: BaseColors = {
  background: '#F4F4F4', surface: '#FFFFFF', sunken: '#F3F3F3', line: '#DEDEDE', ink: '#141414', muted: '#5E5E5E',
  success: '#23733F', successSoft: '#E0F1E5', danger: '#B3203C', dangerSoft: '#FBE5E9', warning: '#875300', warningSoft: '#FCEFD8', map: '#E9E9E9',
};
const ACCENT_COLORS: Record<ThemeMode, Record<Accent, AccentColors>> = {
  dark: {
    coral: { primary: '#FF6A4D', onPrimary: '#1F0600', primarySoft: '#33160F', route: '#F5F5F5' },
    blue: { primary: '#6394FF', onPrimary: '#020B1F', primarySoft: '#121E3A', route: '#FF8A3D' },
    violet: { primary: '#A98FFF', onPrimary: '#12062E', primarySoft: '#231A3D', route: '#FFB547' },
    white: { primary: '#FFFFFF', onPrimary: '#000000', primarySoft: '#2B2B2B', route: '#FF6A4D' },
  },
  light: {
    coral: { primary: '#BC3517', onPrimary: '#FFFFFF', primarySoft: '#FCE8E2', route: '#141414' },
    blue: { primary: '#1F54D6', onPrimary: '#FFFFFF', primarySoft: '#E3EAFC', route: '#D95F02' },
    violet: { primary: '#5E3BD1', onPrimary: '#FFFFFF', primarySoft: '#ECE7FB', route: '#C25E00' },
    white: { primary: '#141414', onPrimary: '#FFFFFF', primarySoft: '#E8E8E8', route: '#E2492A' },
  },
};
const COLOR_BLIND: Record<ThemeMode, ThemeColors> = {
  dark: { ...dark, primary: '#6CB6FF', onPrimary: '#04182B', primarySoft: '#10283F', route: '#FFA01F', success: '#7CC7FF', successSoft: '#10283F', danger: '#FF8A3D', dangerSoft: '#3A1D0A', warning: '#F5E663', warningSoft: '#2E2A0C' },
  light: { ...light, primary: '#00569E', onPrimary: '#FFFFFF', primarySoft: '#DCEAF7', route: '#D95F02', success: '#00569E', successSoft: '#DCEAF7', danger: '#A83A00', dangerSoft: '#FCE7DA', warning: '#6B5A00', warningSoft: '#FAF2C8' },
};
export type ThemeChoice = Pick<Appearance, 'mode' | 'accent' | 'colorBlind'>;
export const themeColors = ({ mode, accent, colorBlind }: ThemeChoice): ThemeColors => (colorBlind ? COLOR_BLIND[mode] : { ...(mode === 'dark' ? dark : light), ...ACCENT_COLORS[mode][accent] });
