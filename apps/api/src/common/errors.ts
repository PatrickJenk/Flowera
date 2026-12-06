import { HttpException, HttpStatus } from '@nestjs/common';

/** Fachlicher Fehler mit stabilem Code für das Frontend. */
export class AppError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, fields?: Record<string, string>) {
    super({ code, message, ...(fields ? { fields } : {}) }, status);
  }
}

export const notFound = (message = 'Nicht gefunden') => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', message);
export const forbidden = (code = 'FORBIDDEN', message = 'Keine Berechtigung') => new AppError(HttpStatus.FORBIDDEN, code, message);
export const conflict = (code: string, message: string) => new AppError(HttpStatus.CONFLICT, code, message);
export const unprocessable = (message: string, fields?: Record<string, string>) =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'UNPROCESSABLE', message, fields);
