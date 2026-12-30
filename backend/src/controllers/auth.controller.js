import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  loginAdmin,
  logoutAdminSession,
  refreshAdminSession,
  verifyAdminAccessToken,
} from '../services/auth.service.js';

function setAuthCookies(res, { accessToken, refreshToken }) {
  const baseOptions = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
  };

  res.cookie(ADMIN_ACCESS_COOKIE, accessToken, {
    ...baseOptions,
    maxAge: 60 * 60 * 1000,
  });

  res.cookie(ADMIN_REFRESH_COOKIE, refreshToken, {
    ...baseOptions,
    maxAge: env.ADMIN_SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res) {
  const baseOptions = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
  };
  res.clearCookie(ADMIN_ACCESS_COOKIE, baseOptions);
  res.clearCookie(ADMIN_REFRESH_COOKIE, baseOptions);
}

export const login = asyncHandler(async (req, res) => {
  const result = await loginAdmin({
    email: req.body.email,
    password: req.body.password,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  setAuthCookies(res, result);

  return sendSuccess(res, {
    message: 'Signed in successfully',
    data: {
      expiresAt: result.expiresAt,
      admin: result.admin,
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.[ADMIN_REFRESH_COOKIE] || req.body?.refreshToken;
  const result = await refreshAdminSession({
    refreshToken,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  setAuthCookies(res, result);

  return sendSuccess(res, {
    message: 'Session refreshed',
    data: {
      expiresAt: result.expiresAt,
      admin: result.admin,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  let sessionId = req.admin?.sessionId || null;
  let adminUserId = req.admin?.id || null;

  if (!sessionId) {
    const authHeader = req.get('authorization');
    const bearer = authHeader?.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : null;
    const token = bearer || req.cookies?.[ADMIN_ACCESS_COOKIE] || null;
    if (token) {
      try {
        const decoded = verifyAdminAccessToken(token);
        sessionId = decoded.sessionId;
        adminUserId = decoded.adminUserId;
      } catch {
        // Ignore expired/invalid tokens on logout; still clear cookies cleanly
      }
    }
  }

  await logoutAdminSession({
    sessionId,
    refreshToken: req.cookies?.[ADMIN_REFRESH_COOKIE] || req.body?.refreshToken || null,
    adminUserId,
    ipAddress: req.ip,
  });

  clearAuthCookies(res);

  return sendSuccess(res, {
    message: 'Signed out successfully',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    data: {
      admin: req.admin,
    },
  });
});
