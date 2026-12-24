import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../theme';
import { Text } from './text';

/** O "C" é um trajeto: sai de um ponto aberto e termina no destino coral. */
export function Mark({ size = 40, color, accent }: { size?: number; color?: string; accent?: string }) {
  const t = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Carona">
      <Path d="M35 12.5A16 16 0 1 0 35 35.5" stroke={color ?? t.primary} strokeWidth={7} strokeLinecap="round" fill="none" />
      <Circle cx={35} cy={12.5} r={1.9} fill={t.dark ? '#04211F' : '#FFFFFF'} />
      <Circle cx={38} cy={35} r={6.5} fill={accent ?? t.route} />
    </Svg>
  );
}
export function Logo({ size = 28, color, suffix }: { size?: number; color?: string; suffix?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }}>
      <Mark size={size * 1.25} {...(color && { color })} />
      <Text style={{ fontFamily: 'SchibstedGrotesk_700Bold', fontSize: size, lineHeight: size * 1.25, letterSpacing: -size * 0.035, ...(color && { color }) }}>carona</Text>
      {suffix && <Text style={{ fontSize: size * 0.62, lineHeight: size, ...(color && { color, opacity: 0.8 }) }}>{suffix}</Text>}
    </View>
  );
}
