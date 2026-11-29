import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { maskStreamUrl } from '../../modules/camera/utils/rtsp-mask.util';

export interface ErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  trace?: string;
  timestamp: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let rawMessage = exception?.message || 'Internal server error';
    if (exception instanceof HttpException) {
      const excResponse = exception.getResponse();
      if (excResponse && typeof excResponse === 'object' && 'message' in excResponse) {
        const msgField = (excResponse as Record<string, any>).message;
        rawMessage = Array.isArray(msgField) ? msgField.join('; ') : String(msgField);
      } else if (typeof excResponse === 'string') {
        rawMessage = excResponse;
      }
    }

    const message = maskStreamUrl(String(rawMessage));
    const safeUrl = maskStreamUrl(request?.url || '');
    const rawTrace = exception?.stack ? maskStreamUrl(String(exception.stack)) : undefined;
    const isProduction = process.env.NODE_ENV === 'production';

    const logMessage = `[${request?.method || 'HTTP'}] ${safeUrl} - Status: ${statusCode} - Error: ${message}`;
    if (statusCode >= 500) {
      this.logger.error(logMessage, rawTrace);
    } else {
      this.logger.warn(logMessage);
    }

    if (response.headersSent) {
      if (!response.writableEnded) {
        response.end();
      }
      return;
    }

    const body: ErrorResponse = {
      success: false,
      statusCode,
      message,
      timestamp: new Date().toISOString(),
    };

    if (!isProduction && rawTrace) {
      body.trace = rawTrace;
    }

    response.status(statusCode).json(body);
  }
}
