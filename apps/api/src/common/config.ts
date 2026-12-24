import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv({ quiet: true });

const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
const optional = z.string().trim().optional().transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3333),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  /** Prefixo das chaves e filas: permite isolar ambientes no mesmo Redis. */
  REDIS_PREFIX: z.string().default('carona'),
  JWT_SECRET: z.string().min(32, 'use pelo menos 32 caracteres'),
  DATA_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, 'use 32 bytes em hexadecimal'),
  /** Mostra códigos de verificação na resposta e libera a simulação de GPS. Nunca em produção. */
  DEMO_MODE: flag,
  CORS_ORIGINS: z.string().default('http://localhost:3001,http://localhost:8081,http://localhost:8082'),
  TRUST_PROXY: z.coerce.number().default(0),
  METRICS_TOKEN: optional,

  /** Endereço público do app do passageiro, usado no link de acompanhar a corrida. */
  PUBLIC_WEB_URL: optional.transform((v) => v?.replace(/\/$/, '')),

  MAPBOX_TOKEN: optional,
  /** Token público (pk.) restrito por URL/app, entregue aos aplicativos para desenhar o mapa. */
  MAPBOX_PUBLIC_TOKEN: optional,
  MAP_STYLE_URL: optional,
  OSRM_URL: z.url().default('https://router.project-osrm.org'),
  PHOTON_URL: z.url().default('https://photon.komoot.io'),

  GOOGLE_CLIENT_ID_WEB: optional,
  GOOGLE_CLIENT_ID_IOS: optional,
  GOOGLE_CLIENT_ID_ANDROID: optional,

  SMTP_URL: optional,
  MAIL_FROM: z.string().default('Carona <nao-responda@localhost>'),
  TWILIO_ACCOUNT_SID: optional,
  TWILIO_AUTH_TOKEN: optional,
  TWILIO_FROM: optional,

  S3_BUCKET: optional,
  S3_ENDPOINT: optional,
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,
  STORAGE_DIR: z.string().default('storage'),

  /** Motoristas diferentes que precisam avisar do mesmo problema para ele entrar no mapa. */
  ROAD_ALERT_MIN_REPORTS: z.coerce.number().int().min(1).default(10),
  /** Quantos minutos antes do horário uma reserva começa a procurar motorista. */
  RESERVATION_LEAD_MIN: z.coerce.number().int().min(1).max(30).default(10),
  OFFER_TIMEOUT_S: z.coerce.number().default(15),
  SEARCH_TIMEOUT_S: z.coerce.number().default(180),
  DISPATCH_RETRY_MS: z.coerce.number().default(3000),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().default(300),
  AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().default(10),
});

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuração inválida. Rode "npm run setup:env" ou ajuste apps/api/.env:\n${issues}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production' && env.DEMO_MODE) {
    throw new Error('DEMO_MODE expõe códigos de acesso e não pode ser usado em produção.');
  }
  return env;
}

export const env = load();
export const isProduction = env.NODE_ENV === 'production';
