import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      NODE_ENV: 'test',
      DB_NAME: 'arz_accessories_v2_test',
      TEST_DB_NAME: 'arz_accessories_v2_test',
    },
  },
});
