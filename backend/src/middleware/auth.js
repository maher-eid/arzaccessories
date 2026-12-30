import { getPool } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import {
  ADMIN_ACCESS_COOKIE,
  loadAdminProfileWithPermissions,
  verifyAdminAccessToken,
} from '../services/auth.service.js';

function extractAccessToken(req) {
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  if (req.cookies && typeof req.cookies[ADMIN_ACCESS_COOKIE] === 'string') {
    const cookieToken = req.cookies[ADMIN_ACCESS_COOKIE].trim();
    if (cookieToken) return cookieToken;
  }

  return null;
}

/**
 * Authenticates admin requests via JWT Bearer token or HttpOnly cookie
 * and validates active DB session & active admin user status.
 */
export async function requireAdminAuth(req, _res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return next(AppError.unauthorized('Admin authentication is required', 'ADMIN_AUTH_REQUIRED'));
    }

    const decoded = verifyAdminAccessToken(token);
    const pool = getPool();

    if (decoded.sessionId) {
      const [sessionRows] = await pool.execute(
        'SELECT id, revoked_at, expires_at FROM admin_sessions WHERE id = ? AND admin_user_id = ? LIMIT 1',
        [decoded.sessionId, decoded.adminUserId]
      );
      const session = sessionRows[0];
      if (!session || session.revoked_at || new Date(session.expires_at) <= new Date()) {
        return next(AppError.unauthorized('Admin session has expired or been revoked', 'SESSION_EXPIRED'));
      }
    }

    const admin = await loadAdminProfileWithPermissions(pool, decoded.adminUserId);
    if (!admin) {
      return next(AppError.unauthorized('Administrator account not found', 'INVALID_TOKEN'));
    }

    if (!admin.isActive) {
      return next(AppError.forbidden('Administrator account is disabled', 'ACCOUNT_DISABLED'));
    }

    req.admin = {
      ...admin,
      sessionId: decoded.sessionId,
    };

    return next();
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    return next(AppError.unauthorized('Invalid or expired authentication token', 'INVALID_TOKEN'));
  }
}

/**
 * Enforces RBAC permission checks on authenticated admin routes.
 */
export function requirePermission(...requiredPermissions) {
  return (req, _res, next) => {
    if (!req.admin) {
      return next(AppError.unauthorized('Admin authentication is required', 'ADMIN_AUTH_REQUIRED'));
    }

    if (req.admin.roles.includes('super_admin')) {
      return next();
    }

    const permissionSet = new Set(req.admin.permissions || []);
    const hasAll = requiredPermissions.every((perm) => permissionSet.has(perm));

    if (!hasAll) {
      return next(
        AppError.forbidden(
          `Missing required permission(s): ${requiredPermissions.join(', ')}`,
          'INSUFFICIENT_PERMISSIONS'
        )
      );
    }

    return next();
  };
}

export function requireSuperAdmin(req, _res, next) {
  if (!req.admin) {
    return next(AppError.unauthorized('Admin authentication is required', 'ADMIN_AUTH_REQUIRED'));
  }
  if (!req.admin.roles.includes('super_admin')) {
    return next(AppError.forbidden('Super administrator access is required', 'SUPER_ADMIN_REQUIRED'));
  }
  return next();
}
