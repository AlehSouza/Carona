import { Text as RNText, type TextProps } from 'react-native';
import { fonts, type Palette, useTheme } from '../theme';

const VARIANTS = {
  display: { fontSize: 32, lineHeight: 37, letterSpacing: -0.8, fontFamily: fonts.bold },
  title: { fontSize: 22, lineHeight: 27, letterSpacing: -0.4, fontFamily: fonts.bold },
  heading: { fontSize: 17, lineHeight: 22, letterSpacing: -0.1, fontFamily: fonts.semibold },
  body: { fontSize: 16, lineHeight: 23, fontFamily: fonts.regular },
  strong: { fontSize: 16, lineHeight: 23, fontFamily: fonts.semibold },
  small: { fontSize: 14, lineHeight: 19, fontFamily: fonts.regular },
  smallStrong: { fontSize: 14, lineHeight: 19, fontFamily: fonts.semibold },
} as const;

export interface Props extends TextProps {
  variant?: keyof typeof VARIANTS;
  color?: { [K in keyof Palette]: Palette[K] extends string ? K : never }[keyof Palette];
}
export function Text({ variant = 'body', color = 'ink', style, ...props }: Props) {
  const theme = useTheme();
  return <RNText maxFontSizeMultiplier={1.4} {...props} style={[VARIANTS[variant], { color: theme[color] }, style]} />;
}
