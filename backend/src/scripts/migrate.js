import { getMigrationStatus, runMigrations } from '../database/migrator.js';
import { env } from '../config/env.js';

const mode = process.argv[2] || 'up';

try {
  if (mode === 'status') {
    const status = await getMigrationStatus();
    console.log(`Database: ${env.DB_NAME} (${env.DB_HOST}:${env.DB_PORT})`);
    console.table(status);
    process.exit(0);
  }

  const result = await runMigrations();
  console.log(`Migrations complete on "${env.DB_NAME}":`, result);
  process.exit(0);
} catch (error) {
  console.error('Migration failed:', error.message);
  process.exit(1);
}
