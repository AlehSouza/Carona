import { env, isProduction } from './config.js';

const allowed = new Set(env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean));
const LAN = /^http:\/\/(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)(:\d+)?$/;

/** Apps nativos não enviam Origin. No desenvolvimento, aceita também endereços da rede local. */
export function corsOrigin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
  callback(null, !origin || allowed.has(origin) || (!isProduction && LAN.test(origin)));
}
