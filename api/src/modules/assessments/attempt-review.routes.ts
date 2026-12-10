// Staff routes for finished work: class results, the attempts list, one attempt and hand marking.
// A teacher sees the attempts of students in their own classes only.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { gradeAttemptRequestSchema, type AttemptSummary } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { conflict, invalid, notFound } from '../shared/errors.js';
import { iso } from '../shared/format.js';
import { loadAssessment } from './assessments.service.js';
import { attemptInclude, closeExpired, loadAttempt, present, settleScore } from './attempts.service.js';
import { classWorkReached, studentsReached } from '../shared/reach.js';
import { buildResults } from './results.service.js';

export function attemptReviewRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  /** The class's results: rank list with section scores, and topic accuracy across everyone. */
  router.get('/assessments/:id/results', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    const assessment = await loadAssessment(db, id, classWorkReached(auth));
    await closeExpired(db, { assessmentId: id });
    const rows = await db.attempt.findMany({
      where: { assessmentId: id, status: { not: 'IN_PROGRESS' }, student: studentsReached(auth) },
      include: attemptInclude,
      orderBy: [{ score: { sort: 'desc', nulls: 'last' } }, { submittedAt: 'asc' }, { id: 'asc' }],
    });
    res.json({ data: buildResults(assessment, rows) });
  });

  router.get('/assessments/:id/attempts', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    await loadAssessment(db, id, classWorkReached(auth));
    await closeExpired(db, { assessmentId: id });
    const rows = await db.attempt.findMany({
      where: { assessmentId: id, student: studentsReached(auth) },
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
      include: { student: { include: { user: true } } },
    });
    const data: AttemptSummary[] = rows.map((row) => ({
      id: row.id,
      student: { membershipId: row.student.id, fullName: row.student.user.fullName, email: row.student.user.email },
      status: row.status,
      score: row.score,
      maxScore: row.maxScore,
      startedAt: row.startedAt.toISOString(),
      submittedAt: iso(row.submittedAt),
    }));
    res.json({ data });
  });

  router.get('/attempts/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    await closeExpired(db, { id });
    res.json({ data: await present(db, await loadAttempt(db, id, { student: studentsReached(auth) }), true) });
  });

  /** A teacher's marks for written answers. Choice questions are marked by the system only. */
  router.post('/attempts/:id/grades', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = gradeAttemptRequestSchema.parse(req.body);
    const db = scope(auth);
    await closeExpired(db, { id });
    const row = await loadAttempt(db, id, { student: studentsReached(auth) });
    if (row.status === 'IN_PROGRESS') throw conflict('This attempt has not been handed in yet');

    const links = new Map(row.assessment.questions.map((link) => [link.questionId, link]));
    for (const grade of input.grades) {
      const link = links.get(grade.questionId);
      if (!link) throw notFound('Question');
      if (link.question.type !== 'SHORT_TEXT') throw invalid('Only written answers are marked by hand');
      if (grade.awarded > link.points) throw invalid(`This question is worth at most ${link.points} points`);
    }
    for (const grade of input.grades) {
      await db.attemptAnswer.updateMany({
        where: { attemptId: id, questionId: grade.questionId },
        data: { awarded: grade.awarded },
      });
    }
    await settleScore(db, id);
    await audit(req, auth, 'attempt.graded', 'Attempt', id);
    res.json({ data: await present(db, await loadAttempt(db, id), true) });
  });

  return router;
}
