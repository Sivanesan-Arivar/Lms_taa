/*
 * Creates the first system administrator and, with --demo, two demo academies with one user
 * of every role in each. Safe to run again: existing users and memberships are left as they are.
 *
 *   SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD   the system administrator (required)
 *   SEED_DEMO_PASSWORD                      password for every demo user (required with --demo)
 *
 * Passwords come only from the environment. Nothing is printed except email addresses.
 */
import type { PrismaClient } from '@prisma/client';
import { loadEnv } from '../config/env.js';
import { MEMBERSHIP_ROLES, emailSchema, newPasswordSchema } from '../contracts/index.js';
import { createDatabase } from '../lib/database.js';
import { createLogger } from '../lib/logger.js';
import { hashPassword } from '../lib/password.js';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const DEMO_ROLE_NAMES: Record<(typeof MEMBERSHIP_ROLES)[number], string> = {
  ACADEMY_ADMIN: 'Academy Admin',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
  GUARDIAN: 'Parent',
};

async function ensureUser(
  prisma: PrismaClient,
  email: string,
  fullName: string,
  passwordHash: string,
  isSystemAdmin = false,
) {
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, fullName, passwordHash, isSystemAdmin },
  });
}

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger(env);
  const database = createDatabase(logger, env.DATABASE_URL);
  const { prisma } = database;

  try {
    const adminEmail = emailSchema.parse(required('SEED_ADMIN_EMAIL'));
    const adminPassword = newPasswordSchema.parse(required('SEED_ADMIN_PASSWORD'));
    await ensureUser(prisma, adminEmail, 'System Administrator', await hashPassword(adminPassword), true);
    logger.info({ email: adminEmail }, 'System administrator ready');

    if (!process.argv.includes('--demo')) return;

    const demoHash = await hashPassword(newPasswordSchema.parse(required('SEED_DEMO_PASSWORD')));
    // The first academy is the real one being demonstrated; the second only shows that one
    // academy can never see another's data. Demo emails are <role>@<slug>.example.
    for (const [slug, name, short] of [
      ['thamarai', 'Thamarai Achievers Academy', 'TAA'],
      ['south', 'South Academy', 'South'],
    ] as const) {
      const academy = await prisma.academy.upsert({
        where: { slug },
        update: {},
        create: { slug, name },
      });
      for (const role of MEMBERSHIP_ROLES) {
        const label = role.toLowerCase().replace('_', '-');
        const email = `${label}@${slug}.example`;
        const user = await ensureUser(prisma, email, `${short} ${DEMO_ROLE_NAMES[role]}`, demoHash);
        await prisma.academyMembership.upsert({
          where: { academyId_userId_role: { academyId: academy.id, userId: user.id, role } },
          update: {},
          create: { academyId: academy.id, userId: user.id, role },
        });
        logger.info({ email, academy: slug, role }, 'Demo user ready');
      }
    }
  } finally {
    await database.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
