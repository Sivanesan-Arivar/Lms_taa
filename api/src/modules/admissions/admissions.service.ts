// Admission applications: API shapes, the detail view, and the apply and admit transactions.
import { Prisma, type PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import {
  ERROR_CODES,
  admissionAnswerSchema,
  type AdmissionAnswer,
  type AdmissionDetail,
  type AdmissionStatus,
  type AdmissionSummary,
  type admissionApplyRequestSchema,
  type admitRequestSchema,
} from '../../contracts/index.js';
import { AppError } from '../../lib/errors.js';
import type { TenantClient } from '../../lib/tenant.js';
import { toDate } from '../shared/format.js';

type ApplyInput = z.output<typeof admissionApplyRequestSchema>;
type AdmitInput = z.output<typeof admitRequestSchema>;

export const fromDate = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);
export const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
export const alreadyAdmitted = () => new AppError(409, ERROR_CODES.CONFLICT, 'This applicant has already been admitted');
export const studentEmailTaken = () =>
  new AppError(409, ERROR_CODES.CONFLICT, "This email already has an account. Use a different email for the student's sign-in.");
const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

interface ApplicationRow {
  id: string;
  studentName: string;
  grade: string;
  programme: string;
  parentName: string;
  email: string;
  phone: string;
  status: AdmissionStatus;
  nextFollowUpOn: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toSummary(row: ApplicationRow): AdmissionSummary {
  return {
    id: row.id,
    studentName: row.studentName,
    grade: row.grade,
    programme: row.programme,
    parentName: row.parentName,
    email: row.email,
    phone: row.phone,
    status: row.status,
    nextFollowUpOn: fromDate(row.nextFollowUpOn),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** One application with its admitted student (if any) and its history, newest first. */
export async function detail(db: TenantClient, id: string): Promise<AdmissionDetail> {
  const row = await db.admissionApplication.findFirst({
    where: { id },
    include: { notes: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] } },
  });
  if (!row) throw notFound();
  const student = row.studentMembershipId
    ? await db.academyMembership.findFirst({ where: { id: row.studentMembershipId }, include: { user: true } })
    : null;
  return {
    ...toSummary(row),
    dateOfBirth: fromDate(row.dateOfBirth),
    currentSchool: row.currentSchool,
    message: row.message,
    answers: admissionAnswerSchema.array().catch([]).parse(row.answers),
    student: student
      ? { membershipId: student.id, fullName: student.user.fullName, email: student.user.email }
      : null,
    notes: row.notes.map((note) => ({
      id: note.id,
      kind: note.kind === 'STATUS' ? 'STATUS' : 'NOTE',
      text: note.text,
      author: note.authorName,
      createdAt: note.createdAt.toISOString(),
    })),
  };
}

/** Creates the parent's account (a GUARDIAN membership) and the application, in one transaction. */
export async function createApplication(
  prisma: PrismaClient,
  academyId: string,
  input: ApplyInput,
  passwordHash: string,
  answers: AdmissionAnswer[] = [],
): Promise<{ applicationId: string; userId: string; membershipId: string }> {
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: input.email, fullName: input.parentName, passwordHash },
      });
      const membership = await tx.academyMembership.create({
        data: { academyId, userId: user.id, role: 'GUARDIAN' },
      });
      const application = await tx.admissionApplication.create({
        data: {
          academyId,
          guardianMembershipId: membership.id,
          studentName: input.studentName,
          dateOfBirth: input.dateOfBirth ? toDate(input.dateOfBirth) : null,
          grade: input.grade,
          programme: input.programme,
          currentSchool: input.currentSchool,
          parentName: input.parentName,
          email: input.email,
          phone: input.phone,
          message: input.message,
          answers: answers as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.admissionNote.create({
        data: {
          academyId,
          applicationId: application.id,
          kind: 'STATUS',
          text: 'Application received from the website.',
        },
      });
      return { applicationId: application.id, userId: user.id, membershipId: membership.id };
    });
  } catch (error) {
    // Lost a race with another request using the same email.
    if (isUniqueViolation(error)) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'An account already uses this email address. Sign in with Parent Login.');
    }
    throw error;
  }
}

/**
 * Creates the student, links them to the parent, optionally places them in a class and marks the
 * application admitted, in one transaction. Returns the student's membership id.
 */
export async function admitApplicant(
  prisma: PrismaClient,
  application: { id: string; academyId: string; guardianMembershipId: string },
  input: AdmitInput,
  passwordHash: string,
  author: { id: string; fullName: string },
): Promise<string> {
  const { id, academyId } = application;
  try {
    // Every write names academyId explicitly; it comes from the session.
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { email: input.email, fullName: input.studentName, passwordHash } });
      const student = await tx.academyMembership.create({ data: { academyId, userId: user.id, role: 'STUDENT' } });
      await tx.guardianLink.create({
        data: {
          academyId,
          guardianMembershipId: application.guardianMembershipId,
          studentMembershipId: student.id,
          relationship: input.relationship,
        },
      });
      if (input.classId) {
        await tx.classStudent.create({ data: { academyId, classGroupId: input.classId, studentMembershipId: student.id } });
      }
      await tx.admissionApplication.update({
        where: { id },
        data: { status: 'ADMITTED', studentMembershipId: student.id, nextFollowUpOn: null },
      });
      await tx.admissionNote.create({
        data: {
          academyId,
          applicationId: id,
          kind: 'STATUS',
          text: `Admitted. Student account created for ${input.email} and linked to the parent.`,
          authorName: author.fullName,
          authorUserId: author.id,
        },
      });
      return student.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw studentEmailTaken();
    throw error;
  }
}
