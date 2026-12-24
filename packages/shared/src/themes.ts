/** Temas dos três produtos. A versão para daltonismo troca o par verde/coral por azul/laranja, que continua distinto em protanopia, deuteranopia e tritanopia. */
export const THEME_MODES = ['dark', 'light'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const FONT_SCALES = [0.9, 1, 1.15, 1.3] as const;
export const FONT_SCALE_LABEL: Record<(typeof FONT_SCALES)[number], string> = { 0.9: 'Pequena', 1: 'Padrão', 1.15: 'Grande', 1.3: 'Muito grande' };

export interface Appearance { mode: ThemeMode; colorBlind: boolean; fontScale: (typeof FONT_SCALES)[number] }
export const DEFAULT_APPEARANCE: Appearance = { mode: 'dark', colorBlind: false, fontScale: 1 };
/** Lê uma preferência salva; o que não for reconhecido volta ao padrão. */
export function parseAppearance(raw: string | null | undefined): Appearance {
  try {
    const v = JSON.parse(raw ?? '{}') as Partial<Record<keyof Appearance, unknown>> | null;
    return {
      mode: THEME_MODES.find((m) => m === v?.mode) ?? DEFAULT_APPEARANCE.mode, colorBlind: v?.colorBlind === true, fontScale: FONT_SCALES.find((s) => s === v?.fontScale) ?? DEFAULT_APPEARANCE.fontScale,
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

/** Preto absoluto e variantes neutras: a cor aparece só em ações, rota e avisos. */
const dark: ThemeColors = {
  background: '#000000', surface: '#121212', sunken: '#1E1E1E', line: '#303030', ink: '#F5F5F5', muted: '#A8A8A8',
  primary: '#4BD6C1', onPrimary: '#04211F', primarySoft: '#0F312C', route: '#FF7A5C',
  success: '#5BD39A', successSoft: '#10291D', danger: '#FF8A80', dangerSoft: '#381815', warning: '#F3B95F', warningSoft: '#30240E', map: '#0A0A0A',
};
const light: ThemeColors = {
  background: '#EFF4F4', surface: '#FFFFFF', sunken: '#F1F5F5', line: '#D9E3E4', ink: '#0E2328', muted: '#54696E',
  primary: '#0B5560', onPrimary: '#FFFFFF', primarySoft: '#DDEDEE', route: '#F2573A',
  success: '#16794B', successSoft: '#DDF2E7', danger: '#BE2F27', dangerSoft: '#FBE6E4', warning: '#8F5600', warningSoft: '#FCEFD8', map: '#E3EBEB',
};
const THEMES: Record<ThemeMode, { standard: ThemeColors; colorBlind: ThemeColors }> = {
  dark: {
    standard: dark,
    colorBlind: { ...dark, primary: '#6CB6FF', onPrimary: '#04182B', primarySoft: '#10283F', route: '#FFA01F', success: '#7CC7FF', successSoft: '#10283F', danger: '#FF8A3D', dangerSoft: '#3A1D0A', warning: '#F5E663', warningSoft: '#2E2A0C' },
  },
  light: {
    standard: light,
    colorBlind: { ...light, background: '#F0F3F7', sunken: '#F1F4F8', line: '#D8E0E9', primary: '#00569E', primarySoft: '#DCEAF7', route: '#D95F02', success: '#00569E', successSoft: '#DCEAF7', danger: '#A83A00', dangerSoft: '#FCE7DA', warning: '#6B5A00', warningSoft: '#FAF2C8' },
  },
};
export const themeColors = (a: Pick<Appearance, 'mode' | 'colorBlind'>): ThemeColors => THEMES[a.mode][a.colorBlind ? 'colorBlind' : 'standard'];
