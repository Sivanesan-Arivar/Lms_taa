import { ERROR_CODES, type ApiErrorBody } from '../contracts/index.js';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from './errors.js';
import type { Logger } from './logger.js';

export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ApiErrorBody = {
    error: { code: ERROR_CODES.NOT_FOUND, message: `No route for ${req.method} ${req.path}` },
  };
  res.status(404).json(body);
};

function isBodyParserError(error: unknown): error is { type: string; status: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { type?: unknown }).type === 'string' &&
    (error as { type: string }).type.startsWith('entity.')
  );
}

/** The single place where errors are turned into responses. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    let status = 500;
    let body: ApiErrorBody = {
      error: { code: ERROR_CODES.INTERNAL, message: 'Something went wrong' },
    };

    if (error instanceof AppError) {
      status = error.status;
      body = { error: { code: error.code, message: error.message, details: error.details } };
    } else if (error instanceof ZodError) {
      status = 400;
      body = {
        error: {
          code: ERROR_CODES.VALIDATION,
          message: 'Request validation failed',
          details: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      };
    } else if (isBodyParserError(error)) {
      status = error.type === 'entity.too.large' ? 413 : 400;
      body = {
        error: {
          code: ERROR_CODES.VALIDATION,
          message: status === 413 ? 'Request body is too large' : 'Request body is not valid JSON',
        },
      };
    }

    if (status >= 500) {
      // Full detail goes to the log only; the client gets the generic message.
      logger.error({ err: error, method: req.method, path: req.path }, 'Unhandled error');
    }

    res.status(status).json(body);
  };
}
