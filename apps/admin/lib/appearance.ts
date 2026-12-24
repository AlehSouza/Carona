import { type Appearance, themeColors } from '@carona/shared';
import type { CSSProperties } from 'react';

export const APPEARANCE_COOKIE = 'carona_appearance';
const VARIABLE: Record<string, string> = { onPrimary: 'on-primary', primarySoft: 'primary-soft', successSoft: 'success-soft', dangerSoft: 'danger-soft', warningSoft: 'warning-soft' };

/** As cores saem dos mesmos temas dos aplicativos; a fonte cresce pela raiz, porque tudo é medido em rem. */
export const appearanceStyle = (a: Appearance): CSSProperties => ({
  ...Object.fromEntries(Object.entries(themeColors(a)).map(([k, v]) => [`--color-${VARIABLE[k] ?? k}`, v])), colorScheme: a.mode, fontSize: `${a.fontScale * 100}%`,
});
