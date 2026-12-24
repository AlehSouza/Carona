import { Global, Module } from '@nestjs/common';
import { TokenService } from '../auth/token.service.js';
import { AuditService } from './audit.service.js';
import { AuthGuard } from './auth.guard.js';
import { CryptoService } from './crypto.service.js';
import { PrismaService } from './prisma.service.js';
import { RedisService } from './redis.service.js';

const providers = [PrismaService, RedisService, CryptoService, AuditService, TokenService, AuthGuard];

@Global()
@Module({ providers, exports: providers })
export class CommonModule {}
