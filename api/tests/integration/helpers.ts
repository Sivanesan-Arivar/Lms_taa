import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import type { Express } from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import {
  MEMBERSHIP_ROLES,
  sessionResponseSchema,
  type MembershipRole,
  type Portal,
  type SessionInfo,
} from '../../src/contracts/index.js';
import { createDatabase } from '../../src/lib/database.js';
import type { MailMessage } from '../../src/lib/mailer.js';
import { hashPassword } from '../../src/lib/password.js';

/** Fixture password for the throwaway test database only. */
export const TEST_PASSWORD = 'test-only fixture password';
export const PORTAL_ORIGIN = 'http://localhost:5173';

export interface TestContext {
  app: Express;
  prisma: PrismaClient;
  mail: MailMessage[];
  close: () => Promise<void>;
}

export function createTestContext(overrides: Record<string, string> = {}): TestContext {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set');

  const logger = pino({ level: process.env.TEST_LOG_LEVEL ?? 'silent' });
  const database = createDatabase(logger, url);
  const env = loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: url,
    CORS_ORIGINS: `${PORTAL_ORIGIN},http://localhost:5174,http://localhost:5175`,
    // High enough that only the rate-limit test, which lowers it, is ever limited.
    LOGIN_RATE_LIMIT_MAX: '1000',
    API_RATE_LIMIT_PER_MINUTE: '100000',
    // Tests send the admission form at once; the spam tests set their own minimum.
    ADMISSION_MIN_FILL_SECONDS: '0',
    UPLOAD_DIR: path.join(tmpdir(), 'lms-test-uploads'),
    ...overrides,
  });
  const mail: MailMessage[] = [];
  const app = createApp({
    env,
    logger,
    checkDatabase: database.check,
    prisma: database.prisma,
    mailer: {
      async send(message) {
        mail.push(message);
      },
    },
  });
  return { app, prisma: database.prisma, mail, close: database.disconnect };
}

export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE audit_logs, password_reset_tokens, sessions, academy_memberships, users, academies CASCADE',
  );
}

export interface SeededAcademy {
  id: string;
  slug: string;
  /** Membership id and email for each role. */
  members: Record<MembershipRole, { membershipId: string; userId: string; email: string }>;
}

export interface Seed {
  north: SeededAcademy;
  south: SeededAcademy;
  systemAdminEmail: string;
}

let passwordHash: Promise<string> | undefined;

export async function createUser(
  prisma: PrismaClient,
  email: string,
  options: { isSystemAdmin?: boolean } = {},
) {
  passwordHash ??= hashPassword(TEST_PASSWORD);
  return prisma.user.create({
    data: {
      email,
      fullName: email.split('@')[0] ?? email,
      passwordHash: await passwordHash,
      isSystemAdmin: options.isSystemAdmin ?? false,
    },
  });
}

async function seedAcademy(prisma: PrismaClient, slug: string): Promise<SeededAcademy> {
  const academy = await prisma.academy.create({ data: { name: `${slug} academy`, slug } });
  const members = {} as SeededAcademy['members'];
  for (const role of MEMBERSHIP_ROLES) {
    const email = `${role.toLowerCase().replace('_', '-')}@${slug}.example`;
    const user = await createUser(prisma, email);
    const membership = await prisma.academyMembership.create({
      data: { academyId: academy.id, userId: user.id, role },
    });
    members[role] = { membershipId: membership.id, userId: user.id, email };
  }
  return { id: academy.id, slug, members };
}

/** Two academies with one user of every role in each, plus a system administrator. */
export async function seedTwoAcademies(prisma: PrismaClient): Promise<Seed> {
  const north = await seedAcademy(prisma, 'north');
  const south = await seedAcademy(prisma, 'south');
  const systemAdminEmail = 'root@platform.example';
  await createUser(prisma, systemAdminEmail, { isSystemAdmin: true });
  return { north, south, systemAdminEmail };
}

export interface SignedIn {
  session: SessionInfo;
  get: (path: string) => request.Test;
  post: (path: string, body?: object) => request.Test;
  patch: (path: string, body?: object) => request.Test;
  del: (path: string) => request.Test;
  /** The raw agent, for requests that deliberately omit the CSRF token. */
  agent: ReturnType<typeof request.agent>;
}

/** A fresh admission form token, as the website gets it with the form. */
export async function admissionFormToken(app: Express): Promise<string> {
  const response = await request(app).get('/api/v1/admissions/form');
  return (response.body as { data: { formToken: string } }).data.formToken;
}

/** Signs in the way a portal does: cookie jar, Origin header and CSRF token. */
export async function signIn(
  app: Express,
  email: string,
  options: { portal?: Portal; password?: string } = {},
): Promise<SignedIn> {
  const agent = request.agent(app);
  const response = await agent
    .post('/api/v1/auth/login')
    .set('Origin', PORTAL_ORIGIN)
    .send({ email, password: options.password ?? TEST_PASSWORD, portal: options.portal });
  if (response.status !== 200) {
    throw new Error(`Sign-in as ${email} failed with status ${response.status}`);
  }
  const session = sessionResponseSchema.parse(response.body).data;
  const unsafe = (test: request.Test, body?: object) =>
    test.set('Origin', PORTAL_ORIGIN).set('X-CSRF-Token', session.csrfToken).send(body ?? {});

  return {
    session,
    agent,
    get: (path) => agent.get(`/api/v1${path}`),
    post: (path, body) => unsafe(agent.post(`/api/v1${path}`), body),
    patch: (path, body) => unsafe(agent.patch(`/api/v1${path}`), body),
    del: (path) => unsafe(agent.delete(`/api/v1${path}`)),
  };
}

/** Teachers reach only the classes they are assigned to: makes the academy's seeded teacher a teacher of these. */
export async function assignTeacher(admin: SignedIn, academy: SeededAcademy, ...classIds: string[]): Promise<void> {
  for (const classId of classIds) {
    const response = await admin.post(`/classes/${classId}/teachers`, { membershipId: academy.members.TEACHER.membershipId });
    if (response.status !== 201) throw new Error(`Assigning the teacher to a class failed with status ${response.status}`);
  }
}
