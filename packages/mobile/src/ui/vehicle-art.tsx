import type { VehicleType } from '@carona/shared';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { useTheme } from '../theme';

/** Cores de cadastro mais comuns. O que não estiver aqui sai em prata. */
const PAINT: Record<string, string> = {
  preto: '#3A3A3D', preta: '#3A3A3D', branco: '#F1F1F1', branca: '#F1F1F1', prata: '#C4C7CB', cinza: '#8C9096', vermelho: '#C73A34', vermelha: '#C73A34', azul: '#3D66B8', verde: '#4B7D5A', amarelo: '#E3B23C', amarela: '#E3B23C', bege: '#CDBD9C', marrom: '#7A5A44', laranja: '#E4762B',
};
const paint = (color?: string) => PAINT[color?.trim().toLowerCase() ?? ''] ?? '#C4C7CB';

/** Desenho do veículo de perfil, na cor cadastrada. */
export function VehicleArt({ type, color, width = 72 }: { type: VehicleType; color?: string; width?: number }) {
  const t = useTheme();
  const body = paint(color);
  const wheel = (cx: number, cy: number, r: number) => [<Circle key={`${cx}a`} cx={cx} cy={cy} r={r} fill="#1B1B1D" stroke={t.dark ? '#55555A' : '#1B1B1D'} strokeWidth={1} />, <Circle key={`${cx}b`} cx={cx} cy={cy} r={r * 0.48} fill="#B9BCC1" />];
  if (type === 'MOTO') {
    return (
      <Svg width={width} height={width * 0.5} viewBox="0 0 120 60" accessibilityElementsHidden>
        <Ellipse cx={60} cy={55} rx={46} ry={3} fill="#000000" opacity={0.22} />
        {wheel(27, 41, 13)}{wheel(93, 41, 13)}
        <Path d="M27 41 46 28h22l-8 14H44z" fill="#6E7278" />
        <Path d="M93 41 81 14" stroke="#9A9EA4" strokeWidth={4} strokeLinecap="round" />
        <Path d="M50 22c6-7 20-8 28-2l3 7-15 5-17-3z" fill={body} />
        <Path d="M22 22c8-2 18-2 29 0l-2 7-23-2z" fill="#1F1F22" stroke={t.dark ? '#55555A' : '#1F1F22'} strokeWidth={1} />
        <Path d="M72 12h10" stroke="#9A9EA4" strokeWidth={3.5} strokeLinecap="round" /><Circle cx={86} cy={20} r={4} fill="#FFE2A8" />
      </Svg>
    );
  }
  return (
    <Svg width={width} height={width * 0.42} viewBox="0 0 120 50" accessibilityElementsHidden>
      <Ellipse cx={60} cy={46} rx={55} ry={2.6} fill="#000000" opacity={0.25} />
      <Path d="M4 36c-1-8 1-13 6-15l11-3C29 9 38 5 53 5h9c13 0 22 5 32 13 11 1 19 4 21 10 1 3 1 6 0 9-1 2-2 3-4 3H9c-3 0-4-1-5-4z" fill={body} />
      <Path d="M4 33c36 3 76 3 112 0-0 5-1 7-5 7H9c-3 0-4-2-5-7z" fill="#000000" opacity={0.18} />
      <Path d="M27 19c7-7 14-10 25-10h1v11H28c-2 0-2 0-1-1zM57 9h5c10 0 18 4 26 10 1 1 0 1-1 1H57z" fill="#1E2024" />
      <Path d="M33 19c5-5 10-7 16-8l-7 9h-8zM62 11c5 0 10 1 14 4l-5 5h-9z" fill="#FFFFFF" opacity={0.14} />
      <Path d="M55 22v15M44 25h6M66 25h6" stroke="#000000" strokeWidth={1.2} strokeLinecap="round" opacity={0.28} />
      <Path d="M103 24c5 1 9 2 11 5l-8 0c-2-1-3-3-3-5z" fill="#FFF0C9" /><Path d="M5 25c1-2 3-3 6-3v4l-7 2z" fill="#E0493F" />
      {wheel(28, 37, 9.5)}{wheel(91, 37, 9.5)}
    </Svg>
  );
}
