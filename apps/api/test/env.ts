import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.env['TEST_DATABASE_URL'] ?? 'postgresql://carona:carona@localhost:5432/carona_test';
// O preparo dos testes apaga tudo: nunca aceita um banco que não seja de teste.
if (!new URL(url).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL precisa apontar para um banco com nome terminado em _test.');

export const testEnv = {
  NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: url, REDIS_URL: process.env['REDIS_URL'] ?? 'redis://localhost:6379', REDIS_PREFIX: 'carona-test', DEMO_MODE: 'true',
  JWT_SECRET: 'segredo-usado-somente-nos-testes-automaticos', DATA_ENCRYPTION_KEY: 'a'.repeat(64), STORAGE_DIR: join(tmpdir(), 'carona-test-storage'),
  // Sem rede: as rotas caem na estimativa em linha reta.
  OSRM_URL: 'http://127.0.0.1:9', PHOTON_URL: 'http://127.0.0.1:9', MAPBOX_TOKEN: '', RATE_LIMIT_PER_MINUTE: '100000', AUTH_RATE_LIMIT_PER_MINUTE: '100000', ROAD_ALERT_MIN_REPORTS: '3', OFFER_TIMEOUT_S: '3', SEARCH_TIMEOUT_S: '30', DISPATCH_RETRY_MS: '300',
};
