import type { LatLng } from '@carona/shared';
import { Linking, Platform } from 'react-native';
import { toast } from '../ui/toast';

const open = (url: string, failure: string) => Linking.openURL(url).catch(() => toast.error(failure));

export const callPhone = (phone: string) => open(`tel:${phone}`, 'Não foi possível abrir o telefone.');

/** Abre a navegação curva a curva no app de mapas do aparelho. */
export function navigateTo(p: LatLng) {
  const web = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${p.lat},${p.lng}`;
  if (Platform.OS === 'web') return open(web, 'Não foi possível abrir o mapa.');
  const native = Platform.OS === 'ios' ? `maps://?daddr=${p.lat},${p.lng}&dirflg=d` : `google.navigation:q=${p.lat},${p.lng}`;
  return Linking.openURL(native).catch(() => open(web, 'Não foi possível abrir o mapa.'));
}
