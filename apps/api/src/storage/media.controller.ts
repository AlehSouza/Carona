import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { Public } from '../common/auth.guard.js';
import { notFound } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { uuidParam, zod } from '../common/zod.pipe.js';
import { MediaService } from './media.service.js';
import { StorageService } from './storage.service.js';

const signed = z.object({ exp: z.coerce.number(), sig: z.string().max(64) });

@Controller('media')
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly storage: StorageService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Get('photos/:id')
  async photo(@Param('id', uuidParam) id: string, @Query(zod(signed)) q: z.infer<typeof signed>, @Res() res: Response) {
    if (!this.media.verify(id, q.exp, q.sig)) throw notFound('Foto');
    const doc = await this.prisma.driverDocument.findFirst({ where: { id, type: 'PROFILE_PHOTO', status: 'APPROVED' } });
    if (!doc) throw notFound('Foto');
    const body = await this.storage.read(doc.storageKey).catch(() => { throw notFound('Foto'); });
    res.setHeader('Cache-Control', 'private, max-age=21600');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.type(doc.mimeType).send(body);
  }
}
