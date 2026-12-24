import { HttpStatus } from '@nestjs/common';

/** Erro de negócio com código estável para o cliente e mensagem pronta para exibir. */
export class AppError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number = HttpStatus.BAD_REQUEST,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}
export const notFound = (what: string) => new AppError('NOT_FOUND', `${what} não encontrado(a).`, 404);
export const conflict = (code: string, message: string) => new AppError(code, message, 409);
export const forbidden = (message = 'Você não tem acesso a este recurso.') => new AppError('FORBIDDEN', message, 403);
export const unauthorized = (message = 'Entre na sua conta para continuar.') => new AppError('UNAUTHORIZED', message, 401);
