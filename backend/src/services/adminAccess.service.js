import bcrypt from 'bcryptjs';
import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';

async function loadRolesForUsers(executor, userIds) {
  if (!userIds.length) return new Map();
  const placeholders = userIds.map(() => '?').join(',');
  const [rows] = await executor.execute(
    `SELECT ur.admin_user_id, r.id, r.role_key, r.role_name
     FROM admin_user_roles ur JOIN admin_roles r ON r.id = ur.role_id
     WHERE ur.admin_user_id IN (${placeholders}) ORDER BY r.role_name`,
    userIds
  );
  const rolesByUser = new Map();
  for (const row of rows) {
    const id = Number(row.admin_user_id);
    if (!rolesByUser.has(id)) rolesByUser.set(id, []);
    rolesByUser.get(id).push({ id: Number(row.id), key: row.role_key, name: row.role_name });
  }
  return rolesByUser;
}

export async function listAdminUsers({ page = 1, limit = 50, q = '' } = {}) {
  const params = [];
  let where = '';
  if (q) {
    where = 'WHERE full_name LIKE ? OR email LIKE ?';
    params.push(`%${q}%`, `%${q}%`);
  }
  const totals = await execute(`SELECT COUNT(*) AS total FROM admin_users ${where}`, params);
  const total = Number(totals[0]?.total || 0);
  const offset = (page - 1) * limit;
  const rows = await execute(
    `SELECT id, full_name, email, is_active, last_login_at, created_at
     FROM admin_users ${where}
     ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const roles = await loadRolesForUsers(
    { execute: async (sql, values) => [await execute(sql, values)] },
    rows.map((row) => Number(row.id))
  );
  return {
    items: rows.map((row) => ({
      id: Number(row.id),
      fullName: row.full_name,
      email: row.email,
      isActive: Boolean(row.is_active),
      lastLoginAt: row.last_login_at,
      createdAt: row.created_at,
      roles: roles.get(Number(row.id)) || [],
    })),
    total,
    page,
    limit,
  };
}

export async function listAdminRolesAndPermissions() {
  const [roleRows, permissionRows, mappingRows] = await Promise.all([
    execute('SELECT id, role_key, role_name, description FROM admin_roles ORDER BY role_name'),
    execute('SELECT id, permission_key, description FROM admin_permissions ORDER BY permission_key'),
    execute(
      `SELECT rp.role_id, p.id, p.permission_key, p.description
       FROM admin_role_permissions rp
       JOIN admin_permissions p ON p.id = rp.permission_id`
    ),
  ]);
  const permissionsByRole = new Map();
  for (const row of mappingRows) {
    const roleId = Number(row.role_id);
    if (!permissionsByRole.has(roleId)) permissionsByRole.set(roleId, []);
    permissionsByRole.get(roleId).push({
      id: Number(row.id),
      key: row.permission_key,
      description: row.description,
    });
  }
  return {
    roles: roleRows.map((row) => ({
      id: Number(row.id),
      key: row.role_key,
      name: row.role_name,
      description: row.description,
      permissions: permissionsByRole.get(Number(row.id)) || [],
    })),
    permissions: permissionRows.map((row) => ({
      id: Number(row.id),
      key: row.permission_key,
      description: row.description,
    })),
  };
}

function ensureKnownRoleIds(roleRows, roleIds) {
  const known = new Set(roleRows.map((row) => Number(row.id)));
  if (roleIds.some((id) => !known.has(Number(id)))) {
    throw AppError.badRequest('One or more role IDs do not exist', null, 'INVALID_ROLE');
  }
}

async function assertActiveSuperAdminRemains(conn, targetId, nextRoleIds, nextIsActive) {
  const [allUsers] = await conn.execute('SELECT id, is_active FROM admin_users ORDER BY id FOR UPDATE');
  const [superRoles] = await conn.execute(
    `SELECT ur.admin_user_id
     FROM admin_user_roles ur JOIN admin_roles r ON r.id = ur.role_id
     JOIN admin_users u ON u.id = ur.admin_user_id
     WHERE r.role_key = 'super_admin' AND u.is_active = 1`
  );
  const currentIds = new Set(superRoles.map((row) => Number(row.admin_user_id)));
  const targetRoles = new Set((nextRoleIds || []).map(Number));
  const [rootRoleRows] = await conn.execute(
    "SELECT id FROM admin_roles WHERE role_key = 'super_admin' LIMIT 1"
  );
  const rootRoleId = Number(rootRoleRows[0]?.id);
  const nextIsSuper = nextRoleIds
    ? targetRoles.has(rootRoleId)
    : currentIds.has(Number(targetId));
  const remains = allUsers.some((user) => {
    const id = Number(user.id);
    if (id === Number(targetId)) return Boolean(nextIsActive) && nextIsSuper;
    return Boolean(user.is_active) && currentIds.has(id);
  });
  if (!remains) {
    throw AppError.conflict('At least one active super administrator must remain', 'LAST_SUPER_ADMIN');
  }
}

export async function createAdminUser(payload, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const roleIds = [...new Set(payload.roleIds.map(Number))];
    const [roles] = await conn.execute(
      `SELECT id, role_key FROM admin_roles WHERE id IN (${roleIds.map(() => '?').join(',')})`,
      roleIds
    );
    ensureKnownRoleIds(roles, roleIds);
    const passwordHash = await bcrypt.hash(payload.password, 12);
    let insertResult;
    try {
      [insertResult] = await conn.execute(
        'INSERT INTO admin_users (full_name, email, password_hash, is_active) VALUES (?, ?, ?, ?)',
        [payload.fullName, payload.email.toLowerCase(), passwordHash, payload.isActive === false ? 0 : 1]
      );
    } catch (error) {
      if (error?.code === 'ER_DUP_ENTRY') {
        throw AppError.conflict('An administrator with this email already exists', 'EMAIL_EXISTS');
      }
      throw error;
    }
    const id = Number(insertResult.insertId);
    for (const roleId of roleIds) {
      await conn.execute('INSERT INTO admin_user_roles (admin_user_id, role_id) VALUES (?, ?)', [
        id,
        roleId,
      ]);
    }
    await recordAuditLog(conn, {
      adminUserId,
      action: 'admin_user.create',
      entityType: 'admin_users',
      entityId: id,
      details: { email: payload.email, roleIds },
      ipAddress,
    });
    return {
      id,
      fullName: payload.fullName,
      email: payload.email.toLowerCase(),
      isActive: payload.isActive !== false,
    };
  });
}

export async function updateAdminUser(id, payload, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const [users] = await conn.execute(
      'SELECT id, full_name, email, is_active FROM admin_users WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (!users.length) throw AppError.notFound('Administrator not found', 'ADMIN_NOT_FOUND');
    const current = users[0];
    if (Number(id) === Number(adminUserId) && payload.isActive === false) {
      throw AppError.conflict('You cannot disable your own administrator account', 'SELF_DISABLE');
    }

    let roles;
    if (payload.roleIds) {
      const placeholders = payload.roleIds.map(() => '?').join(',');
      [roles] = await conn.execute(
        `SELECT id, role_key FROM admin_roles WHERE id IN (${placeholders})`,
        payload.roleIds
      );
      ensureKnownRoleIds(roles, [...new Set(payload.roleIds.map(Number))]);
    }
    const nextIsActive = payload.isActive ?? Boolean(current.is_active);
    if (payload.roleIds || nextIsActive !== Boolean(current.is_active)) {
      await assertActiveSuperAdminRemains(conn, id, payload.roleIds, nextIsActive);
    }

    const nextEmail = payload.email === undefined ? current.email : payload.email.toLowerCase();
    const nextName = payload.fullName ?? current.full_name;
    const passwordHash = payload.password ? await bcrypt.hash(payload.password, 12) : null;
    try {
      await conn.execute(
        `UPDATE admin_users SET full_name = ?, email = ?, is_active = ?,
         password_hash = COALESCE(?, password_hash) WHERE id = ?`,
        [nextName, nextEmail, nextIsActive ? 1 : 0, passwordHash, id]
      );
    } catch (error) {
      if (error?.code === 'ER_DUP_ENTRY') {
        throw AppError.conflict('An administrator with this email already exists', 'EMAIL_EXISTS');
      }
      throw error;
    }

    if (payload.roleIds) {
      await conn.execute('DELETE FROM admin_user_roles WHERE admin_user_id = ?', [id]);
      for (const roleId of [...new Set(payload.roleIds.map(Number))]) {
        await conn.execute('INSERT INTO admin_user_roles (admin_user_id, role_id) VALUES (?, ?)', [
          id,
          roleId,
        ]);
      }
    }
    await recordAuditLog(conn, {
      adminUserId,
      action: 'admin_user.update',
      entityType: 'admin_users',
      entityId: id,
      details: { isActive: Boolean(nextIsActive), roleIds: payload.roleIds },
      ipAddress,
    });
    return { id: Number(id), fullName: nextName, email: nextEmail, isActive: Boolean(nextIsActive) };
  });
}

export async function createAdminRole(payload, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const permissionIds = [...new Set(payload.permissionIds.map(Number))];
    const [permissions] = permissionIds.length
      ? await conn.execute(
          `SELECT id FROM admin_permissions WHERE id IN (${permissionIds.map(() => '?').join(',')})`,
          permissionIds
        )
      : [[]];
    if (permissions.length !== permissionIds.length) {
      throw AppError.badRequest('One or more permission IDs do not exist', null, 'INVALID_PERMISSION');
    }
    let result;
    try {
      [result] = await conn.execute(
        'INSERT INTO admin_roles (role_key, role_name, description) VALUES (?, ?, ?)',
        [payload.key, payload.name, payload.description ?? null]
      );
    } catch (error) {
      if (error?.code === 'ER_DUP_ENTRY') {
        throw AppError.conflict('A role with this key already exists', 'ROLE_EXISTS');
      }
      throw error;
    }
    const roleId = Number(result.insertId);
    for (const permissionId of permissionIds) {
      await conn.execute('INSERT INTO admin_role_permissions (role_id, permission_id) VALUES (?, ?)', [
        roleId,
        permissionId,
      ]);
    }
    await recordAuditLog(conn, {
      adminUserId,
      action: 'admin_role.create',
      entityType: 'admin_roles',
      entityId: roleId,
      details: { key: payload.key, permissionIds },
      ipAddress,
    });
    return { id: roleId, key: payload.key, name: payload.name };
  });
}

export async function updateAdminRolePermissions(id, permissionIds, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const [roles] = await conn.execute('SELECT id, role_key FROM admin_roles WHERE id = ? FOR UPDATE', [
      id,
    ]);
    if (!roles.length) throw AppError.notFound('Role not found', 'ROLE_NOT_FOUND');
    if (roles[0].role_key === 'super_admin') {
      throw AppError.conflict('The super administrator role must retain full access', 'ROOT_ROLE_LOCKED');
    }
    const uniquePermissionIds = [...new Set(permissionIds.map(Number))];
    const [permissions] = uniquePermissionIds.length
      ? await conn.execute(
          `SELECT id FROM admin_permissions WHERE id IN (${uniquePermissionIds.map(() => '?').join(',')})`,
          uniquePermissionIds
        )
      : [[]];
    if (permissions.length !== uniquePermissionIds.length) {
      throw AppError.badRequest('One or more permission IDs do not exist', null, 'INVALID_PERMISSION');
    }
    await conn.execute('DELETE FROM admin_role_permissions WHERE role_id = ?', [id]);
    for (const permissionId of uniquePermissionIds) {
      await conn.execute('INSERT INTO admin_role_permissions (role_id, permission_id) VALUES (?, ?)', [
        id,
        permissionId,
      ]);
    }
    await recordAuditLog(conn, {
      adminUserId,
      action: 'admin_role.permissions_update',
      entityType: 'admin_roles',
      entityId: id,
      details: { permissionIds: uniquePermissionIds },
      ipAddress,
    });
    return { id: Number(id), permissionIds: uniquePermissionIds };
  });
}
