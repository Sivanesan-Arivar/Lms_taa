import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  admissionDetailResponseSchema,
  DEFAULT_ADMISSION_FORM,
  admissionFormInfoResponseSchema,
  admissionListResponseSchema,
  myApplicationListResponseSchema,
  sessionResponseSchema,
  type AdmissionApplyRequest,
} from '../../src/contracts/index.js';
import {
  admissionFormToken,
  PORTAL_ORIGIN,
  createTestContext,
  resetDatabase,
  seedTwoAcademies,
  signIn,
  type Seed,
  type SignedIn,
  type TestContext,
} from './helpers.js';

const WELCOME_ORIGIN = 'http://localhost:5170';
const GUARDIAN_ORIGIN = 'http://localhost:5175';
const STUDENT_ORIGIN = 'http://localhost:5174';
const ORIGINS = `${WELCOME_ORIGIN},${PORTAL_ORIGIN},${STUDENT_ORIGIN},${GUARDIAN_ORIGIN}`;
const PARENT_PASSWORD = 'a parent password for the test';

let ctx: TestContext;
let closed: TestContext;
let seed: Seed;
let admin: SignedIn;

const application = (overrides: Partial<AdmissionApplyRequest> = {}): AdmissionApplyRequest => ({
  studentName: 'Kavya R',
  dateOfBirth: '2010-04-12',
  grade: 'Class 11',
  programme: 'NEET',
  currentSchool: 'Town Higher Secondary School',
  parentName: 'Ravi K',
  email: 'ravi.parent@example.org',
  phone: '98765 43210',
  password: PARENT_PASSWORD,
  message: 'Weekend batch preferred.',
  consent: true,
  ...overrides,
});

/** Sends an application the way the website does: with a fresh form token unless the body sets one. */
const apply = async (body: object, app = ctx.app) =>
  request(app)
    .post('/api/v1/admissions/apply')
    .set('Origin', WELCOME_ORIGIN)
    .send({ formToken: await admissionFormToken(app), ...body });

async function applied(overrides: Partial<AdmissionApplyRequest> = {}): Promise<string> {
  const response = await apply(application(overrides));
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}

beforeAll(() => {
  ctx = createTestContext({ CORS_ORIGINS: ORIGINS, ADMISSIONS_ACADEMY_SLUG: 'north' });
  closed = createTestContext({ CORS_ORIGINS: ORIGINS });
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
});
afterAll(async () => {
  await ctx.close();
  await closed.close();
});

describe('spam protection', () => {
  it('refuses an application without a genuine, unexpired form token, creating nothing', async () => {
    const token = await admissionFormToken(ctx.app);
    const [issuedAt, signature] = token.split('.');
    for (const formToken of [undefined, '', 'nonsense', `${issuedAt}.forged`, `${Number(issuedAt) - 25 * 3_600_000}.${signature}`]) {
      const body = { ...application(), formToken };
      const response = await request(ctx.app).post('/api/v1/admissions/apply').set('Origin', WELCOME_ORIGIN).send(body);
      expect(response.status).toBe(400);
    }
    expect(await ctx.prisma.user.count({ where: { email: 'ravi.parent@example.org' } })).toBe(0);
  });

  it('refuses a form sent faster than a person could fill it in', async () => {
    const quick = createTestContext({ CORS_ORIGINS: ORIGINS, ADMISSIONS_ACADEMY_SLUG: 'north', ADMISSION_MIN_FILL_SECONDS: '60' });
    try {
      const response = await apply(application(), quick.app);
      expect(response.status).toBe(400);
      expect(response.body.error.message).toContain('very quick');
      expect(await ctx.prisma.admissionApplication.count()).toBe(0);
    } finally {
      await quick.close();
    }
  });

  it('answers a filled-in trap field as if it worked, and keeps nothing', async () => {
    const response = await apply({ ...application(), website: 'http://spam.example' });
    expect(response.status).toBe(201);
    expect(await ctx.prisma.admissionApplication.count()).toBe(0);
    expect(await ctx.prisma.user.count({ where: { email: 'ravi.parent@example.org' } })).toBe(0);
  });
});

describe('applying on the website', () => {
  it('says whether applications are open, and for which academy', async () => {
    const open = await request(ctx.app).get('/api/v1/admissions/form');
    expect(admissionFormInfoResponseSchema.parse(open.body).data).toEqual({
      open: true,
      academyName: 'north academy',
      form: DEFAULT_ADMISSION_FORM,
      formToken: expect.any(String),
    });

    const shut = await request(closed.app).get('/api/v1/admissions/form');
    expect(admissionFormInfoResponseSchema.parse(shut.body).data).toEqual({
      open: false,
      academyName: null,
      form: null,
      formToken: expect.any(String),
    });
    expect((await apply(application(), closed.app)).status).toBe(404);
  });

  it("creates the application and the parent's account, which can sign in to the guardian portal", async () => {
    const id = await applied();

    const row = await ctx.prisma.admissionApplication.findUniqueOrThrow({ where: { id } });
    expect(row.academyId).toBe(seed.north.id);
    expect(row.status).toBe('NEW');

    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .set('Origin', WELCOME_ORIGIN)
      .send({ email: 'ravi.parent@example.org', password: PARENT_PASSWORD, portal: 'guardian' });
    expect(login.status).toBe(200);
    const session = sessionResponseSchema.parse(login.body).data;
    expect(session.memberships).toEqual([
      expect.objectContaining({ academyId: seed.north.id, role: 'GUARDIAN' }),
    ]);

    const cookie = (login.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const mine = await request(ctx.app)
      .get('/api/v1/guardian/applications')
      .set('Origin', GUARDIAN_ORIGIN)
      .set('Cookie', cookie);
    const list = myApplicationListResponseSchema.parse(mine.body).data;
    expect(list).toEqual([expect.objectContaining({ id, studentName: 'Kavya R', status: 'NEW' })]);
    // The academy's notes are never part of what the parent sees.
    expect(JSON.stringify(mine.body)).not.toContain('Application received');
  });

  it('refuses an email that already has an account, creating nothing', async () => {
    const response = await apply(application({ email: seed.north.members.TEACHER.email }));
    expect(response.status).toBe(409);
    expect(await ctx.prisma.admissionApplication.count()).toBe(0);
  });

  it('checks the form: consent, password, grade and phone', async () => {
    expect((await apply({ ...application(), consent: false })).status).toBe(400);
    expect((await apply(application({ password: 'short' }))).status).toBe(400);
    expect((await apply({ ...application(), grade: 'Class 99' })).status).toBe(400);
    expect((await apply(application({ phone: 'call me' }))).status).toBe(400);
    expect(await ctx.prisma.user.count({ where: { email: 'ravi.parent@example.org' } })).toBe(0);
  });

  it('cannot be pointed at another academy from the request', async () => {
    const id = await applied();
    await apply({ ...application({ email: 'other@example.org' }), academyId: seed.south.id });
    const rows = await ctx.prisma.admissionApplication.findMany();
    expect(rows.every((row) => row.academyId === seed.north.id)).toBe(true);
    expect(rows.map((row) => row.id)).toContain(id);
  });
});

describe('admissions CRM', () => {
  it('lists applications with a count per stage, and finds them by name, email or phone', async () => {
    await applied();
    await applied({ email: 'second@example.org', studentName: 'Arun S', phone: '91234 56789' });

    const all = admissionListResponseSchema.parse((await admin.get('/admissions')).body);
    expect(all.meta.total).toBe(2);
    expect(all.counts.NEW).toBe(2);
    expect(all.counts.ADMITTED).toBe(0);

    const found = admissionListResponseSchema.parse((await admin.get('/admissions?q=arun')).body);
    expect(found.data.map((row) => row.studentName)).toEqual(['Arun S']);
    expect(admissionListResponseSchema.parse((await admin.get('/admissions?q=91234')).body).data).toHaveLength(1);
  });

  it('moves an application through stages, keeps a history, and records follow-ups and notes', async () => {
    const id = await applied();

    const moved = await admin.patch(`/admissions/${id}`, { status: 'CONTACTED', nextFollowUpOn: '2026-12-20' });
    expect(moved.status).toBe(200);
    const detail = admissionDetailResponseSchema.parse(moved.body).data;
    expect(detail.status).toBe('CONTACTED');
    expect(detail.nextFollowUpOn).toBe('2026-12-20');
    expect(detail.notes[0]).toMatchObject({ kind: 'STATUS', text: 'Moved from New to Contacted.' });

    const noted = await admin.post(`/admissions/${id}/notes`, { text: 'Called; visiting on Saturday.' });
    expect(noted.status).toBe(201);
    expect(admissionDetailResponseSchema.parse(noted.body).data.notes[0]).toMatchObject({
      kind: 'NOTE',
      text: 'Called; visiting on Saturday.',
    });

    // Admitted is reached only by admitting.
    expect((await admin.patch(`/admissions/${id}`, { status: 'ADMITTED' })).status).toBe(400);
  });

  it('admits: creates the student, links them to the parent, places them in a class', async () => {
    const id = await applied();
    const year = await ctx.prisma.academicYear.create({
      data: { academyId: seed.north.id, name: '2026/27', startsOn: new Date('2026-06-01'), endsOn: new Date('2027-04-30') },
    });
    const group = await ctx.prisma.classGroup.create({
      data: { academyId: seed.north.id, academicYearId: year.id, name: 'NEET 2027 A' },
    });

    const admitted = await admin.post(`/admissions/${id}/admit`, {
      studentName: 'Kavya R',
      email: 'kavya.student@example.org',
      password: 'a student password for the test',
      classId: group.id,
    });
    expect(admitted.status).toBe(200);
    const detail = admissionDetailResponseSchema.parse(admitted.body).data;
    expect(detail.status).toBe('ADMITTED');
    expect(detail.student).toMatchObject({ fullName: 'Kavya R', email: 'kavya.student@example.org' });

    const studentId = detail.student!.membershipId;
    const link = await ctx.prisma.guardianLink.findFirstOrThrow({ where: { studentMembershipId: studentId } });
    const application = await ctx.prisma.admissionApplication.findUniqueOrThrow({ where: { id } });
    expect(link.guardianMembershipId).toBe(application.guardianMembershipId);
    expect(await ctx.prisma.classStudent.count({ where: { classGroupId: group.id, studentMembershipId: studentId } })).toBe(1);

    // The student can sign in with Student Login straight away.
    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .set('Origin', WELCOME_ORIGIN)
      .send({ email: 'kavya.student@example.org', password: 'a student password for the test', portal: 'student' });
    expect(login.status).toBe(200);

    // Admitting twice, or moving an admitted applicant back, is refused.
    expect(
      (await admin.post(`/admissions/${id}/admit`, {
        studentName: 'Kavya R',
        email: 'another@example.org',
        password: 'a student password for the test',
      })).status,
    ).toBe(409);
    expect((await admin.patch(`/admissions/${id}`, { status: 'NEW' })).status).toBe(409);
  });

  it("refuses to admit with an email that already has an account, or into another academy's class", async () => {
    const id = await applied();
    const body = { studentName: 'Kavya R', password: 'a student password for the test' };
    expect((await admin.post(`/admissions/${id}/admit`, { ...body, email: seed.north.members.STUDENT.email })).status).toBe(409);

    const southYear = await ctx.prisma.academicYear.create({
      data: { academyId: seed.south.id, name: '2026/27', startsOn: new Date('2026-06-01'), endsOn: new Date('2027-04-30') },
    });
    const southClass = await ctx.prisma.classGroup.create({
      data: { academyId: seed.south.id, academicYearId: southYear.id, name: 'South class' },
    });
    const response = await admin.post(`/admissions/${id}/admit`, { ...body, email: 'new.student@example.org', classId: southClass.id });
    expect(response.status).toBe(404);
    expect(await ctx.prisma.user.count({ where: { email: 'new.student@example.org' } })).toBe(0);
  });

  it('is for academy administrators only', async () => {
    const id = await applied();
    for (const role of ['TEACHER', 'STUDENT', 'GUARDIAN'] as const) {
      const user = await signIn(ctx.app, seed.north.members[role].email);
      expect((await user.get('/admissions')).status, role).toBe(403);
      expect((await user.get(`/admissions/${id}`)).status, role).toBe(403);
    }
    expect((await request(ctx.app).get('/api/v1/admissions')).status).toBe(401);
  });

  it("keeps one academy's applications from another", async () => {
    const id = await applied();
    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect(admissionListResponseSchema.parse((await south.get('/admissions')).body).meta.total).toBe(0);
    expect((await south.get(`/admissions/${id}`)).status).toBe(404);
    expect((await south.patch(`/admissions/${id}`, { status: 'WITHDRAWN' })).status).toBe(404);
    expect((await south.post(`/admissions/${id}/notes`, { text: 'x' })).status).toBe(404);
    expect((await ctx.prisma.admissionApplication.findUniqueOrThrow({ where: { id } })).status).toBe('NEW');
  });
});
