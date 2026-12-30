import { ZodError } from 'zod/v3';
import { AppError } from '../utils/AppError.js';

/**
 * Validates request body, query, and params against Zod schemas.
 */
export function validate(schemas = {}) {
  return async (req, _res, next) => {
    try {
      req.validated = {};

      if (schemas.params) {
        req.validated.params = await schemas.params.parseAsync(req.params);
        req.params = req.validated.params;
      }

      if (schemas.query) {
        req.validated.query = await schemas.query.parseAsync(req.query);
        req.query = req.validated.query;
      }

      if (schemas.body) {
        req.validated.body = await schemas.body.parseAsync(req.body);
        req.body = req.validated.body;
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const fieldErrors = error.errors.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
        return next(AppError.validation('Request validation failed', fieldErrors));
      }
      return next(error);
    }
  };
}
