import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export const helmetMiddleware = helmet({
  contentSecurityPolicy: env.isProduction
    ? {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          connectSrc: ["'self'", ...env.corsOrigins],
        },
      }
    : false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }
    if (env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(AppError.forbidden('Origin not allowed by CORS policy', 'CORS_FORBIDDEN'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-CSRF-Token',
    'X-Request-Id',
    'Accept-Language',
    'Idempotency-Key',
  ],
});

export function createRateLimiter({
  windowMs = env.RATE_LIMIT_WINDOW_MS,
  max = env.RATE_LIMIT_MAX,
  code = 'RATE_LIMITED',
  message = 'Too many requests. Please try again shortly.',
} = {}) {
  return rateLimit({
    windowMs,
    max: env.isTest ? Math.max(max, 1000) : max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: { code, message },
      });
    },
  });
}

export const apiLimiter = createRateLimiter();

export const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  code: 'AUTH_RATE_LIMITED',
  message: 'Too many authentication attempts. Please wait 15 minutes.',
});

export const orderLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  code: 'ORDER_RATE_LIMITED',
  message: 'Too many order submissions from this IP. Please wait a few minutes.',
});
