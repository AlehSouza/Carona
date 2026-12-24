import { Injectable, type PipeTransform } from '@nestjs/common';
import { latLngSchema } from '@carona/shared';
import { z } from 'zod';
import { AppError } from './errors.js';

@Injectable()
export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      fields[key] ??= /^(Invalid|Too|Expected|Unrecognized)/.test(issue.message) ? 'Valor inválido.' : issue.message;
    }
    throw new AppError('VALIDATION', Object.values(fields)[0] ?? 'Dados inválidos.', 422, fields);
  }
}
export const zod = <S extends z.ZodType>(schema: S) => new ZodPipe(schema);
export const pointQuery = z.object({ lat: z.coerce.number(), lng: z.coerce.number() }).pipe(latLngSchema);
export const uuidParam = zodUuid();

function zodUuid(): PipeTransform<unknown, string> {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return {
    transform(value) {
      if (typeof value === 'string' && re.test(value)) return value;
      throw new AppError('NOT_FOUND', 'Recurso não encontrado.', 404);
    },
  };
}
