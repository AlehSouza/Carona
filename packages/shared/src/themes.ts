/** Temas dos três produtos. A versão para daltonismo troca laranja, verde e vermelho pelo par azul/laranja, que continua distinto em protanopia, deuteranopia e tritanopia. */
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
  info: string;
  infoSoft: string;
  /** Fundo cheio e texto dos botões de cada tipo de ação. */
  dangerFill: string;
  onDanger: string;
  successFill: string;
  onSuccess: string;
  warningFill: string;
  onWarning: string;
  infoFill: string;
  onInfo: string;
  /** Fundo do mapa enquanto as ruas carregam. */
  map: string;
}

const fills = {
  dangerFill: '#DC2626', onDanger: '#FFFFFF', successFill: '#15803D', onSuccess: '#FFFFFF', warningFill: '#FACC15', onWarning: '#1A1400', infoFill: '#2563EB', onInfo: '#FFFFFF',
};
const colorBlindFills = { ...fills, dangerFill: '#A83A00', successFill: '#00569E', infoFill: '#5C5C5C' };

/** Preto absoluto com laranja e branco; vermelho, verde, amarelo e azul só com significado. */
const dark: ThemeColors = {
  background: '#000000', surface: '#121212', sunken: '#1E1E1E', line: '#303030', ink: '#F5F5F5', muted: '#A8A8A8', primary: '#FF7A1A', onPrimary: '#1A0A00', primarySoft: '#331A08', route: '#FFFFFF',
  success: '#4ADE80', successSoft: '#0F2A18', danger: '#F87171', dangerSoft: '#361313', warning: '#FACC15', warningSoft: '#2E2607', info: '#60A5FA', infoSoft: '#10233F', ...fills, map: '#0A0A0A',
};
const light: ThemeColors = {
  background: '#F4F4F4', surface: '#FFFFFF', sunken: '#F3F3F3', line: '#DEDEDE', ink: '#141414', muted: '#5E5E5E', primary: '#B84300', onPrimary: '#FFFFFF', primarySoft: '#FDEADC', route: '#141414',
  success: '#166534', successSoft: '#DCFCE7', danger: '#B91C1C', dangerSoft: '#FEE2E2', warning: '#854D0E', warningSoft: '#FEF9C3', info: '#1D4ED8', infoSoft: '#DBEAFE', ...fills, map: '#E9E9E9',
};
const THEMES: Record<ThemeMode, { standard: ThemeColors; colorBlind: ThemeColors }> = {
  dark: {
    standard: dark,
    colorBlind: {
      ...dark, ...colorBlindFills, primary: '#6CB6FF', onPrimary: '#04182B', primarySoft: '#10283F', route: '#FFA01F',
      success: '#7CC7FF', successSoft: '#10283F', danger: '#FF8A3D', dangerSoft: '#3A1D0A', warning: '#F5E663', warningSoft: '#2E2A0C', info: '#D0D0D0', infoSoft: '#2B2B2B',
    },
  },
  light: {
    standard: light,
    colorBlind: {
      ...light, ...colorBlindFills, primary: '#00569E', primarySoft: '#DCEAF7', route: '#D95F02',
      success: '#00569E', successSoft: '#DCEAF7', danger: '#A83A00', dangerSoft: '#FCE7DA', warning: '#6B5A00', warningSoft: '#FAF2C8', info: '#4A4A4A', infoSoft: '#E8E8E8',
    },
  },
};
export type ThemeChoice = Pick<Appearance, 'mode' | 'colorBlind'>;
export const themeColors = ({ mode, colorBlind }: ThemeChoice): ThemeColors => THEMES[mode][colorBlind ? 'colorBlind' : 'standard'];
