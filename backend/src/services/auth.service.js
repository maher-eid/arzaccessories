import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { execute, withTransaction } from '../config/database.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';

const JWT_ISSUER = 'arz-accessories-api';
const JWT_AUDIENCE = 'arz-admin';
// Valid bcrypt hash used for constant-time mitigation when an email does not exist
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKxGhu5f2rH2W8M3x0i6c6uO2H1E2R1iY/F3W';

export const ADMIN_ACCESS_COOKIE = 'arz_admin_access';
export const ADMIN_REFRESH_COOKIE = 'arz_admin_refresh';

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function signAccessToken({ adminUserId, sessionId }) {
  return jwt.sign(
    {
      sub: String(adminUserId),
      sid: sessionId,
      type: 'admin_access',
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );
}

export async function loadAdminProfileWithPermissions(executor, adminUserId) {
  const [userRows] = await executor.execute(
    'SELECT id, full_name, email, is_active, last_login_at, created_at FROM admin_users WHERE id = ? LIMIT 1',
    [adminUserId]
  );

  if (userRows.length === 0) {
    return null;
  }

  const user = userRows[0];
  const [roleRows] = await executor.execute(
    `SELECT r.id, r.role_key, r.role_name
     FROM admin_user_roles ur
     JOIN admin_roles r ON r.id = ur.role_id
     WHERE ur.admin_user_id = ?`,
    [adminUserId]
  );

  const [permRows] = await executor.execute(
    `SELECT DISTINCT p.permission_key
     FROM admin_user_roles ur
     JOIN admin_role_permissions rp ON rp.role_id = ur.role_id
     JOIN admin_permissions p ON p.id = rp.permission_id
     WHERE ur.admin_user_id = ?`,
    [adminUserId]
  );

  return {
    id: Number(user.id),
    fullName: user.full_name,
    email: user.email,
    isActive: Boolean(user.is_active),
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
    roles: roleRows.map((r) => r.role_key),
    roleDetails: roleRows.map((r) => ({ id: Number(r.id), key: r.role_key, name: r.role_name })),
    permissions: permRows.map((p) => p.permission_key),
  };
}

export async function loginAdmin({ email, password, ipAddress = null, userAgent = null }) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT id, full_name, email, password_hash, is_active FROM admin_users WHERE email = ? LIMIT 1',
      [email.toLowerCase()]
    );

    const user = rows[0] || null;
    const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_BCRYPT_HASH);

    if (!user || !passwordMatches) {
      throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.is_active) {
      throw AppError.forbidden('Administrator account is disabled', 'ACCOUNT_DISABLED');
    }

    const refreshToken = crypto.randomBytes(48).toString('hex');
    const sessionTokenHash = hashSessionToken(refreshToken);
    const expiresAt = new Date(Date.now() + env.ADMIN_SESSION_DAYS * 24 * 60 * 60 * 1000);

    const [sessionRes] = await conn.execute(
      `INSERT INTO admin_sessions (admin_user_id, session_token_hash, expires_at, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?)`,
      [user.id, sessionTokenHash, expiresAt, ipAddress, userAgent ? String(userAgent).slice(0, 500) : null]
    );

    await conn.execute('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    const profile = await loadAdminProfileWithPermissions(conn, user.id);
    const accessToken = signAccessToken({ adminUserId: user.id, sessionId: Number(sessionRes.insertId) });

    await recordAuditLog(conn, {
      adminUserId: Number(user.id),
      action: 'admin.login',
      entityType: 'admin_users',
      entityId: Number(user.id),
      ipAddress,
    });

    return {
      accessToken,
      refreshToken,
      expiresAt: expiresAt.toISOString(),
      admin: profile,
    };
  });
}

export async function refreshAdminSession({ refreshToken, ipAddress = null, userAgent = null }) {
  if (!refreshToken) {
    throw AppError.unauthorized('Refresh token is required', 'MISSING_REFRESH_TOKEN');
  }

  const tokenHash = hashSessionToken(refreshToken);

  return withTransaction(async (conn) => {
    const [sessions] = await conn.execute(
      `SELECT s.id, s.admin_user_id, s.expires_at, s.revoked_at, u.is_active
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.admin_user_id
       WHERE s.session_token_hash = ?
       LIMIT 1
       FOR UPDATE`,
      [tokenHash]
    );

    const session = sessions[0];
    if (!session || session.revoked_at || new Date(session.expires_at) <= new Date()) {
      throw AppError.unauthorized('Session is invalid or expired', 'INVALID_SESSION');
    }

    if (!session.is_active) {
      throw AppError.forbidden('Administrator account is disabled', 'ACCOUNT_DISABLED');
    }

    const nextRefreshToken = crypto.randomBytes(48).toString('hex');
    const nextHash = hashSessionToken(nextRefreshToken);
    const nextExpiresAt = new Date(Date.now() + env.ADMIN_SESSION_DAYS * 24 * 60 * 60 * 1000);

    await conn.execute(
      `UPDATE admin_sessions
       SET session_token_hash = ?, expires_at = ?, ip_address = ?, user_agent = ?
       WHERE id = ?`,
      [nextHash, nextExpiresAt, ipAddress, userAgent ? String(userAgent).slice(0, 500) : null, session.id]
    );

    const profile = await loadAdminProfileWithPermissions(conn, session.admin_user_id);
    const accessToken = signAccessToken({
      adminUserId: session.admin_user_id,
      sessionId: Number(session.id),
    });

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      expiresAt: nextExpiresAt.toISOString(),
      admin: profile,
    };
  });
}

export async function logoutAdminSession({ sessionId = null, refreshToken = null, adminUserId = null, ipAddress = null }) {
  if (sessionId) {
    await execute('UPDATE admin_sessions SET revoked_at = NOW() WHERE id = ? AND revoked_at IS NULL', [
      sessionId,
    ]);
  } else if (refreshToken) {
    await execute(
      'UPDATE admin_sessions SET revoked_at = NOW() WHERE session_token_hash = ? AND revoked_at IS NULL',
      [hashSessionToken(refreshToken)]
    );
  }

  if (adminUserId) {
    await recordAuditLog({ execute: async (sql, params) => [await execute(sql, params)] }, {
      adminUserId,
      action: 'admin.logout',
      entityType: 'admin_users',
      entityId: adminUserId,
      ipAddress,
    });
  }
}

export function verifyAdminAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (!payload || payload.type !== 'admin_access' || !payload.sub) {
    throw AppError.unauthorized('Invalid authentication token', 'INVALID_TOKEN');
  }

  return {
    adminUserId: Number(payload.sub),
    sessionId: payload.sid ? Number(payload.sid) : null,
  };
}
