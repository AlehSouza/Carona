import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

/** `crypto.randomUUID` não existe no navegador fora de HTTPS, como em um endereço da rede local. */
export function uuid(): string {
  if (Platform.OS !== 'web') return Crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
