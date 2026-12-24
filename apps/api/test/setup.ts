import { execSync } from 'node:child_process';
import { Redis } from 'ioredis';
import pg from 'pg';
import { testEnv } from './env.js';

export default async function setup() {
  const env = { ...process.env, ...testEnv };
  execSync('npx prisma migrate deploy', { env, stdio: 'pipe' });
  const db = new pg.Client({ connectionString: testEnv.DATABASE_URL });
  await db.connect();
  const { rows } = await db.query<{ t: string }>(`SELECT quote_ident(tablename) AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`);
  await db.query(`TRUNCATE ${rows.map((r) => r.t).join(', ')} RESTART IDENTITY CASCADE`);
  await db.end();
  const redis = new Redis(testEnv.REDIS_URL);
  const keys = await redis.keys(`${testEnv.REDIS_PREFIX}*`);
  if (keys.length) await redis.del(keys);
  await redis.quit();
  execSync('node dist/scripts/seed.js', { env, stdio: 'pipe' });
}
