import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const TEST_DB_NAME = process.env.TEST_DB_NAME || 'arz_accessories_v2_test';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

dotenv.config({ path: path.join(backendRoot, '.env') });

// Set the target before importing env.js through the migrator or app.
process.env.NODE_ENV = 'test';
process.env.DB_NAME = TEST_DB_NAME;

export async function ensureTestDatabase() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';

  const adminConn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    charset: 'utf8mb4',
  });

  try {
    await adminConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${TEST_DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await adminConn.end();
  }

  const { runMigrations, runSeeds } = await import('../../src/database/migrator.js');
  await runMigrations({ dbConfig: { host, port, user, password, database: TEST_DB_NAME } });
  await runSeeds({ dbConfig: { host, port, user, password, database: TEST_DB_NAME } });
}

export async function createTestAdmin(pool, { roleKey = 'super_admin', prefix = 'admin' } = {}) {
  const suffix = crypto.randomBytes(4).toString('hex');
  const email = `${prefix}.${suffix}@test.local`;
  const password = `Str0ng!${crypto.randomBytes(6).toString('hex')}`;
  const passwordHash = await bcrypt.hash(password, 10);

  const [roleRows] = await pool.execute('SELECT id FROM admin_roles WHERE role_key = ? LIMIT 1', [
    roleKey,
  ]);
  if (roleRows.length === 0) {
    throw new Error(`Missing test role: ${roleKey}`);
  }

  const [userRes] = await pool.execute(
    'INSERT INTO admin_users (full_name, email, password_hash, is_active) VALUES (?, ?, ?, 1)',
    [`Test ${roleKey}`, email, passwordHash]
  );
  const adminId = Number(userRes.insertId);
  await pool.execute('INSERT INTO admin_user_roles (admin_user_id, role_id) VALUES (?, ?)', [
    adminId,
    roleRows[0].id,
  ]);

  return { id: adminId, email, password, roleKey };
}

export function createMinimalPngBuffer() {
  // Valid 1x1 transparent PNG
  return Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
  );
}

export function createMinimalJpegBuffer() {
  // Valid JPEG header + minimal body matching FF D8 FF magic signature
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00,
    0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
  ]);
}
