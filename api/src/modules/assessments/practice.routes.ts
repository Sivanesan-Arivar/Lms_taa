// Practice mode for students (pick a subject or topic, answer, see the answer at once) and the
// weak-topic revision list for the student, their parent and staff.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { practiceAnswerRequestSchema, practiceSessionRequestSchema } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { invalid, notFound } from '../shared/errors.js';
import { requireReachedStudent } from '../shared/reach.js';
import { practiceCatalog, pickPracticeQuestions, practisable, topicFilter, weakTopicsOf } from './practice.service.js';
import { outcomeOf } from './scoring.js';
import { asIds, asOptions } from './stored-values.js';

export function practiceRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope } = tenantTools(prisma);

  router.get('/student/practice', async (req, res) => {
    const db = scope(requireRole(req, 'STUDENT'));
    res.json({ data: await practiceCatalog(db) });
  });

  /** A fresh random set of practice questions, without their answers. */
  router.post('/student/practice/session', async (req, res) => {
    const db = scope(requireRole(req, 'STUDENT'));
    const input = practiceSessionRequestSchema.parse(req.body);
    const questions = await pickPracticeQuestions(
      db,
      {
        ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
        ...(input.topic ? topicFilter(input.topic) : {}),
      },
      input.count,
    );
    if (questions.length === 0) throw notFound('Practice questions');
    res.json({ data: { questions } });
  });

  /** Checks one answer, keeps it for the weak-topic list and returns the right answer. */
  router.post('/student/practice/answers', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const input = practiceAnswerRequestSchema.parse(req.body);
    const db = scope(auth);
    const question = await db.question.findFirst({ where: { id: input.questionId, ...practisable } });
    if (!question) throw notFound('Practice question');

    if (question.type !== 'NUMERIC') {
      const allowed = new Set(asOptions(question.options).map((choice) => choice.id));
      const selected = input.selected ?? [];
      if (selected.some((choice) => !allowed.has(choice))) throw invalid('That is not one of the choices');
      if (question.type !== 'MULTIPLE_CHOICE' && new Set(selected).size > 1) throw invalid('Choose one answer');
    }
    const correctIds = asIds(question.correct);
    const outcome = outcomeOf(
      { type: question.type, correct: correctIds, numericAnswer: question.numericAnswer, tolerance: question.tolerance },
      { selected: input.selected, text: input.text },
    );
    if (outcome === 'UNANSWERED') throw invalid(question.type === 'NUMERIC' ? 'Type a number' : 'Choose an answer');

    await db.practiceAnswer.create({
      data: {
        academyId: auth.membership.academyId,
        studentMembershipId: auth.membership.id,
        questionId: question.id,
        correct: outcome === 'CORRECT',
      },
    });
    res.json({
      data: {
        correct: outcome === 'CORRECT',
        correctOptionIds: correctIds,
        numericAnswer: question.type === 'NUMERIC' ? question.numericAnswer : null,
        tolerance: question.tolerance,
      },
    });
  });

  router.get('/student/weak-topics', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    res.json({ data: await weakTopicsOf(scope(auth), auth.membership.id) });
  });

  /** A parent's view of one linked child. Any other id answers "not found". */
  router.get('/guardian/children/:id/weak-topics', async (req, res) => {
    const auth = requireRole(req, 'GUARDIAN');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const link = await db.guardianLink.findFirst({
      where: { guardianMembershipId: auth.membership.id, studentMembershipId: id },
    });
    if (!link) throw notFound('Student');
    res.json({ data: await weakTopicsOf(db, id) });
  });

  router.get('/students/:id/weak-topics', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { id } = idParam.parse(req.params);
    await requireReachedStudent(db, auth, id);
    res.json({ data: await weakTopicsOf(db, id) });
  });

  return router;
}
