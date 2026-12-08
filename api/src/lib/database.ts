import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import type { Logger } from './logger.js';

export interface Database {
  prisma: PrismaClient;
  /** True when a trivial query succeeds. Used by the readiness endpoint. */
  check: () => Promise<boolean>;
  disconnect: () => Promise<void>;
}

export function createDatabase(logger: Logger, databaseUrl: string): Database {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

  return {
    prisma,
    async check() {
      try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
      } catch (error) {
        logger.warn({ err: error }, 'Database readiness check failed');
        return false;
      }
    },
    disconnect: () => prisma.$disconnect(),
  };
}
