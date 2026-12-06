import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { ApiError } from '@flowera/contracts';
import type { Request, Response } from 'express';

const DEFAULT_MESSAGES: Record<number, [string, string]> = {
  400: ['BAD_REQUEST', 'Ungültige Anfrage'],
  401: ['UNAUTHENTICATED', 'Bitte melden Sie sich an'],
  403: ['FORBIDDEN', 'Keine Berechtigung'],
  404: ['NOT_FOUND', 'Nicht gefunden'],
  409: ['CONFLICT', 'Konflikt mit bestehenden Daten'],
  429: ['RATE_LIMITED', 'Zu viele Anfragen, bitte später erneut versuchen'],
};

interface PrismaLikeError {
  name?: string;
  code?: string;
}

/** Einheitliche Fehlerantworten; keine internen Details oder Personendaten nach aussen. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const requestId = req.flowera?.requestId;
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ApiError = { code: 'INTERNAL_ERROR', message: 'Unerwarteter Fehler. Bitte erneut versuchen.' };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();
      const [code, message] = DEFAULT_MESSAGES[status] ?? ['ERROR', 'Fehler'];
      body = typeof response === 'object' && response !== null && 'code' in response ? (response as ApiError) : { code, message };
    } else if ((exception as PrismaLikeError)?.name === 'PrismaClientKnownRequestError') {
      const code = (exception as PrismaLikeError).code;
      if (code === 'P2002') [status, body] = [409, { code: 'DUPLICATE', message: 'Ein Eintrag mit diesen Angaben existiert bereits' }];
      else if (code === 'P2003')
        [status, body] = [409, { code: 'REFERENCE_INVALID', message: 'Verknüpfter Datensatz ist ungültig oder wird noch verwendet' }];
      else if (code === 'P2025') [status, body] = [404, { code: 'NOT_FOUND', message: 'Nicht gefunden' }];
    }
    if (status >= 500) {
      // Nur Typ und Request ID protokollieren, keine Eingabedaten.
      const err = exception as Error;
      const code = (exception as PrismaLikeError)?.code;
      this.logger.error(
        `${req.method} ${req.route?.path ?? 'unknown'} ${requestId ?? ''} ${err?.name}${code ? ` [${code}]` : ''}: ${err?.message}`,
        err?.stack,
      );
    }
    res.status(status).json({ ...body, requestId });
  }
}
