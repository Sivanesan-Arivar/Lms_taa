import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { MarkingItem, MembershipRole } from '../../contracts/index.js';
import { forAcademy } from '../../lib/tenant.js';
import { requireRole } from '../../middleware/auth.js';
import { studentsReached } from '../shared/reach.js';

const STAFF: MembershipRole[] = ['ACADEMY_ADMIN', 'TEACHER'];
const LIMIT = 200;

/**
 * The marking queue: written exam answers and handed-in homework still without a mark, in
 * the caller's academy, oldest first. Teachers work through it with "Save and mark next" and see
 * only the work of students in their own classes.
 */
export function markingRouter({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();

  router.get('/marking/queue', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = forAcademy(prisma, auth.membership.academyId);
    const [attempts, submissions] = await Promise.all([
      db.attempt.findMany({
        where: { status: 'SUBMITTED', student: studentsReached(auth) },
        include: { assessment: true, student: { include: { user: true } } },
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        take: LIMIT,
      }),
      db.submission.findMany({
        where: { gradedAt: null, student: studentsReached(auth) },
        include: { assignment: true, student: { include: { user: true } } },
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        take: LIMIT,
      }),
    ]);
    const data: MarkingItem[] = [
      ...attempts.map((row) => ({
        kind: 'ATTEMPT' as const,
        id: row.id,
        parentId: row.assessmentId,
        title: row.assessment.title,
        studentName: row.student.user.fullName,
        submittedAt: (row.submittedAt ?? row.startedAt).toISOString(),
      })),
      ...submissions.map((row) => ({
        kind: 'SUBMISSION' as const,
        id: row.id,
        parentId: row.assignmentId,
        title: row.assignment.title,
        studentName: row.student.user.fullName,
        submittedAt: row.submittedAt.toISOString(),
      })),
    ]
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt) || a.id.localeCompare(b.id))
      .slice(0, LIMIT);
    res.json({ data });
  });

  return router;
}
