import 'reflect-metadata';
import { createApp } from './app.js';
import { env } from './common/config.js';

const app = await createApp();
await app.listen(env.PORT, '0.0.0.0');
