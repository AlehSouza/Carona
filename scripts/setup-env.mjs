// Cria apps/api/.env com segredos aleatórios. Não toca em um arquivo que já existe.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../apps/api/.env', import.meta.url);
if (existsSync(target)) {
  console.log('apps/api/.env já existe; nada foi alterado.');
} else {
  const example = readFileSync(new URL('../apps/api/.env.example', import.meta.url), 'utf8');
  const content = example
    .replace(/^JWT_SECRET=$/m, `JWT_SECRET=${randomBytes(48).toString('base64url')}`)
    .replace(/^DATA_ENCRYPTION_KEY=$/m, `DATA_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}`);
  writeFileSync(target, content, { mode: 0o600 });
  console.log('apps/api/.env criado com segredos novos.');
}
