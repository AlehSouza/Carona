import { Injectable } from '@nestjs/common';
import { CryptoService } from '../common/crypto.service.js';

const TTL_MS = 6 * 3600_000;

/** Links temporários para fotos de motoristas, que o app abre sem enviar o token de acesso. */
@Injectable()
export class MediaService {
  constructor(private readonly crypto: CryptoService) {}
  photoUrl(documentId: string): string {
    // Arredonda a validade para o link ficar estável e o app aproveitar o cache.
    const exp = Math.ceil(Date.now() / TTL_MS) * TTL_MS + TTL_MS;
    return `/media/photos/${documentId}?exp=${exp}&sig=${this.sign(documentId, exp)}`;
  }
  verify(documentId: string, exp: number, sig: string): boolean {
    return exp > Date.now() && this.crypto.equals(sig, this.sign(documentId, exp));
  }
  private sign(id: string, exp: number) {
    return this.crypto.fingerprint(`photo:${id}:${exp}`).slice(0, 32);
  }
}
