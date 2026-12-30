import mysql from 'mysql2/promise';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let pool = null;

/**
 * Returns the singleton mysql2/promise connection pool.
 */
export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      database: env.DB_NAME,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      connectionLimit: env.DB_CONNECTION_LIMIT,
      waitForConnections: true,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      charset: 'utf8mb4',
      timezone: '+00:00',
      supportBigNumbers: true,
    });
  }
  return pool;
}

/**
 * Executes a parameterized prepared SQL statement.
 */
export async function execute(sql, params = []) {
  const activePool = getPool();
  const [rows] = await activePool.execute(sql, params);
  return rows;
}

/**
 * Executes a parameterized SQL query (supports dynamic IN lists when required).
 */
export async function query(sql, params = []) {
  const activePool = getPool();
  const [rows] = await activePool.query(sql, params);
  return rows;
}

/**
 * Runs an atomic database transaction with automatic commit/rollback.
 */
export async function withTransaction(work) {
  const activePool = getPool();
  const connection = await activePool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      logger.error('Transaction rollback failed', { error: rollbackError });
    }
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Non-destructive connectivity check (never logs or exposes DB credentials).
 */
export async function checkDatabaseHealth() {
  const startedAt = Date.now();
  let connection;
  try {
    const activePool = getPool();
    connection = await activePool.getConnection();
    await connection.ping();
    return {
      status: 'connected',
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      status: 'disconnected',
      latencyMs: Date.now() - startedAt,
      errorCode: error?.code || 'DB_UNAVAILABLE',
    };
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * Gracefully closes the MySQL connection pool during process shutdown.
 */
export async function closePool() {
  if (pool) {
    const currentPool = pool;
    pool = null;
    await currentPool.end();
    logger.info('MySQL connection pool closed');
  }
}
