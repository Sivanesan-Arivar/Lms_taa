// The common API errors raised by route handlers: not found, invalid input, conflict.
import { ERROR_CODES } from '../../contracts/index.js';
import { AppError } from '../../lib/errors.js';

export const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);
export const invalid = (message: string) => new AppError(400, ERROR_CODES.VALIDATION, message);
export const conflict = (message: string) => new AppError(409, ERROR_CODES.CONFLICT, message);
