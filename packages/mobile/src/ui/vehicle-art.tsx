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
      <Ellipse cx={60} cy={46} rx={54} ry={3} fill="#000000" opacity={0.22} />
      <Path d="M5 33c0-6 3-9 10-10l15-3C38 11 45 7 58 7h12c10 0 17 5 25 13 11 1 19 4 20 11v6c0 2-1 3-3 3H9c-3 0-4-2-4-4z" fill={body} />
      <Path d="M35 20c6-6 12-9 20-9h3v10H34zM62 11h8c7 0 12 3 18 9l1 1H62z" fill="#26282C" />
      <Path d="M5 32h110" stroke="#000000" strokeWidth={1.2} opacity={0.16} />
      <Path d="M107 25c4 1 7 3 8 6l-7-1z" fill="#FFE2A8" /><Path d="M6 27l6-2v4l-7 2z" fill="#E0493F" />
      {wheel(30, 38, 8.5)}{wheel(91, 38, 8.5)}
    </Svg>
  );
}
