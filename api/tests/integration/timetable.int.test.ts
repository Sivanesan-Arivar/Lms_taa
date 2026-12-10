import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { myTimetableResponseSchema, timetableSlotResponseSchema } from '../../src/contracts/index.js';
import {
  assignTeacher,
  createTestContext,
  resetDatabase,
  seedTwoAcademies,
  signIn,
  type Seed,
  type SignedIn,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
let seed: Seed;
let teacher: SignedIn;
let classId: string;
let otherClassId: string;
let subjectId: string;

beforeAll(() => {
  ctx = createTestContext();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
  seed = await seedTwoAcademies(ctx.prisma);
  const admin = await signIn(ctx.app, seed.north.members.ACADEMY_ADMIN.email);
  teacher = await signIn(ctx.app, seed.north.members.TEACHER.email);
  const year = await admin.post('/academic-years', { name: '2026/27', startsOn: '2026-06-01', endsOn: '2027-03-31' });
  classId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'NEET 2027 A' })).body.data.id;
  otherClassId = (await admin.post('/classes', { academicYearId: year.body.data.id, name: 'JEE 2027' })).body.data.id;
  await assignTeacher(admin, seed.north, classId, otherClassId);
  await admin.post(`/classes/${classId}/students`, { membershipId: seed.north.members.STUDENT.membershipId });
  subjectId = (await admin.post('/subjects', { name: 'Physics' })).body.data.id;
});
afterAll(() => ctx.close());

const slot = (extra: object = {}) => ({
  classId,
  weekday: 1,
  startTime: '09:00',
  endTime: '10:30',
  subjectId,
  teacherMembershipId: seed.north.members.TEACHER.membershipId,
  room: 'Hall 2',
  meetingUrl: 'https://meet.example.org/neet-physics',
  ...extra,
});

describe('timetable', () => {
  it('stores slots with a live class link and shows a student their own classes only', async () => {
    const created = await teacher.post('/timetable', slot());
    expect(created.status).toBe(201);
    expect(timetableSlotResponseSchema.parse(created.body).data).toMatchObject({
      className: 'NEET 2027 A',
      subject: { name: 'Physics' },
      teacher: { fullName: 'teacher' },
      meetingUrl: 'https://meet.example.org/neet-physics',
    });
    await teacher.post('/timetable', slot({ classId: otherClassId, weekday: 2 }));

    const student = await signIn(ctx.app, seed.north.members.STUDENT.email);
    const mine = myTimetableResponseSchema.parse((await student.get('/student/timetable')).body).data;
    expect(mine.map((item) => [item.className, item.weekday, item.startTime])).toEqual([['NEET 2027 A', 1, '09:00']]);
    expect((await student.get('/timetable')).status).toBe(403);
  });

  it('refuses unsafe links, backwards times and a non-teacher as teacher', async () => {
    expect((await teacher.post('/timetable', slot({ meetingUrl: 'javascript:alert(1)' }))).status).toBe(400);
    expect((await teacher.post('/timetable', slot({ startTime: '11:00', endTime: '10:00' }))).status).toBe(400);
    expect((await teacher.post('/timetable', slot({ startTime: '9:00' }))).status).toBe(400);
    expect((await teacher.post('/timetable', slot({ teacherMembershipId: seed.north.members.STUDENT.membershipId }))).status).toBe(404);
    expect(await ctx.prisma.timetableSlot.count()).toBe(0);
  });

  it('keeps one academy out of another', async () => {
    const id = timetableSlotResponseSchema.parse((await teacher.post('/timetable', slot())).body).data.id;
    const south = await signIn(ctx.app, seed.south.members.ACADEMY_ADMIN.email);
    expect((await south.get('/timetable')).body.data).toEqual([]);
    expect((await south.patch(`/timetable/${id}`, { room: 'x' })).status).toBe(404);
    expect((await south.del(`/timetable/${id}`)).status).toBe(404);
    expect((await south.post('/timetable', slot())).status).toBe(404);
  });
});
