import { ZodError } from 'zod/v3';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, _res, next) {
  next(AppError.notFound(`Endpoint not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
}

function normalizeKnownError(err) {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof ZodError) {
    return AppError.validation(
      'Validation failed',
      err.errors.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
    );
  }

  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return AppError.badRequest('Malformed JSON request payload', null, 'INVALID_JSON');
  }

  if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return AppError.badRequest(
        `Uploaded file exceeds maximum allowed size (${env.MAX_UPLOAD_SIZE_MB}MB)`,
        null,
        'FILE_TOO_LARGE'
      );
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return AppError.badRequest('Too many files uploaded in a single request', null, 'TOO_MANY_FILES');
    }
    return AppError.badRequest(err.message || 'File upload failed', null, 'UPLOAD_ERROR');
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return AppError.unauthorized('Invalid or expired authentication token', 'INVALID_TOKEN');
  }

  if (err?.code === 'ER_DUP_ENTRY') {
    return AppError.conflict('A record with this unique value already exists', 'DUPLICATE_ENTRY');
  }

  if (err?.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || err?.errno === 4025) {
    return AppError.conflict('Operation violates an inventory or quantity constraint', 'CONSTRAINT_VIOLATION');
  }

  if (err?.code === 'ER_LOCK_DEADLOCK' || err?.code === 'ER_LOCK_WAIT_TIMEOUT') {
    return AppError.conflict('Concurrent update conflict detected; please retry', 'CONCURRENCY_CONFLICT');
  }

  if (err?.code === 'ER_DATA_TOO_LONG') {
    return AppError.validation('One or more fields exceed maximum allowed length');
  }

  if (err?.code === 'ER_NO_REFERENCED_ROW_2' || err?.code === 'ER_ROW_IS_REFERENCED_2') {
    return AppError.badRequest('Operation violates a data relationship constraint', null, 'CONSTRAINT_ERROR');
  }

  if (err?.code === 'ECONNREFUSED' || err?.code === 'PROTOCOL_CONNECTION_LOST') {
    return AppError.serviceUnavailable('Database connection is currently unavailable', 'DB_UNAVAILABLE');
  }

  return null;
}

export function errorHandler(err, req, res, _next) {
  const operational = normalizeKnownError(err);
  const statusCode = operational?.statusCode || err?.statusCode || 500;
  const code = operational?.code || 'INTERNAL_ERROR';
  const message =
    operational?.message || (env.isProduction ? 'An unexpected error occurred' : err?.message || 'Internal Server Error');

  const logMeta = {
    requestId: req.id,
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code,
    ...(statusCode >= 500 ? { error: err } : { message }),
  };

  if (statusCode >= 500) {
    logger.error('Request error handled', logMeta);
  } else {
    logger.warn('Operational request error', logMeta);
  }

  const responseBody = {
    success: false,
    error: {
      code,
      message,
      ...(operational?.details ? { details: operational.details } : {}),
      ...(req.id ? { requestId: req.id } : {}),
      ...(env.isDevelopment && !operational ? { stack: err?.stack } : {}),
    },
  };

  res.status(statusCode).json(responseBody);
}
