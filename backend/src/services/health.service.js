import { checkDatabaseHealth } from '../config/database.js';
import { env } from '../config/env.js';

/**
 * Returns non-sensitive runtime and database connectivity health details.
 */
export async function getSystemHealth() {
  const database = await checkDatabaseHealth();

  return {
    service: 'arz-accessories-api',
    version: '2.0.0',
    phase: 'phase-5-dynamic-storefront',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
  };
}
