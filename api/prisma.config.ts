import { defineConfig } from 'prisma/config';

// Read by the Prisma command-line tool (generate, migrate). The connection string comes from
// the environment only. `prisma generate` does not connect, so a placeholder is enough there.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
  },
});
