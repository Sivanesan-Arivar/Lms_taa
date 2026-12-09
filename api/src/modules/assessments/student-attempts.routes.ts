// Student routes for sitting an assessment: my list, start, view, save an answer, hand in.
import { Prisma, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { saveAnswerRequestSchema, type MyAssessment } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam, tenantTools } from '../shared/access.js';
import { conflict, invalid, notFound } from '../shared/errors.js';
import { iso } from '../shared/format.js';
import { loadAssessment, stateOf, visibleTo } from './assessments.service.js';
import { GRACE_MS, closeExpired, finalize, loadAttempt, present } from './attempts.service.js';
import { asOptions, json, type ResponseValue } from './stored-values.js';

export function studentAttemptRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/student/assessments', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const db = scope(auth);
    const me = auth.membership.id;
    await closeExpired(db, { studentMembershipId: me });
    const rows = await db.assessment.findMany({
      where: visibleTo(me),
      orderBy: [{ opensAt: 'asc' }, { createdAt: 'desc' }],
      include: { questions: true, attempts: { where: { studentMembershipId: me } } },
    });
    const now = new Date();
    const data: MyAssessment[] = rows.map((row) => {
      const attempt = row.attempts[0];
      return {
        id: row.id,
        title: row.title,
        durationMinutes: row.durationMinutes,
        opensAt: iso(row.opensAt),
        closesAt: iso(row.closesAt),
        questionCount: row.questions.length,
        totalPoints: row.questions.reduce((sum, link) => sum + link.points, 0),
        state: stateOf(row, now),
        attempt: attempt
          ? {
              id: attempt.id,
              status: attempt.status,
              score: attempt.status === 'GRADED' ? attempt.score : null,
              maxScore: attempt.maxScore,
              deadlineAt: attempt.deadlineAt.toISOString(),
            }
          : null,
      };
    });
    res.json({ data });
  });

  /** Starts the clock. Calling it again returns the same attempt; there is one per student. */
  router.post('/student/assessments/:id/start', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const me = auth.membership.id;
    const assessment = await loadAssessment(db, id, visibleTo(me));

    const mine = { assessmentId: id, studentMembershipId: me };
    let existing = await db.attempt.findFirst({ where: mine });
    let created = false;
    if (!existing) {
      const state = stateOf(assessment, new Date());
      if (state === 'UPCOMING') throw conflict('This assessment has not opened yet');
      if (state === 'CLOSED') throw conflict('This assessment has closed');
      try {
        existing = await db.attempt.create({
          data: {
            academyId: auth.membership.academyId,
            assessmentId: id,
            studentMembershipId: me,
            deadlineAt: new Date(Date.now() + assessment.durationMinutes * 60_000),
            maxScore: assessment.questions.reduce((sum, link) => sum + link.points, 0),
          },
        });
        created = true;
        await audit(req, auth, 'attempt.started', 'Attempt', existing.id);
      } catch (error) {
        // Two "start" requests at once: the unique index lets only one create the attempt.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        existing = await db.attempt.findFirst({ where: mine });
      }
    }
    if (!existing) throw notFound('Attempt');
    await closeExpired(db, { id: existing.id });
    const row = await loadAttempt(db, existing.id);
    res.status(created ? 201 : 200).json({ data: await present(db, row, row.status === 'GRADED') });
  });

  router.get('/student/attempts/:id', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const mine = { studentMembershipId: auth.membership.id };
    await closeExpired(db, { ...mine, id });
    const row = await loadAttempt(db, id, mine);
    res.json({ data: await present(db, row, row.status === 'GRADED') });
  });

  router.post('/student/attempts/:id/answers', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const input = saveAnswerRequestSchema.parse(req.body);
    const db = scope(auth);
    const row = await loadAttempt(db, id, { studentMembershipId: auth.membership.id });

    if (row.status !== 'IN_PROGRESS') throw conflict('This attempt has already been handed in');
    if (Date.now() > row.deadlineAt.getTime() + GRACE_MS) {
      await finalize(db, row);
      throw conflict('Time is up. Your answers have been handed in');
    }

    const link = row.assessment.questions.find((candidate) => candidate.questionId === input.questionId);
    if (!link) throw notFound('Question');

    let response: ResponseValue;
    if (link.question.type === 'SHORT_TEXT') {
      response = { text: input.text ?? '' };
    } else if (link.question.type === 'NUMERIC') {
      response = { text: (input.text ?? '').trim().slice(0, 40) };
    } else {
      const allowed = new Set(asOptions(link.question.options).map((choice) => choice.id));
      const selected = [...new Set(input.selected ?? [])];
      if (selected.some((choice) => !allowed.has(choice))) throw invalid('That is not one of the choices');
      if (link.question.type !== 'MULTIPLE_CHOICE' && selected.length > 1) {
        throw invalid('Choose one answer');
      }
      response = { selected };
    }
    await db.attemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId: id, questionId: input.questionId } },
      create: {
        academyId: auth.membership.academyId,
        attemptId: id,
        questionId: input.questionId,
        response: json(response),
      },
      update: { response: json(response) },
    });
    res.status(204).end();
  });

  router.post('/student/attempts/:id/submit', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const mine = { studentMembershipId: auth.membership.id };
    const row = await loadAttempt(db, id, mine);
    if (row.status === 'IN_PROGRESS') {
      await finalize(db, row);
      await audit(req, auth, 'attempt.submitted', 'Attempt', id);
    }
    const after = await loadAttempt(db, id, mine);
    res.json({ data: await present(db, after, after.status === 'GRADED') });
  });

  return router;
}
