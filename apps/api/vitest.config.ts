import { defineConfig } from 'vitest/config';

// Os testes usam o código compilado: o Nest depende de metadados de decorators que só o tsc emite.
export default defineConfig({ test: { include: ['test/**/*.test.ts'], globalSetup: 'test/setup.ts', env: (await import('./test/env.js')).testEnv, testTimeout: 20_000, hookTimeout: 30_000, fileParallelism: false } });
