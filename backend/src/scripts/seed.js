import { runSeeds } from '../database/migrator.js';
import { env } from '../config/env.js';

try {
  const result = await runSeeds();
  console.log(`Seeds complete on "${env.DB_NAME}":`, result);
  process.exit(0);
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exit(1);
}
