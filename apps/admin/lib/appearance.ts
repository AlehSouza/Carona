import { type Appearance, themeColors } from '@carona/shared';
import type { CSSProperties } from 'react';

export const APPEARANCE_COOKIE = 'carona_appearance';
const cssName = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** As cores saem dos mesmos temas dos aplicativos; a fonte cresce pela raiz, porque tudo é medido em rem. */
export const appearanceStyle = (a: Appearance): CSSProperties => ({
  ...Object.fromEntries(Object.entries(themeColors(a)).map(([k, v]) => [`--color-${cssName(k)}`, v])), colorScheme: a.mode, fontSize: `${a.fontScale * 100}%`,
});
