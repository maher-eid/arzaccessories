const LOCAL_DATABASE_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const NON_LOCAL_DATABASE_NAME = /(^|[_-])(test|testing|prod|production|live)([_-]|$)/i;

export function assertLocalDevelopmentTarget({ NODE_ENV, DB_HOST, DB_NAME }) {
  if (NODE_ENV !== 'development') {
    throw new Error('Super Admin bootstrap is allowed only when NODE_ENV=development.');
  }
  if (!LOCAL_DATABASE_HOSTS.has(String(DB_HOST).trim().toLowerCase())) {
    throw new Error('Super Admin bootstrap requires a loopback DB_HOST (localhost, 127.0.0.1, or ::1).');
  }
  if (NON_LOCAL_DATABASE_NAME.test(String(DB_NAME).trim())) {
    throw new Error('Super Admin bootstrap refuses test, production, or live database names.');
  }
}

export function validateBootstrapPassword(password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('Password must be at least 12 characters long.');
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    throw new Error('Password must contain uppercase, lowercase, and numeric characters.');
  }
}

export async function lockSuperAdminRole(conn) {
  const [roleRows] = await conn.execute(
    'SELECT id FROM admin_roles WHERE role_key = ? LIMIT 1 FOR UPDATE',
    ['super_admin']
  );
  if (roleRows.length === 0) {
    throw new Error('The super_admin role is missing. Run the local database migrations and seed first.');
  }

  const [existingAdmins] = await conn.execute(
    `SELECT admin_users.id
     FROM admin_users
     JOIN admin_user_roles ON admin_user_roles.admin_user_id = admin_users.id
     WHERE admin_user_roles.role_id = ?
     LIMIT 1`,
    [roleRows[0].id]
  );
  if (existingAdmins.length > 0) {
    throw new Error('A Super Admin already exists. Bootstrap is one-time and cannot be repeated.');
  }

  return Number(roleRows[0].id);
}
