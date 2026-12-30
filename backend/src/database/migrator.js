import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const projectRoot = path.resolve(env.backendRoot, '..');
export const DEFAULT_MIGRATIONS_DIR = path.join(projectRoot, 'database', 'migrations');
export const DEFAULT_SEEDS_DIR = path.join(projectRoot, 'database', 'seeds');

const FORBIDDEN_DDL_PATTERN = /\b(DROP\s+TABLE|DROP\s+DATABASE|TRUNCATE\s+TABLE|TRUNCATE)\b/i;

function computeChecksum(content) {
  return crypto.createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex');
}

function extractVersion(filename) {
  const match = /^(\d+)_/.exec(filename);
  return match ? match[1] : filename;
}

function stripLeadingComments(sql) {
  return sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .trim();
}

/**
 * Creates a dedicated single connection (with multipleStatements enabled ONLY
 * for controlled migration/seed scripts, never for the runtime API pool).
 */
export async function createMigrationConnection(overrides = {}) {
  return mysql.createConnection({
    host: overrides.host ?? env.DB_HOST,
    port: overrides.port ?? env.DB_PORT,
    user: overrides.user ?? env.DB_USER,
    password: overrides.password ?? env.DB_PASSWORD,
    database: overrides.database ?? env.DB_NAME,
    charset: 'utf8mb4',
    timezone: '+00:00',
    multipleStatements: true,
    supportBigNumbers: true,
  });
}

export async function ensureMigrationsTable(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`version\` varchar(32) NOT NULL,
      \`filename\` varchar(255) NOT NULL,
      \`checksum\` char(64) NOT NULL,
      \`execution_time_ms\` int(10) unsigned NOT NULL DEFAULT 0,
      \`executed_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_schema_migrations_filename\` (\`filename\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

async function listSqlFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export async function getMigrationStatus({
  migrationsDir = DEFAULT_MIGRATIONS_DIR,
  dbConfig = {},
} = {}) {
  const connection = await createMigrationConnection(dbConfig);
  try {
    await ensureMigrationsTable(connection);
    const [appliedRows] = await connection.query(
      'SELECT version, filename, checksum, execution_time_ms, executed_at FROM `schema_migrations` ORDER BY `filename` ASC'
    );
    const appliedMap = new Map(appliedRows.map((row) => [row.filename, row]));
    const files = await listSqlFiles(migrationsDir);

    const status = [];
    for (const filename of files) {
      const content = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
      const checksum = computeChecksum(content);
      const record = appliedMap.get(filename);
      status.push({
        version: extractVersion(filename),
        filename,
        status: record ? 'applied' : 'pending',
        checksumMatches: record ? record.checksum === checksum : null,
        executedAt: record?.executed_at || null,
        executionTimeMs: record?.execution_time_ms ?? null,
      });
    }
    return status;
  } finally {
    await connection.end();
  }
}

export async function runMigrations({
  migrationsDir = DEFAULT_MIGRATIONS_DIR,
  dbConfig = {},
} = {}) {
  const connection = await createMigrationConnection(dbConfig);
  const executed = [];
  const skipped = [];

  try {
    await ensureMigrationsTable(connection);
    const [appliedRows] = await connection.query(
      'SELECT filename, checksum FROM `schema_migrations`'
    );
    const appliedMap = new Map(appliedRows.map((row) => [row.filename, row.checksum]));
    const files = await listSqlFiles(migrationsDir);

    for (const filename of files) {
      const filePath = path.join(migrationsDir, filename);
      const rawSql = await fs.readFile(filePath, 'utf8');
      const checksum = computeChecksum(rawSql);

      if (appliedMap.has(filename)) {
        const previousChecksum = appliedMap.get(filename);
        if (previousChecksum !== checksum) {
          throw new Error(
            `Checksum mismatch for already-executed migration "${filename}". Never edit applied migrations; create a new numbered migration instead.`
          );
        }
        skipped.push(filename);
        continue;
      }

      const executableSql = stripLeadingComments(rawSql);
      if (FORBIDDEN_DDL_PATTERN.test(executableSql)) {
        throw new Error(
          `Destructive DDL (DROP/TRUNCATE) detected in migration "${filename}". Refusing to execute.`
        );
      }

      const startedAt = Date.now();
      if (executableSql.length > 0) {
        await connection.query(rawSql);
      }
      const executionTimeMs = Date.now() - startedAt;

      await connection.execute(
        'INSERT INTO `schema_migrations` (`version`, `filename`, `checksum`, `execution_time_ms`) VALUES (?, ?, ?, ?)',
        [extractVersion(filename), filename, checksum, executionTimeMs]
      );

      executed.push({ filename, executionTimeMs });
      logger.info('Applied database migration', { filename, executionTimeMs });
    }

    return { executed, skipped };
  } finally {
    await connection.end();
  }
}

export async function runSeeds({
  seedsDir = DEFAULT_SEEDS_DIR,
  dbConfig = {},
} = {}) {
  const connection = await createMigrationConnection(dbConfig);
  const executed = [];

  try {
    const files = await listSqlFiles(seedsDir);
    for (const filename of files) {
      const filePath = path.join(seedsDir, filename);
      const rawSql = await fs.readFile(filePath, 'utf8');
      const executableSql = stripLeadingComments(rawSql);
      if (FORBIDDEN_DDL_PATTERN.test(executableSql)) {
        throw new Error(`Destructive DDL detected in seed "${filename}". Refusing to execute.`);
      }
      if (executableSql.length > 0) {
        await connection.query(rawSql);
      }
      executed.push(filename);
      logger.info('Executed seed file', { filename });
    }
    return { executed };
  } finally {
    await connection.end();
  }
}
