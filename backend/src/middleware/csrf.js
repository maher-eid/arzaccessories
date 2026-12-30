import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE } from '../services/auth.service.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const CSRF_COOKIE_NAME = 'arz_accessories_csrf';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function safeEqual(first, second) {
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);
  return firstBuffer.length === secondBuffer.length && timingSafeEqual(firstBuffer, secondBuffer);
}

function getCsrfBinding(req) {
  return req.cookies?.[ADMIN_ACCESS_COOKIE] || req.cookies?.[ADMIN_REFRESH_COOKIE] || 'anonymous';
}

function signNonce(nonce, binding) {
  return createHmac('sha256', env.CSRF_SECRET)
    .update(`${binding}\0${nonce}`)
    .digest('base64url');
}

function createCsrfToken(binding) {
  const nonce = randomBytes(32).toString('base64url');
  return `${nonce}.${signNonce(nonce, binding)}`;
}

function isValidCsrfToken(token, binding) {
  if (typeof token !== 'string' || token.length > 100) {
    return false;
  }

  const [nonce, signature, extra] = token.split('.');
  if (
    extra !== undefined ||
    !/^[A-Za-z0-9_-]{43}$/.test(nonce || '') ||
    !/^[A-Za-z0-9_-]{43}$/.test(signature || '')
  ) {
    return false;
  }

  return safeEqual(signature, signNonce(nonce, binding));
}

function getRequestOrigin(req) {
  const origin = req.get('origin');
  if (origin !== undefined) {
    return origin === 'null' ? null : origin;
  }

  const referer = req.get('referer');
  if (!referer) {
    return null;
  }

  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

function isTrustedRequestOrigin(req) {
  const origin = getRequestOrigin(req);
  return Boolean(origin && env.corsOrigins.includes(origin));
}

export function issueCsrfToken(req, res, next) {
  const hasOriginHeader = req.get('origin') !== undefined || req.get('referer') !== undefined;
  if (hasOriginHeader && !isTrustedRequestOrigin(req)) {
    return next(AppError.forbidden('Request origin is not allowed', 'CSRF_ORIGIN_FORBIDDEN'));
  }

  const binding = getCsrfBinding(req);
  const existingToken = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfToken = isValidCsrfToken(existingToken, binding)
    ? existingToken
    : createCsrfToken(binding);

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'strict',
    path: '/api/admin',
    maxAge: env.ADMIN_SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
  res.setHeader('Cache-Control', 'no-store');

  return sendSuccess(res, { data: { csrfToken } });
}

export function csrfProtection(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  if (!isTrustedRequestOrigin(req)) {
    return next(AppError.forbidden('Request origin is not allowed', 'CSRF_ORIGIN_FORBIDDEN'));
  }

  const binding = getCsrfBinding(req);
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken) {
    return next(AppError.forbidden('A CSRF token is required', 'CSRF_TOKEN_MISSING'));
  }

  if (!safeEqual(cookieToken, headerToken) || !isValidCsrfToken(cookieToken, binding)) {
    return next(AppError.forbidden('The CSRF token is invalid', 'CSRF_TOKEN_INVALID'));
  }

  return next();
}
