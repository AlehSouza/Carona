import { Body, Controller, Get, HttpCode, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { availabilitySchema, documentUploadSchema, driverProfileSchema, vehicleSchema } from '@carona/shared';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Roles } from '../common/auth.guard.js';
import { AppError } from '../common/errors.js';
import { zod } from '../common/zod.pipe.js';
import { DriversService } from './drivers.service.js';

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
const earningsQuery = z.object({ period: z.enum(['day', 'week', 'month']).default('week'), offset: z.coerce.number().int().min(0).max(60).default(0) });

@Controller('driver')
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return { driver: await this.drivers.me(user.id) };
  }
  /** Aberto a qualquer conta: é aqui que um passageiro começa o cadastro de motorista. */
  @Put('profile')
  async profile(@CurrentUser() user: AuthUser, @Body(zod(driverProfileSchema)) body: z.infer<typeof driverProfileSchema>) {
    return { driver: await this.drivers.saveProfile(user.id, body) };
  }
  @Roles('DRIVER') @Put('vehicle')
  async vehicle(@CurrentUser() user: AuthUser, @Body(zod(vehicleSchema)) body: z.infer<typeof vehicleSchema>) {
    return { driver: await this.drivers.saveVehicle(user.id, body) };
  }
  @Roles('DRIVER') @Post('documents')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  async document(
    @CurrentUser() user: AuthUser,
    @Body(zod(documentUploadSchema)) body: z.infer<typeof documentUploadSchema>,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) throw new AppError('FILE_REQUIRED', 'Escolha um arquivo para enviar.', 422);
    return { driver: await this.drivers.uploadDocument(user.id, body.type, file.buffer) };
  }
  @Roles('DRIVER') @HttpCode(200) @Post('availability')
  async availability(@CurrentUser() user: AuthUser, @Body(zod(availabilitySchema)) body: z.infer<typeof availabilitySchema>) {
    return { driver: await this.drivers.setAvailability(user.id, body.online, body.location) };
  }
  @Roles('DRIVER') @Get('earnings')
  earnings(@CurrentUser() user: AuthUser, @Query(zod(earningsQuery)) q: z.infer<typeof earningsQuery>) {
    return this.drivers.earnings(user.id, q.period, q.offset);
  }
  @Roles('DRIVER') @Get('ratings')
  ratings(@CurrentUser() user: AuthUser) {
    return this.drivers.ratings(user.id);
  }
}
