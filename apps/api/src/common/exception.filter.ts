import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { ApiErrorBody } from '@carona/shared';
import type { Request, Response } from 'express';
import { AppError } from './errors.js';

const HTTP_MESSAGES: Record<number, [string, string]> = {
  400: ['BAD_REQUEST', 'Não foi possível entender a solicitação.'],
  401: ['UNAUTHORIZED', 'Entre na sua conta para continuar.'],
  403: ['FORBIDDEN', 'Você não tem acesso a este recurso.'],
  404: ['NOT_FOUND', 'Recurso não encontrado.'],
  413: ['FILE_TOO_LARGE', 'O arquivo passa do limite de 8 MB.'],
  429: ['RATE_LIMITED', 'Muitas tentativas. Aguarde um minuto e tente de novo.'],
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(error: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') {
      this.logger.error(error);
      return;
    }
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { id?: string }>();
    const res = http.getResponse<Response>();
    const requestId = req.id ? String(req.id) : undefined;
    let status = 500;
    let body: ApiErrorBody['error'] = { code: 'INTERNAL', message: 'Algo deu errado do nosso lado. Tente de novo em instantes.' };

    if (error instanceof AppError) {
      status = error.status;
      body = { code: error.code, message: error.message, fields: error.fields };
    } else if (error instanceof HttpException) {
      status = error.getStatus();
      const [code, message] = HTTP_MESSAGES[status] ?? ['ERROR', 'Não foi possível concluir a solicitação.'];
      body = { code, message };
    } else if (isHttpLike(error)) {
      status = error.status;
      const [code, message] = HTTP_MESSAGES[status] ?? HTTP_MESSAGES[400]!;
      body = { code, message };
    }
    if (status >= 500) this.logger.error(error instanceof Error ? error.stack : error);
    if (res.headersSent) return res.end();
    res.status(status).json({ error: { ...body, requestId } } satisfies ApiErrorBody);
  }
}

/** Erros do Express (JSON malformado, corpo grande demais) trazem `status` 4xx. */
function isHttpLike(e: unknown): e is { status: number } {
  const status = (e as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500;
}
