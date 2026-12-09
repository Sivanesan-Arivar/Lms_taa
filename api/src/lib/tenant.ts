import type { PrismaClient } from '@prisma/client';

/**
 * Models that belong to one academy. Add every new tenant-owned model here; the isolation
 * tests fail if a tenant model is reachable across academies.
 */
const TENANT_MODELS = new Set([
  'AcademyMembership',
  'AuditLog',
  'AcademicYear',
  'Term',
  'Subject',
  'ClassGroup',
  'ClassStudent',
  'GuardianLink',
  'Course',
  'CourseClass',
  'Lesson',
  'MediaFile',
  'Question',
  'Assessment',
  'AssessmentQuestion',
  'AssessmentClass',
  'Attempt',
  'AttemptAnswer',
  'AttendanceSession',
  'AttendanceRecord',
  'Assignment',
  'AssignmentClass',
  'Submission',
  'CalendarEvent',
  'AdmissionApplication',
  'AdmissionNote',
  'TimetableSlot',
  'AssignmentImage',
  'SubmissionImage',
  'StudyMaterial',
  'Doubt',
  'ClassTeacher',
  'AdmissionForm',
  'Notification',
  'NotificationRecipient',
  'PracticeAnswer',
]);

const WHERE_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
]);

type Args = Record<string, unknown>;

function withAcademy(value: unknown, academyId: string): Args {
  return { ...((value as Args | undefined) ?? {}), academyId };
}

/**
 * Returns a client whose queries on tenant-owned models are confined to one academy.
 * The academy id is merged into every filter and stamped onto every created row, replacing
 * whatever the caller passed. An operation this function does not know how to scope is refused
 * instead of being run unscoped.
 *
 * The academy id must come from the authenticated session (req.auth.membership), never from
 * the request path, query or body.
 *
 * Limits: this covers direct queries on tenant models. Do not reach tenant rows through a
 * relation of a non-tenant model (for example `user.findMany({ include: { memberships } })`)
 * in tenant-facing code.
 */
export function forAcademy(prisma: PrismaClient, academyId: string) {
  if (!academyId) throw new Error('forAcademy requires an academy id');

  return prisma.$extends({
    name: 'tenant-scope',
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) return query(args);

          const scoped = { ...(args as Args) };

          if (WHERE_OPERATIONS.has(operation)) {
            scoped.where = withAcademy(scoped.where, academyId);
          } else if (operation === 'create') {
            scoped.data = withAcademy(scoped.data, academyId);
          } else if (operation === 'createMany' || operation === 'createManyAndReturn') {
            const rows = Array.isArray(scoped.data) ? scoped.data : [scoped.data];
            scoped.data = rows.map((row) => withAcademy(row, academyId));
          } else if (operation === 'upsert') {
            scoped.where = withAcademy(scoped.where, academyId);
            scoped.create = withAcademy(scoped.create, academyId);
          } else {
            throw new Error(`Operation ${operation} on ${model} is not tenant-scoped`);
          }

          return query(scoped as typeof args);
        },
      },
    },
  });
}

export type TenantClient = ReturnType<typeof forAcademy>;
