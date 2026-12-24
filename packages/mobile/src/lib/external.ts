import type { LatLng } from '@carona/shared';
import { Linking, Platform, Share } from 'react-native';
import { toast } from '../ui/toast';

const open = (url: string, failure: string) => Linking.openURL(url).catch(() => toast.error(failure));

/** Com o número, abre a conversa da pessoa; sem ele, o WhatsApp pergunta para quem enviar. */
export const openWhatsApp = (text: string, phone = '') => open(`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, 'Não foi possível abrir o WhatsApp.');
export const shareText = (message: string) => (Platform.OS === 'web' ? navigator.share({ text: message }) : Share.share({ message })).then(() => undefined, () => undefined);
/** Só no navegador. Fora de HTTPS a área de transferência moderna não existe, então usa o método antigo. */
export async function copyText(text: string): Promise<boolean> {
  try {
    const modern = window.isSecureContext && (await navigator.clipboard.writeText(text).then(() => true, () => false));
    if (!modern) {
      const area = Object.assign(document.createElement('textarea'), { value: text });
      area.style.position = 'fixed';
      const host = document.querySelector('[aria-modal="true"]') ?? document.body;
      host.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      if (!ok) throw new Error('copy');
    }
    return true;
  } catch {
    return false;
  }
}

export const callPhone = (phone: string) => open(`tel:${phone}`, 'Não foi possível abrir o telefone.');

/** Link oficial do Waze: abre o app instalado ou a página dele. */
export const navigateWithWaze = (p: LatLng) => open(`https://waze.com/ul?ll=${p.lat}%2C${p.lng}&navigate=yes`, 'Não foi possível abrir o Waze.');

/** Abre a navegação curva a curva no app de mapas do aparelho. */
export function navigateTo(p: LatLng) {
  const web = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${p.lat},${p.lng}`;
  if (Platform.OS === 'web') return open(web, 'Não foi possível abrir o mapa.');
  const native = Platform.OS === 'ios' ? `maps://?daddr=${p.lat},${p.lng}&dirflg=d` : `google.navigation:q=${p.lat},${p.lng}`;
  return Linking.openURL(native).catch(() => open(web, 'Não foi possível abrir o mapa.'));
}
