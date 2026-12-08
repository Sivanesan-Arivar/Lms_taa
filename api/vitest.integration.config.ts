import { defineConfig } from 'vitest/config';

// `npm run test:integration`: runs against a real PostgreSQL database named by
// TEST_DATABASE_URL. The database is created and migrated by the global setup and
// emptied before every test, so never point this at a database that holds real data.
export default defineConfig({
  test: {
    include: ['tests/integration/**/*.int.test.ts'],
    globalSetup: ['tests/integration/global-setup.ts'],
    // All files share one database.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
