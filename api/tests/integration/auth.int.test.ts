import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiErrorSchema, sessionResponseSchema } from '../../src/contracts/index.js';
import { hashToken } from '../../src/lib/tokens.js';
import {
  PORTAL_ORIGIN,
  TEST_PASSWORD,
  createTestContext,
  createUser,
  resetDatabase,
  seedTwoAcademies,
  signIn,
  type Seed,
} from './helpers.js';

const ctx = createTestContext();
let seed: Seed;

beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  ctx.mail.length = 0;
  seed = await seedTwoAcademies(ctx.prisma);
});
afterAll(() => ctx.close());

const login = (email: string, password: string) =>
  request(ctx.app).post('/api/v1/auth/login').set('Origin', PORTAL_ORIGIN).send({ email, password });

function sessionCookie(response: request.Response): string {
  const cookies = response.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = cookies?.find((value) => value.startsWith('lms_session_admin='));
  if (!cookie) throw new Error('No session cookie was set');
  return cookie;
}

describe('sign-in', () => {
  it('sets an HttpOnly SameSite=Lax cookie and returns the session without secrets', async () => {
    const email = seed.north.members.STUDENT.email;
    const response = await login(email, TEST_PASSWORD);

    expect(response.status).toBe(200);
    const cookie = sessionCookie(response);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const { data } = sessionResponseSchema.parse(response.body);
    expect(data.user.email).toBe(email);
    expect(data.memberships).toHaveLength(1);
    expect(data.activeMembershipId).toBe(seed.north.members.STUDENT.membershipId);
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|argon2/);
  });

  it('accepts the email in any letter case', async () => {
    const response = await login(seed.north.members.STUDENT.email.toUpperCase(), TEST_PASSWORD);
    expect(response.status).toBe(200);
  });

  it('stores only a hash of the session token', async () => {
    const response = await login(seed.north.members.STUDENT.email, TEST_PASSWORD);
    const token = decodeURIComponent(sessionCookie(response).split(';')[0]!.split('=')[1]!);

    const sessions = await ctx.prisma.session.findMany();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.tokenHash).toBe(hashToken(token));
    expect(sessions[0]!.tokenHash).not.toBe(token);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await login(seed.north.members.STUDENT.email, 'not the password');
    const unknown = await login('nobody@north.example', 'not the password');

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('refuses a disabled account and ends its existing sessions', async () => {
    const member = seed.north.members.TEACHER;
    const teacher = await signIn(ctx.app, member.email);
    await ctx.prisma.user.update({ where: { id: member.userId }, data: { status: 'DISABLED' } });

    expect((await teacher.get('/auth/me')).status).toBe(401);
    expect((await login(member.email, TEST_PASSWORD)).status).toBe(401);
  });

  it('starts in the membership that matches the portal', async () => {
    // One person: teacher in north, guardian in south.
    const person = await createUser(ctx.prisma, 'two-roles@north.example');
    await ctx.prisma.academyMembership.create({
      data: { academyId: seed.north.id, userId: person.id, role: 'TEACHER' },
    });
    const guardian = await ctx.prisma.academyMembership.create({
      data: { academyId: seed.south.id, userId: person.id, role: 'GUARDIAN' },
    });

    const signedIn = await signIn(ctx.app, person.email, { portal: 'guardian' });
    expect(signedIn.session.memberships).toHaveLength(2);
    expect(signedIn.session.activeMembershipId).toBe(guardian.id);
  });

  it('limits repeated failures per account', async () => {
    const limited = createTestContext({ LOGIN_RATE_LIMIT_MAX: '3' });
    try {
      const attempt = () =>
        request(limited.app)
          .post('/api/v1/auth/login')
          .set('Origin', PORTAL_ORIGIN)
          .send({ email: seed.north.members.STUDENT.email, password: 'not the password' });

      for (let i = 0; i < 3; i += 1) expect((await attempt()).status).toBe(401);
      const blocked = await attempt();
      expect(blocked.status).toBe(429);
      expect(apiErrorSchema.parse(blocked.body).error.code).toBe('RATE_LIMITED');
    } finally {
      await limited.close();
    }
  });

  it('caps the requests of one session without touching another or the health check', async () => {
    const limited = createTestContext({ API_RATE_LIMIT_PER_MINUTE: '5' });
    try {
      // Signing in is counted against the address; everything after it against the session.
      const busy = await signIn(limited.app, seed.north.members.TEACHER.email);
      for (let i = 0; i < 5; i += 1) expect((await busy.get('/auth/me')).status).toBe(200);
      const blocked = await busy.get('/auth/me');
      expect(blocked.status).toBe(429);
      expect(apiErrorSchema.parse(blocked.body).error.code).toBe('RATE_LIMITED');

      const other = await signIn(limited.app, seed.north.members.STUDENT.email);
      expect((await other.get('/auth/me')).status).toBe(200);
      for (let i = 0; i < 8; i += 1) expect((await request(limited.app).get('/api/v1/health')).status).toBe(200);
    } finally {
      await limited.close();
    }
  });
});

describe('session', () => {
  it('rejects requests without a session', async () => {
    const response = await request(ctx.app).get('/api/v1/auth/me');
    expect(response.status).toBe(401);
    expect(apiErrorSchema.parse(response.body).error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a made-up session cookie', async () => {
    const response = await request(ctx.app)
      .get('/api/v1/auth/me')
      .set('Cookie', 'lms_session=made-up-value');
    expect(response.status).toBe(401);
  });

  it('keeps a separate session for each portal in the same browser', async () => {
    const agent = request.agent(ctx.app);
    const STUDENT_ORIGIN = 'http://localhost:5174';
    const asAdmin = await agent
      .post('/api/v1/auth/login')
      .set('Origin', PORTAL_ORIGIN)
      .send({ email: seed.north.members.ACADEMY_ADMIN.email, password: TEST_PASSWORD, portal: 'admin' });
    const asStudent = await agent
      .post('/api/v1/auth/login')
      .set('Origin', STUDENT_ORIGIN)
      .send({ email: seed.north.members.STUDENT.email, password: TEST_PASSWORD, portal: 'student' });
    expect([asAdmin.status, asStudent.status]).toEqual([200, 200]);

    // Signing in to the student portal did not replace the administration session.
    const adminMe = await agent.get('/api/v1/auth/me').set('Origin', PORTAL_ORIGIN);
    const studentMe = await agent.get('/api/v1/auth/me').set('Origin', STUDENT_ORIGIN);
    expect(adminMe.body.data.user.email).toBe(seed.north.members.ACADEMY_ADMIN.email);
    expect(studentMe.body.data.user.email).toBe(seed.north.members.STUDENT.email);

    // The student portal's cookie is never read for a request from the administration portal.
    await agent
      .post('/api/v1/auth/logout')
      .set('Origin', PORTAL_ORIGIN)
      .set('X-CSRF-Token', adminMe.body.data.csrfToken)
      .send({});
    expect((await agent.get('/api/v1/auth/me').set('Origin', PORTAL_ORIGIN)).status).toBe(401);
    expect((await agent.get('/api/v1/auth/me').set('Origin', STUDENT_ORIGIN)).status).toBe(200);
    expect((await agent.get('/api/v1/members').set('Origin', STUDENT_ORIGIN)).status).toBe(403);
  });

  it('ends on sign-out', async () => {
    const user = await signIn(ctx.app, seed.north.members.STUDENT.email);
    expect((await user.get('/auth/me')).status).toBe(200);

    expect((await user.post('/auth/logout')).status).toBe(204);
    expect((await user.get('/auth/me')).status).toBe(401);
    expect(await ctx.prisma.session.count()).toBe(0);
  });

  it('expires after 30 idle minutes', async () => {
    const user = await signIn(ctx.app, seed.north.members.STUDENT.email);
    await ctx.prisma.session.updateMany({ data: { lastSeenAt: new Date(Date.now() - 31 * 60_000) } });

    expect((await user.get('/auth/me')).status).toBe(401);
    expect(await ctx.prisma.session.count()).toBe(0);
  });

  it('expires at the absolute limit even when active', async () => {
    const user = await signIn(ctx.app, seed.north.members.STUDENT.email);
    await ctx.prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect((await user.get('/auth/me')).status).toBe(401);
  });
});

describe('CSRF protection', () => {
  it('rejects a state-changing request without the CSRF token', async () => {
    const user = await signIn(ctx.app, seed.north.members.STUDENT.email);
    const response = await user.agent.post('/api/v1/auth/logout').set('Origin', PORTAL_ORIGIN);

    expect(response.status).toBe(403);
    expect((await user.get('/auth/me')).status).toBe(200);
  });

  it('rejects a state-changing request with another session\'s token', async () => {
    const user = await signIn(ctx.app, seed.north.members.STUDENT.email);
    const other = await signIn(ctx.app, seed.south.members.STUDENT.email);
    const response = await user.agent
      .post('/api/v1/auth/logout')
      .set('Origin', PORTAL_ORIGIN)
      .set('X-CSRF-Token', other.session.csrfToken);

    expect(response.status).toBe(403);
  });

  it('rejects a state-changing request from an origin that is not a portal', async () => {
    const user = await signIn(ctx.app, seed.north.members.STUDENT.email);
    const response = await user.agent
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://evil.example')
      .set('X-CSRF-Token', user.session.csrfToken);

    expect(response.status).toBe(403);
    expect((await user.get('/auth/me')).status).toBe(200);
  });

  it('rejects sign-in from an origin that is not a portal', async () => {
    const response = await request(ctx.app)
      .post('/api/v1/auth/login')
      .set('Origin', 'http://evil.example')
      .send({ email: seed.north.members.STUDENT.email, password: TEST_PASSWORD });
    expect(response.status).toBe(403);
  });
});

describe('passwords', () => {
  const NEW_PASSWORD = 'a brand new fixture password';

  it('changes the password and signs out every other browser', async () => {
    const email = seed.north.members.STUDENT.email;
    const here = await signIn(ctx.app, email);
    const elsewhere = await signIn(ctx.app, email);

    const wrong = await here.post('/auth/password/change', {
      currentPassword: 'not the password',
      newPassword: NEW_PASSWORD,
    });
    expect(wrong.status).toBe(400);

    const changed = await here.post('/auth/password/change', {
      currentPassword: TEST_PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(changed.status).toBe(200);
    expect((await here.get('/auth/me')).status).toBe(200);
    expect((await elsewhere.get('/auth/me')).status).toBe(401);
    expect((await login(email, TEST_PASSWORD)).status).toBe(401);
    expect((await login(email, NEW_PASSWORD)).status).toBe(200);
  });

  it('rejects a new password that is too short', async () => {
    const user = await signIn(ctx.app, seed.north.members.STUDENT.email);
    const response = await user.post('/auth/password/change', {
      currentPassword: TEST_PASSWORD,
      newPassword: 'short',
    });
    expect(response.status).toBe(400);
    expect(apiErrorSchema.parse(response.body).error.code).toBe('VALIDATION_ERROR');
  });

  const forgot = (email: string) =>
    request(ctx.app)
      .post('/api/v1/auth/password/forgot')
      .set('Origin', PORTAL_ORIGIN)
      .send({ email, portal: 'student' });
  const reset = (token: string, newPassword = NEW_PASSWORD) =>
    request(ctx.app)
      .post('/api/v1/auth/password/reset')
      .set('Origin', PORTAL_ORIGIN)
      .send({ token, newPassword });

  async function requestResetToken(email: string): Promise<string> {
    await forgot(email);
    await vi.waitFor(() => expect(ctx.mail).toHaveLength(1));
    const token = /reset-password\?token=([\w-]+)/.exec(ctx.mail[0]!.text)?.[1];
    if (!token) throw new Error('No reset link in the email');
    return token;
  }

  it('answers identically whether or not the email has an account', async () => {
    const known = await forgot(seed.north.members.STUDENT.email);
    const unknown = await forgot('nobody@north.example');

    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(known.body).toEqual(unknown.body);
    await vi.waitFor(() => expect(ctx.mail).toHaveLength(1));
    expect(ctx.mail[0]!.to).toBe(seed.north.members.STUDENT.email);
  });

  it('resets the password with a single-use link to the configured portal', async () => {
    const email = seed.north.members.STUDENT.email;
    const existing = await signIn(ctx.app, email);
    const token = await requestResetToken(email);

    expect(ctx.mail[0]!.text).toContain('http://localhost:5174/reset-password?token=');
    const stored = await ctx.prisma.passwordResetToken.findMany();
    expect(stored[0]!.tokenHash).toBe(hashToken(token));

    expect((await reset(token)).status).toBe(200);
    expect((await existing.get('/auth/me')).status).toBe(401);
    expect((await login(email, TEST_PASSWORD)).status).toBe(401);
    expect((await login(email, NEW_PASSWORD)).status).toBe(200);

    expect((await reset(token, 'yet another fixture password')).status).toBe(400);
    expect((await login(email, NEW_PASSWORD)).status).toBe(200);
  });

  it('rejects an expired or made-up reset link', async () => {
    const email = seed.north.members.STUDENT.email;
    const token = await requestResetToken(email);
    await ctx.prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect((await reset(token)).status).toBe(400);
    expect((await reset('x'.repeat(43))).status).toBe(400);
    expect((await login(email, TEST_PASSWORD)).status).toBe(200);
  });
});
