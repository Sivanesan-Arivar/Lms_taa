import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  academicYearResponseSchema,
  childListResponseSchema,
  classListResponseSchema,
  classResponseSchema,
  classStudentListResponseSchema,
  guardianLinkResponseSchema,
  memberListResponseSchema,
  memberResponseSchema,
  myClassListResponseSchema,
  subjectResponseSchema,
  termResponseSchema,
} from '../../src/contracts/index.js';
import {
  createTestContext,
  createUser,
  resetDatabase,
  seedTwoAcademies,
  signIn,
  type Seed,
  type SignedIn,
} from './helpers.js';

const ctx = createTestContext();
let seed: Seed;

beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
});
afterAll(() => ctx.close());

const YEAR = { name: '2026/27', startsOn: '2026-09-01', endsOn: '2027-07-15' };

const adminOf = (academy: 'north' | 'south') => signIn(ctx.app, seed[academy].members.ACADEMY_ADMIN.email);

async function createYear(admin: SignedIn, input = YEAR) {
  const response = await admin.post('/academic-years', input);
  expect(response.status).toBe(201);
  return academicYearResponseSchema.parse(response.body).data;
}

async function createClass(admin: SignedIn, academicYearId: string, name = 'Grade 7A') {
  const response = await admin.post('/classes', { academicYearId, name });
  expect(response.status).toBe(201);
  return classResponseSchema.parse(response.body).data;
}

describe('academic structure', () => {
  it('lets an administrator create, change and delete years, terms, subjects and classes', async () => {
    const admin = await adminOf('north');
    const year = await createYear(admin);
    expect(year).toMatchObject(YEAR);

    const term = termResponseSchema.parse(
      (await admin.post('/terms', { academicYearId: year.id, name: 'Term 1', startsOn: '2026-09-01', endsOn: '2026-12-18' })).body,
    ).data;
    expect(term.academicYearName).toBe('2026/27');

    const subject = subjectResponseSchema.parse((await admin.post('/subjects', { name: 'Mathematics', code: 'MATH' })).body).data;
    const renamed = await admin.patch(`/subjects/${subject.id}`, { name: 'Maths' });
    expect(subjectResponseSchema.parse(renamed.body).data).toMatchObject({ name: 'Maths', code: null });

    const group = await createClass(admin, year.id);
    expect(group.studentCount).toBe(0);

    // A year that still has terms and classes cannot be deleted.
    expect((await admin.del(`/academic-years/${year.id}`)).status).toBe(409);
    expect((await admin.del(`/terms/${term.id}`)).status).toBe(204);
    expect((await admin.del(`/classes/${group.id}`)).status).toBe(204);
    expect((await admin.del(`/academic-years/${year.id}`)).status).toBe(204);
    expect((await admin.del(`/subjects/${subject.id}`)).status).toBe(204);
  });

  it('rejects duplicates and impossible dates', async () => {
    const admin = await adminOf('north');
    await createYear(admin);

    expect((await admin.post('/academic-years', YEAR)).status).toBe(409);
    const backwards = await admin.post('/academic-years', { name: 'Bad', startsOn: '2027-01-01', endsOn: '2026-01-01' });
    expect(backwards.status).toBe(400);
    expect((await admin.post('/academic-years', { name: 'Bad', startsOn: 'tomorrow', endsOn: '2026-01-01' })).status).toBe(400);
  });

  it('allows the same names in two academies without either seeing the other', async () => {
    const north = await adminOf('north');
    const south = await adminOf('south');
    const northYear = await createYear(north);
    const southYear = await createYear(south);
    await createClass(north, northYear.id);
    await createClass(south, southYear.id, 'South only');

    const listed = classListResponseSchema.parse((await north.get('/classes')).body);
    expect(listed.data.map((c) => c.name)).toEqual(['Grade 7A']);
  });

  it('writes an audit entry in the acting academy only', async () => {
    const north = await adminOf('north');
    await createYear(north);
    const entries = await ctx.prisma.auditLog.findMany({ where: { action: 'academic_year.created' } });
    expect(entries).toHaveLength(1);
    expect(entries[0]!.academyId).toBe(seed.north.id);
  });
});

describe('cross-tenant references', () => {
  it('cannot read, change or delete another academy\'s records by id', async () => {
    const north = await adminOf('north');
    const south = await adminOf('south');
    const southYear = await createYear(south);
    const southClass = await createClass(south, southYear.id);
    const southSubject = subjectResponseSchema.parse((await south.post('/subjects', { name: 'History' })).body).data;

    expect((await north.patch(`/academic-years/${southYear.id}`, YEAR)).status).toBe(404);
    expect((await north.del(`/academic-years/${southYear.id}`)).status).toBe(404);
    expect((await north.patch(`/subjects/${southSubject.id}`, { name: 'Taken' })).status).toBe(404);
    expect((await north.del(`/subjects/${southSubject.id}`)).status).toBe(404);
    expect((await north.del(`/classes/${southClass.id}`)).status).toBe(404);
    expect((await north.get(`/classes/${southClass.id}/students`)).status).toBe(404);

    expect(await ctx.prisma.subject.findUniqueOrThrow({ where: { id: southSubject.id } })).toMatchObject({ name: 'History' });
    expect(await ctx.prisma.classGroup.count({ where: { academyId: seed.south.id } })).toBe(1);
  });

  it('cannot attach its own records to another academy\'s year, class or people', async () => {
    const north = await adminOf('north');
    const south = await adminOf('south');
    const northYear = await createYear(north);
    const northClass = await createClass(north, northYear.id);
    const southYear = await createYear(south);
    const southClass = await createClass(south, southYear.id);

    expect((await north.post('/classes', { academicYearId: southYear.id, name: 'Sneaky' })).status).toBe(404);
    expect(
      (await north.post('/terms', { academicYearId: southYear.id, name: 'T', startsOn: '2026-09-01', endsOn: '2026-10-01' })).status,
    ).toBe(404);
    // A student from south into a north class, and a north student into a south class.
    expect(
      (await north.post(`/classes/${northClass.id}/students`, { membershipId: seed.south.members.STUDENT.membershipId })).status,
    ).toBe(404);
    expect(
      (await north.post(`/classes/${southClass.id}/students`, { membershipId: seed.north.members.STUDENT.membershipId })).status,
    ).toBe(404);
    // A guardian link across academies, in either direction.
    for (const [guardian, student] of [
      [seed.north.members.GUARDIAN, seed.south.members.STUDENT],
      [seed.south.members.GUARDIAN, seed.north.members.STUDENT],
    ] as const) {
      const response = await north.post('/guardian-links', {
        guardianMembershipId: guardian.membershipId,
        studentMembershipId: student.membershipId,
        relationship: 'Parent',
      });
      expect(response.status).toBe(404);
    }
    expect(await ctx.prisma.classStudent.count()).toBe(0);
    expect(await ctx.prisma.guardianLink.count()).toBe(0);
  });

  it('is stopped by the database even if application checks are bypassed', async () => {
    const south = await adminOf('south');
    const southYear = await createYear(south);

    // Written straight to the database, as buggy application code might.
    await expect(
      ctx.prisma.classGroup.create({
        data: { academyId: seed.north.id, academicYearId: southYear.id, name: 'Impossible' },
      }),
    ).rejects.toThrow();
    await expect(
      ctx.prisma.guardianLink.create({
        data: {
          academyId: seed.north.id,
          guardianMembershipId: seed.north.members.GUARDIAN.membershipId,
          studentMembershipId: seed.south.members.STUDENT.membershipId,
          relationship: 'Parent',
        },
      }),
    ).rejects.toThrow();
  });
});

describe('roles', () => {
  it('lets a teacher read the structure but not change it', async () => {
    const admin = await adminOf('north');
    const year = await createYear(admin);
    const teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);

    expect((await teacher.get('/academic-years')).status).toBe(200);
    expect((await teacher.get('/classes')).status).toBe(200);
    expect((await teacher.post('/subjects', { name: 'Art' })).status).toBe(403);
    expect((await teacher.patch(`/academic-years/${year.id}`, YEAR)).status).toBe(403);
    expect((await teacher.del(`/academic-years/${year.id}`)).status).toBe(403);
    expect((await teacher.get('/guardian-links')).status).toBe(403);
  });

  it.each(['STUDENT', 'GUARDIAN'] as const)('gives a %s no access to the structure', async (role) => {
    const user = await signIn(ctx.app, seed.north.members[role].email);
    for (const path of ['/academic-years', '/terms', '/subjects', '/classes', '/guardian-links']) {
      expect((await user.get(path)).status).toBe(403);
    }
    expect((await user.post('/subjects', { name: 'Art' })).status).toBe(403);
  });

  it('only accepts a student in a class and a guardian–student pair in a link', async () => {
    const admin = await adminOf('north');
    const group = await createClass(admin, (await createYear(admin)).id);
    const { TEACHER, GUARDIAN, STUDENT } = seed.north.members;

    expect((await admin.post(`/classes/${group.id}/students`, { membershipId: TEACHER.membershipId })).status).toBe(404);
    expect(
      (await admin.post('/guardian-links', {
        guardianMembershipId: TEACHER.membershipId,
        studentMembershipId: STUDENT.membershipId,
        relationship: 'Parent',
      })).status,
    ).toBe(404);
    expect(
      (await admin.post('/guardian-links', {
        guardianMembershipId: GUARDIAN.membershipId,
        studentMembershipId: GUARDIAN.membershipId,
        relationship: 'Self',
      })).status,
    ).toBe(404);
  });

  it('filters the member list by role', async () => {
    const admin = await adminOf('north');
    const students = memberListResponseSchema.parse((await admin.get('/members?role=STUDENT')).body);
    expect(students.meta.total).toBe(1);
    expect(students.data[0]!.role).toBe('STUDENT');
    expect((await admin.get('/members?role=NOT_A_ROLE')).status).toBe(400);
  });
});

describe('own records', () => {
  it('shows a student their classes and a guardian only their linked children', async () => {
    const admin = await adminOf('north');
    const group = await createClass(admin, (await createYear(admin)).id);
    const { STUDENT, GUARDIAN } = seed.north.members;

    // A second student in the same academy whom this guardian is not linked to.
    const other = await createUser(ctx.prisma, 'other-student@north.example');
    const otherMembership = await ctx.prisma.academyMembership.create({
      data: { academyId: seed.north.id, userId: other.id, role: 'STUDENT' },
    });

    expect((await admin.post(`/classes/${group.id}/students`, { membershipId: STUDENT.membershipId })).status).toBe(201);
    expect((await admin.post(`/classes/${group.id}/students`, { membershipId: otherMembership.id })).status).toBe(201);
    expect((await admin.post(`/classes/${group.id}/students`, { membershipId: STUDENT.membershipId })).status).toBe(409);
    expect(classStudentListResponseSchema.parse((await admin.get(`/classes/${group.id}/students`)).body).meta.total).toBe(2);

    const link = await admin.post('/guardian-links', {
      guardianMembershipId: GUARDIAN.membershipId,
      studentMembershipId: STUDENT.membershipId,
      relationship: 'Mother',
    });
    expect(link.status).toBe(201);
    const linkId = guardianLinkResponseSchema.parse(link.body).data.id;

    const student = await signIn(ctx.app, STUDENT.email);
    expect(myClassListResponseSchema.parse((await student.get('/student/classes')).body).data).toEqual([
      { id: group.id, name: 'Grade 7A', academicYearName: '2026/27' },
    ]);
    expect((await student.get('/guardian/children')).status).toBe(403);

    const guardian = await signIn(ctx.app, GUARDIAN.email);
    const children = childListResponseSchema.parse((await guardian.get('/guardian/children')).body).data;
    expect(children).toEqual([
      { membershipId: STUDENT.membershipId, fullName: 'student', email: STUDENT.email, relationship: 'Mother', classes: ['Grade 7A'] },
    ]);
    expect((await guardian.get('/student/classes')).status).toBe(403);

    // The other academy's guardian has no children here, and removing the link removes access.
    const southGuardian = await signIn(ctx.app, seed.south.members.GUARDIAN.email);
    expect(childListResponseSchema.parse((await southGuardian.get('/guardian/children')).body).data).toEqual([]);
    expect((await admin.del(`/guardian-links/${linkId}`)).status).toBe(204);
    expect(childListResponseSchema.parse((await guardian.get('/guardian/children')).body).data).toEqual([]);

    expect((await admin.del(`/classes/${group.id}/students/${STUDENT.membershipId}`)).status).toBe(204);
    expect((await admin.del(`/classes/${group.id}/students/${STUDENT.membershipId}`)).status).toBe(404);
  });
});

describe('academy administration', () => {
  it('lets only a system administrator rename or suspend an academy', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const admin = await adminOf('north');

    expect((await admin.patch(`/academies/${seed.north.id}`, { name: 'Mine' })).status).toBe(403);
    expect((await root.patch(`/academies/${seed.north.id}`, {})).status).toBe(400);
    expect((await root.patch('/academies/00000000-0000-4000-8000-000000000000', { name: 'X' })).status).toBe(404);

    expect((await root.patch(`/academies/${seed.north.id}`, { status: 'SUSPENDED' })).status).toBe(200);
    expect((await admin.get('/classes')).status).toBe(403);
  });

  it('lets a system administrator add an administrator to an existing academy, and nowhere else', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const admin = await adminOf('north');
    const body = { email: 'second.head@north.example', fullName: 'Second Head', password: 'a-long-enough-password' };

    // Refusals: an academy admin, a bad body, an unknown academy.
    expect((await admin.post(`/academies/${seed.north.id}/admins`, body)).status).toBe(403);
    const invalid = await root.post(`/academies/${seed.north.id}/admins`, { ...body, password: 'short' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details[0].path).toBe('password');
    expect((await root.post('/academies/00000000-0000-4000-8000-000000000000/admins', body)).status).toBe(404);

    const created = await root.post(`/academies/${seed.north.id}/admins`, body);
    expect(created.status).toBe(201);
    expect(memberResponseSchema.parse(created.body).data).toMatchObject({ email: body.email, role: 'ACADEMY_ADMIN' });
    expect((await root.post(`/academies/${seed.north.id}/admins`, body)).status).toBe(409);

    // Listed straight away, with north's administrators only.
    expect((await admin.get(`/academies/${seed.north.id}/admins`)).status).toBe(403);
    expect((await root.get('/academies/00000000-0000-4000-8000-000000000000/admins')).status).toBe(404);
    const northAdmins = memberListResponseSchema.parse((await root.get(`/academies/${seed.north.id}/admins`)).body).data;
    expect(northAdmins.map((m) => m.email).sort()).toEqual([seed.north.members.ACADEMY_ADMIN.email, body.email].sort());
    expect(northAdmins.every((m) => m.role === 'ACADEMY_ADMIN')).toBe(true);
    const southAdmins = memberListResponseSchema.parse((await root.get(`/academies/${seed.south.id}/admins`)).body).data;
    expect(southAdmins.map((m) => m.email)).toEqual([seed.south.members.ACADEMY_ADMIN.email]);

    // The new administrator works in north only; south never sees them.
    const second = await signIn(ctx.app, body.email, { password: body.password });
    expect((await second.get('/classes')).status).toBe(200);
    const southMembers = memberListResponseSchema.parse((await (await adminOf('south')).get('/members')).body).data;
    expect(southMembers.map((m) => m.email)).not.toContain(body.email);
    expect(await ctx.prisma.academyMembership.count({ where: { user: { email: body.email } } })).toBe(1);
  });

  it('names the wrong field and creates nothing when the first administrator is invalid', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const before = await ctx.prisma.academy.count();
    const response = await root.post('/academies', {
      name: 'West Academy',
      slug: 'west',
      admin: { email: 'head@west.example', fullName: 'Head', password: 'short' },
    });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toBe('admin.password');
    expect(await ctx.prisma.academy.count()).toBe(before);
  });
});
