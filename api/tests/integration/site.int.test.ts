import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  defaultSiteContent,
  sessionResponseSchema,
  siteContentResponseSchema,
  type SiteContent,
} from '../../src/contracts/index.js';
import {
  PORTAL_ORIGIN,
  TEST_PASSWORD,
  createTestContext,
  resetDatabase,
  seedTwoAcademies,
  signIn,
  type Seed,
  type TestContext,
} from './helpers.js';

const WELCOME_ORIGIN = 'http://localhost:5170';
const STUDENT_ORIGIN = 'http://localhost:5174';

let ctx: TestContext;
let seed: Seed;

beforeAll(() => {
  ctx = createTestContext({
    CORS_ORIGINS: `${WELCOME_ORIGIN},${PORTAL_ORIGIN},${STUDENT_ORIGIN},http://localhost:5175`,
  });
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  await ctx.prisma.siteContent.deleteMany();
  seed = await seedTwoAcademies(ctx.prisma);
});
afterAll(async () => {
  await ctx.close();
});

const edited = (): SiteContent => ({
  ...defaultSiteContent,
  hero: { ...defaultSiteContent.hero, title: 'A new headline' },
  theme: { ...defaultSiteContent.theme, primary: '#112233' },
});

describe('welcome website content', () => {
  it('is readable by anyone and starts as the defaults', async () => {
    const response = await request(ctx.app).get('/api/v1/site/content');
    expect(response.status).toBe(200);
    expect(siteContentResponseSchema.parse(response.body).data).toEqual(defaultSiteContent);
  });

  it('is saved by a platform administrator and then served to everyone', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const saved = await root.agent
      .put('/api/v1/site/content')
      .set('Origin', PORTAL_ORIGIN)
      .set('X-CSRF-Token', root.session.csrfToken)
      .send(edited());
    expect(saved.status).toBe(200);

    const response = await request(ctx.app).get('/api/v1/site/content');
    const content = siteContentResponseSchema.parse(response.body).data;
    expect(content.hero.title).toBe('A new headline');
    expect(content.theme.primary).toBe('#112233');

    const audit = await ctx.prisma.auditLog.findFirst({ where: { action: 'site.content_updated' } });
    expect(audit?.actorUserId).toBe(root.session.user.id);
  });

  it('cannot be saved by anyone else', async () => {
    const anonymous = await request(ctx.app)
      .put('/api/v1/site/content')
      .set('Origin', PORTAL_ORIGIN)
      .send(edited());
    expect(anonymous.status).toBe(401);

    for (const role of ['ACADEMY_ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] as const) {
      const user = await signIn(ctx.app, seed.north.members[role].email);
      const response = await user.agent
        .put('/api/v1/site/content')
        .set('Origin', PORTAL_ORIGIN)
        .set('X-CSRF-Token', user.session.csrfToken)
        .send(edited());
      expect(response.status, role).toBe(403);
    }
    expect(await ctx.prisma.siteContent.count()).toBe(0);
  });

  it('needs the CSRF token', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const response = await root.agent.put('/api/v1/site/content').set('Origin', PORTAL_ORIGIN).send(edited());
    expect(response.status).toBe(403);
  });

  it('refuses links that could run a script, and colours that are not colours', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const put = (content: SiteContent) =>
      root.agent
        .put('/api/v1/site/content')
        .set('Origin', PORTAL_ORIGIN)
        .set('X-CSRF-Token', root.session.csrfToken)
        .send(content);

    const script = edited();
    script.hero.primaryUrl = 'javascript:alert(1)';
    expect((await put(script)).status).toBe(400);

    const data = edited();
    data.brand.logoUrl = 'data:image/svg+xml,<svg onload=alert(1)>';
    expect((await put(data)).status).toBe(400);

    const colour = edited();
    colour.theme.primary = 'red; background: url(//example.org)';
    expect((await put(colour)).status).toBe(400);

    const sections = edited();
    sections.sections = sections.sections.slice(1);
    expect((await put(sections)).status).toBe(400);

    expect(await ctx.prisma.siteContent.count()).toBe(0);
  });
});

describe('signing in from the welcome website', () => {
  const login = (email: string, portal?: string, password = TEST_PASSWORD) =>
    request(ctx.app).post('/api/v1/auth/login').set('Origin', WELCOME_ORIGIN).send({ email, password, portal });

  const cookieNames = (response: request.Response) =>
    ((response.headers['set-cookie'] as unknown as string[] | undefined) ?? []).map((c) => c.split('=')[0]);

  it("sets the student portal's cookie, which the student portal then accepts", async () => {
    const response = await login(seed.north.members.STUDENT.email, 'student');
    expect(response.status).toBe(200);
    expect(cookieNames(response)).toEqual(['lms_session_student']);
    const session = sessionResponseSchema.parse(response.body).data;
    expect(session.activeMembershipId).toBe(seed.north.members.STUDENT.membershipId);

    const cookie = (response.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const me = await request(ctx.app).get('/api/v1/auth/me').set('Origin', STUDENT_ORIGIN).set('Cookie', cookie);
    expect(me.status).toBe(200);

    // The same cookie means nothing to another portal.
    const other = await request(ctx.app).get('/api/v1/auth/me').set('Origin', PORTAL_ORIGIN).set('Cookie', cookie);
    expect(other.status).toBe(401);
  });

  it("sets the guardian portal's cookie for a guardian", async () => {
    const response = await login(seed.north.members.GUARDIAN.email, 'guardian');
    expect(response.status).toBe(200);
    expect(cookieNames(response)).toEqual(['lms_session_guardian']);
  });

  it('turns away an account of the wrong kind without starting a session', async () => {
    const asStudent = await login(seed.north.members.GUARDIAN.email, 'student');
    expect(asStudent.status).toBe(403);
    expect(cookieNames(asStudent)).toEqual([]);

    const teacher = await login(seed.north.members.TEACHER.email, 'guardian');
    expect(teacher.status).toBe(403);
    expect(await ctx.prisma.session.count()).toBe(0);
  });

  it('signs a teacher in with Teacher Login, to the administration portal', async () => {
    const response = await login(seed.north.members.TEACHER.email, 'admin');
    expect(response.status).toBe(200);
    expect(cookieNames(response)).toEqual(['lms_session_admin']);
  });

  it('refuses Teacher Login to a student, and needs a login to be chosen', async () => {
    const response = await login(seed.north.members.STUDENT.email, 'admin');
    expect(response.status).toBe(403);
    expect(response.body.error.message).toContain('not a teacher account');
    expect((await login(seed.north.members.STUDENT.email)).status).toBe(403);
    expect(await ctx.prisma.session.count()).toBe(0);
  });

  it('answers a wrong password the same way as everywhere else', async () => {
    const response = await login(seed.north.members.STUDENT.email, 'student', 'not the password');
    expect(response.status).toBe(401);
    expect(cookieNames(response)).toEqual([]);
  });
});
