import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { zod } from '../common/zod.pipe.js';
import { GeoService } from './geo.service.js';

const coord = { lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) };
const searchSchema = z.object({ q: z.string().trim().min(3).max(120), lat: coord.lat.optional(), lng: coord.lng.optional() });
const pointSchema = z.object(coord);

@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('search')
  search(@Query(zod(searchSchema)) q: z.infer<typeof searchSchema>) {
    return this.geo.autocomplete(q.q, q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : undefined);
  }
  @Get('reverse')
  reverse(@Query(zod(pointSchema)) q: z.infer<typeof pointSchema>) {
    return this.geo.reverse(q);
  }
}
