/**
 * Operational application error with HTTP status and machine-readable code.
 */
export class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details = null } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message = 'Bad request', details = null, code = 'BAD_REQUEST') {
    return new AppError(message, { statusCode: 400, code, details });
  }

  static unauthorized(message = 'Authentication required', code = 'UNAUTHORIZED') {
    return new AppError(message, { statusCode: 401, code });
  }

  static forbidden(message = 'Access denied', code = 'FORBIDDEN') {
    return new AppError(message, { statusCode: 403, code });
  }

  static notFound(message = 'Resource not found', code = 'NOT_FOUND') {
    return new AppError(message, { statusCode: 404, code });
  }

  static conflict(message = 'Resource conflict', code = 'CONFLICT') {
    return new AppError(message, { statusCode: 409, code });
  }

  static validation(message = 'Validation failed', details = null) {
    return new AppError(message, { statusCode: 422, code: 'VALIDATION_ERROR', details });
  }

  static serviceUnavailable(message = 'Service temporarily unavailable', code = 'SERVICE_UNAVAILABLE') {
    return new AppError(message, { statusCode: 503, code });
  }
}
