import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { env } from './config.js';

@Injectable()
export class CryptoService {
  private readonly key = Buffer.from(env.DATA_ENCRYPTION_KEY, 'hex');

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
  }
  decrypt(payload: string): string {
    const raw = Buffer.from(payload, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', this.key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  }
  /** HMAC determinístico: permite buscar por CPF ou código sem guardar o valor em claro. */
  fingerprint(value: string): string {
    return createHmac('sha256', this.key).update(value).digest('hex');
  }
  sha256(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
  randomToken(): string {
    return randomBytes(48).toString('base64url');
  }
  randomCode(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
  }
  equals(a: string, b: string): boolean {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
  }
}
