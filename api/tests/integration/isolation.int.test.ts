import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  MEMBERSHIP_ROLES,
  academyListResponseSchema,
  auditLogListResponseSchema,
  memberListResponseSchema,
  memberResponseSchema,
} from '../../src/contracts/index.js';
import { forAcademy } from '../../src/lib/tenant.js';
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

/*
 * Two academies ("north" and "south"), each with an administrator, a teacher, a student and a
 * guardian. Every test signs in as someone from north and tries to reach south, or tries to
 * do something their role does not allow.
 */

const ctx = createTestContext();
let seed: Seed;

beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
});
afterAll(() => ctx.close());

const newMember = (email: string) => ({
  email,
  fullName: 'New Person',
  role: 'STUDENT',
  password: TEST_PASSWORD,
});

describe('unauthenticated requests', () => {
  it.each(['/members', '/audit-logs', '/academies', '/auth/me'])('GET %s is refused', async (path) => {
    expect((await request(ctx.app).get(`/api/v1${path}`)).status).toBe(401);
  });

  it('cannot create a member', async () => {
    const response = await request(ctx.app)
      .post('/api/v1/members')
      .set('Origin', PORTAL_ORIGIN)
      .send(newMember('intruder@north.example'));
    expect(response.status).toBe(401);
  });
});

describe('an academy administrator', () => {
  it('lists only their own academy\'s members', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const response = await admin.get('/members');

    expect(response.status).toBe(200);
    const { data, meta } = memberListResponseSchema.parse(response.body);
    expect(meta.total).toBe(MEMBERSHIP_ROLES.length);
    expect(data.every((member) => member.email.endsWith('@north.example'))).toBe(true);
  });

  it('cannot widen the list with an academy id in the query string', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const response = await admin.get(`/members?academyId=${seed.south.id}`);

    const { data } = memberListResponseSchema.parse(response.body);
    expect(data.every((member) => member.email.endsWith('@north.example'))).toBe(true);
  });

  it('gets 404, not 403, for another academy\'s member id', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const own = await admin.get(`/members/${seed.north.members.STUDENT.membershipId}`);
    const foreign = await admin.get(`/members/${seed.south.members.STUDENT.membershipId}`);
    const missing = await admin.get('/members/00000000-0000-4000-8000-000000000000');

    expect(own.status).toBe(200);
    expect(foreign.status).toBe(404);
    // Indistinguishable from an id that does not exist anywhere.
    expect(foreign.body).toEqual(missing.body);
  });

  it('cannot suspend another academy\'s member', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const target = seed.south.members.TEACHER.membershipId;
    const response = await admin.patch(`/members/${target}`, { status: 'SUSPENDED' });

    expect(response.status).toBe(404);
    const row = await ctx.prisma.academyMembership.findUniqueOrThrow({ where: { id: target } });
    expect(row.status).toBe('ACTIVE');
  });

  it('cannot create a member in another academy by sending its id in the body', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const response = await admin.post('/members', {
      ...newMember('placed@north.example'),
      academyId: seed.south.id,
    });

    expect(response.status).toBe(201);
    const created = memberResponseSchema.parse(response.body).data;
    const row = await ctx.prisma.academyMembership.findUniqueOrThrow({ where: { id: created.id } });
    expect(row.academyId).toBe(seed.north.id);
    expect(await ctx.prisma.academyMembership.count({ where: { academyId: seed.south.id } })).toBe(
      MEMBERSHIP_ROLES.length,
    );
  });

  it('cannot switch into another academy\'s membership', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const response = await admin.post('/auth/active-membership', {
      membershipId: seed.south.members.ACADEMY_ADMIN.membershipId,
    });

    expect(response.status).toBe(404);
    const after = await admin.get('/members');
    expect(memberListResponseSchema.parse(after.body).data[0]!.email).toMatch(/@north\.example$/);
  });

  it('sees only their own academy\'s audit trail', async () => {
    const north = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    await south.post('/members', newMember('south-only@south.example'));

    const response = await north.get('/audit-logs');
    expect(response.status).toBe(200);
    const entries = auditLogListResponseSchema.parse(response.body).data;
    expect(entries.some((entry) => entry.action === 'membership.created')).toBe(false);

    const own = auditLogListResponseSchema.parse((await south.get('/audit-logs')).body).data;
    expect(own.some((entry) => entry.action === 'membership.created')).toBe(true);
  });

  it('cannot use platform administration', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    expect((await admin.get('/academies')).status).toBe(403);
    const created = await admin.post('/academies', {
      name: 'Rogue',
      slug: 'rogue',
      admin: { email: 'rogue@rogue.example', fullName: 'Rogue', password: TEST_PASSWORD },
    });
    expect(created.status).toBe(403);
    expect(await ctx.prisma.academy.count()).toBe(2);
  });

  it('cannot suspend their own membership', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const response = await admin.patch(`/members/${seed.north.members.ACADEMY_ADMIN.membershipId}`, {
      status: 'SUSPENDED',
    });
    expect(response.status).toBe(409);
  });
});

describe.each(['TEACHER', 'STUDENT', 'GUARDIAN'] as const)('a %s', (role) => {
  it('cannot read or change members, the audit trail or academies', async () => {
    const user = await signIn(ctx.app, seed.north.members[role].email);

    expect((await user.get('/members')).status).toBe(403);
    expect((await user.get(`/members/${seed.north.members.STUDENT.membershipId}`)).status).toBe(403);
    expect((await user.post('/members', newMember('added@north.example'))).status).toBe(403);
    expect(
      (await user.patch(`/members/${seed.north.members.STUDENT.membershipId}`, { status: 'SUSPENDED' }))
        .status,
    ).toBe(403);
    expect((await user.get('/audit-logs')).status).toBe(403);
    expect((await user.get('/academies')).status).toBe(403);

    expect(await ctx.prisma.user.count({ where: { email: 'added@north.example' } })).toBe(0);
  });

  it('gains nothing by signing in through the administration portal', async () => {
    const user = await signIn(ctx.app, seed.north.members[role].email, { portal: 'admin' });
    if (role !== 'TEACHER') expect((await user.get('/members')).status).toBe(403);
    expect((await user.get('/audit-logs')).status).toBe(403);
  });
});

describe('a system administrator', () => {
  it('manages academies but has no tenant access without a membership', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);

    const list = await root.get('/academies');
    expect(list.status).toBe(200);
    expect(academyListResponseSchema.parse(list.body).meta.total).toBe(2);
    expect((await root.get('/members')).status).toBe(403);
  });

  it('creates an academy with its first administrator, who sees only that academy', async () => {
    const root = await signIn(ctx.app, seed.systemAdminEmail);
    const created = await root.post('/academies', {
      name: 'East Academy',
      slug: 'east',
      admin: { email: 'admin@east.example', fullName: 'East Admin', password: TEST_PASSWORD },
    });
    expect(created.status).toBe(201);
    const duplicate = await root.post('/academies', {
      name: 'Another East',
      slug: 'east',
      admin: { email: 'other@east.example', fullName: 'Other', password: TEST_PASSWORD },
    });
    expect(duplicate.status).toBe(409);

    const admin = await signIn(ctx.app, 'admin@east.example');
    const members = memberListResponseSchema.parse((await admin.get('/members')).body);
    expect(members.meta.total).toBe(1);
    expect(members.data[0]!.email).toBe('admin@east.example');
  });
});

describe('membership and academy status', () => {
  it('a suspended member is signed out and cannot act', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    const teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);

    const response = await admin.patch(`/members/${seed.north.members.TEACHER.membershipId}`, {
      status: 'SUSPENDED',
    });
    expect(response.status).toBe(200);
    expect((await teacher.get('/auth/me')).status).toBe(401);

    const again = await signIn(ctx.app, seed.north.members.TEACHER.email);
    expect(again.session.memberships).toHaveLength(0);
    expect(again.session.activeMembershipId).toBeNull();
  });

  it('a suspended academy grants no access, even to a live session', async () => {
    const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
    expect((await admin.get('/members')).status).toBe(200);

    await ctx.prisma.academy.update({ where: { id: seed.north.id }, data: { status: 'SUSPENDED' } });
    expect((await admin.get('/members')).status).toBe(403);

    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect((await south.get('/members')).status).toBe(200);
  });
});

describe('one person in two academies', () => {
  it('sees one academy at a time and switches only between their own memberships', async () => {
    const person = await createUser(ctx.prisma, 'both@north.example');
    const northMembership = await ctx.prisma.academyMembership.create({
      data: { academyId: seed.north.id, userId: person.id, role: 'ACADEMY_ADMIN' },
    });
    const southMembership = await ctx.prisma.academyMembership.create({
      data: { academyId: seed.south.id, userId: person.id, role: 'ACADEMY_ADMIN' },
    });

    const user = await signIn(ctx.app, person.email);
    expect(user.session.activeMembershipId).toBe(northMembership.id);
    const emailsOf = async () =>
      memberListResponseSchema.parse((await user.get('/members')).body).data.map((m) => m.email);

    const inNorth = (await emailsOf()).filter((email) => email !== person.email);
    expect(inNorth.every((email) => email.endsWith('@north.example'))).toBe(true);

    const switched = await user.post('/auth/active-membership', { membershipId: southMembership.id });
    expect(switched.status).toBe(200);
    const inSouth = (await emailsOf()).filter((email) => email !== person.email);
    expect(inSouth.length).toBeGreaterThan(0);
    expect(inSouth.every((email) => email.endsWith('@south.example'))).toBe(true);
  });
});

describe('tenant-scoped database client', () => {
  it('cannot read, change or delete another academy\'s rows', async () => {
    const north = forAcademy(ctx.prisma, seed.north.id);
    const foreignId = seed.south.members.STUDENT.membershipId;

    expect(await north.academyMembership.findUnique({ where: { id: foreignId } })).toBeNull();
    expect(await north.academyMembership.findFirst({ where: { id: foreignId } })).toBeNull();
    expect(await north.academyMembership.count()).toBe(MEMBERSHIP_ROLES.length);
    await expect(
      north.academyMembership.update({ where: { id: foreignId }, data: { status: 'SUSPENDED' } }),
    ).rejects.toThrow();
    expect((await north.academyMembership.updateMany({ data: { status: 'SUSPENDED' } })).count).toBe(
      MEMBERSHIP_ROLES.length,
    );
    expect((await north.academyMembership.deleteMany({ where: { id: foreignId } })).count).toBe(0);

    const untouched = await ctx.prisma.academyMembership.findMany({ where: { academyId: seed.south.id } });
    expect(untouched).toHaveLength(MEMBERSHIP_ROLES.length);
    expect(untouched.every((row) => row.status === 'ACTIVE')).toBe(true);
  });

  it('ignores an academy id supplied in a filter or in new data', async () => {
    const north = forAcademy(ctx.prisma, seed.north.id);
    const person = await createUser(ctx.prisma, 'stamped@north.example');

    const found = await north.academyMembership.findMany({ where: { academyId: seed.south.id } });
    expect(found.every((row) => row.academyId === seed.north.id)).toBe(true);

    const created = await north.academyMembership.create({
      data: { academyId: seed.south.id, userId: person.id, role: 'STUDENT' },
    });
    expect(created.academyId).toBe(seed.north.id);
  });
});
