import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  defaultSiteContent,
  sessionResponseSchema,
  siteContentResponseSchema,
  siteImageListResponseSchema,
  siteImageResponseSchema,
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

/** A deep copy, so a test that breaks one field never changes the shared defaults. */
const edited = (): SiteContent => {
  const content = structuredClone(defaultSiteContent);
  content.hero.title = 'A new headline';
  content.theme.primary = '#112233';
  return content;
};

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

  it('loads content saved before the About, Faculty, Gallery and search-engine parts existed', async () => {
    const { about: _about, faculty: _faculty, gallery: _gallery, seo: _seo, ...older } = edited();
    await ctx.prisma.siteContent.create({ data: { id: 'welcome', content: older } });
    const content = siteContentResponseSchema.parse((await request(ctx.app).get('/api/v1/site/content')).body).data;
    expect(content.hero.title).toBe('A new headline');
    expect(content.about).toEqual(defaultSiteContent.about);
    expect(content.seo.title).toBe(defaultSiteContent.seo.title);
  });

  it('saves faculty, gallery and search-engine details, and refuses unsafe picture addresses', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const put = (content: SiteContent) =>
      root.agent.put('/api/v1/site/content').set('Origin', PORTAL_ORIGIN).set('X-CSRF-Token', root.session.csrfToken).send(content);
    const pages = edited();
    pages.faculty = { ...pages.faculty, visible: true, items: [{ name: 'R. Kumar', subject: 'Physics', qualification: 'M.Sc., B.Ed.', experience: '12 years', photoUrl: '', bio: '' }] };
    pages.gallery = { ...pages.gallery, visible: true, items: [{ imageUrl: 'https://example.org/a.jpg', caption: 'Annual day', album: 'Events' }] };
    pages.seo = { ...pages.seo, siteUrl: 'https://www.example.org' };
    expect((await put(pages)).status).toBe(200);

    const unsafe = edited();
    unsafe.gallery.items = [{ imageUrl: 'javascript:alert(1)', caption: '', album: '' }];
    expect((await put(unsafe)).status).toBe(400);
    const badSite = edited();
    badSite.seo.siteUrl = 'https://example.org/path?x=1';
    expect((await put(badSite)).status).toBe(400);
  });
});

describe('pictures for the welcome website', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  const upload = (as: Awaited<ReturnType<typeof signIn>>, bytes = png, type = 'image/png') =>
    as.agent
      .post('/api/v1/site/images')
      .set('Origin', PORTAL_ORIGIN)
      .set('X-CSRF-Token', as.session.csrfToken)
      .set('Content-Type', type)
      .set('X-File-Name', encodeURIComponent('Annual day.png'))
      .send(bytes);

  beforeEach(async () => {
    await ctx.prisma.siteImage.deleteMany();
  });

  it('are uploaded by a platform administrator and served to anyone at their address', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const uploaded = await upload(root);
    expect(uploaded.status).toBe(201);
    const image = siteImageResponseSchema.parse(uploaded.body).data;
    expect(image).toMatchObject({ name: 'Annual day.png', mimeType: 'image/png', sizeBytes: png.length });
    expect(image.url).toMatch(new RegExp(`/api/v1/site/images/${image.id}$`));

    const served = await request(ctx.app).get(`/api/v1/site/images/${image.id}`);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/png');
    expect(served.headers['cache-control']).toContain('public');
    expect(served.headers['cross-origin-resource-policy']).toBe('cross-origin');

    const list = siteImageListResponseSchema.parse((await root.get('/site/images')).body);
    expect(list.data.map((item) => item.id)).toEqual([image.id]);

    expect((await root.del(`/site/images/${image.id}`)).status).toBe(204);
    expect((await request(ctx.app).get(`/api/v1/site/images/${image.id}`)).status).toBe(404);
  });

  it('cannot be uploaded, listed or deleted by anyone else, and must be a picture', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    expect((await upload(root, Buffer.from('<svg onload=alert(1)>'), 'image/svg+xml')).status).toBe(400);
    const id = (await upload(root)).body.data.id as string;
    for (const role of ['ACADEMY_ADMIN', 'TEACHER', 'STUDENT'] as const) {
      const user = await signIn(ctx.app, seed.north.members[role].email);
      expect((await upload(user)).status, role).toBe(403);
      expect((await user.get('/site/images')).status, role).toBe(403);
      expect((await user.del(`/site/images/${id}`)).status, role).toBe(403);
    }
    expect(await ctx.prisma.siteImage.count()).toBe(1);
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

  it('never signs staff in from the website: they use the staff portal directly', async () => {
    for (const role of ['TEACHER', 'ACADEMY_ADMIN', 'STUDENT'] as const) {
      const response = await login(seed.north.members[role].email, 'admin');
      expect(response.status).toBe(403);
      expect(response.body.error.message).toContain('staff portal');
      expect(cookieNames(response)).toEqual([]);
    }
    expect(await ctx.prisma.session.count()).toBe(0);
  });

  it('needs Student Login or Parent Login to be chosen', async () => {
    expect((await login(seed.north.members.STUDENT.email)).status).toBe(403);
    expect(await ctx.prisma.session.count()).toBe(0);
  });

  it('answers a wrong password the same way as everywhere else', async () => {
    const response = await login(seed.north.members.STUDENT.email, 'student', 'not the password');
    expect(response.status).toBe(401);
    expect(cookieNames(response)).toEqual([]);
  });
});
