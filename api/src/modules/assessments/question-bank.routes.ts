// Staff routes for the question bank: list, add, import from a spreadsheet, change, delete.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import {
  importQuestionRowSchema,
  importRequestSchema,
  paginationQuerySchema,
  questionInputSchema,
  type ImportResult,
} from '../../contracts/index.js';
import { AppError } from '../../lib/errors.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { conflict } from '../shared/errors.js';
import { buildAnswerKey, checkSubject, loadQuestion, markingData, questionInclude, toQuestion } from './questions.service.js';
import { json, type Option } from './stored-values.js';

export function questionBankRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  router.get('/questions', async (req, res) => {
    const db = scope(requireRole(req, ...STAFF));
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      db.question.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: questionInclude,
      }),
      db.question.count(),
    ]);
    res.json({ data: rows.map((row) => toQuestion(row)), meta: { page, pageSize, total } });
  });

  router.post('/questions', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = questionInputSchema.parse(req.body);
    const db = scope(auth);
    await checkSubject(db, input.subjectId);
    const key = buildAnswerKey(input);
    const created = await db.question.create({
      data: {
        academyId: auth.membership.academyId,
        type: input.type,
        text: input.text,
        subjectId: input.subjectId ?? null,
        ...markingData(input),
        options: json(key.options),
        correct: json(key.correct),
      },
    });
    await audit(req, auth, 'question.created', 'Question', created.id);
    res.status(201).json({ data: toQuestion(await loadQuestion(db, created.id)) });
  });

  /** Adds many questions at once from spreadsheet rows; subjects are matched by name. */
  router.post('/questions/import', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { rows } = importRequestSchema.parse(req.body);
    const db = scope(auth);
    const subjects = await db.subject.findMany();
    const subjectByName = new Map(subjects.map((subject) => [subject.name.trim().toLowerCase(), subject.id]));

    const result: ImportResult = { created: 0, skipped: 0, rows: [] };
    for (const [index, raw] of rows.entries()) {
      const row = index + 1;
      const skip = (message: string) => {
        result.skipped += 1;
        result.rows.push({ row, status: 'SKIPPED', message });
      };
      const parsed = importQuestionRowSchema.safeParse(raw);
      if (!parsed.success) {
        skip(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'row'}: ${issue.message}`).join('; '));
        continue;
      }
      const { subject, ...input } = parsed.data;
      const subjectId = subject ? subjectByName.get(subject.toLowerCase()) : undefined;
      if (subject && !subjectId) {
        skip(`No subject named "${subject}". Add it under Academic Setup first.`);
        continue;
      }
      let key: { options: Option[]; correct: string[] };
      try {
        key = buildAnswerKey(input);
      } catch (error) {
        skip(error instanceof AppError ? error.message : 'The answer is not valid');
        continue;
      }
      const created = await db.question.create({
        data: {
          academyId: auth.membership.academyId,
          type: input.type,
          text: input.text,
          subjectId: subjectId ?? null,
          ...markingData(input),
          options: json(key.options),
          correct: json(key.correct),
        },
      });
      result.created += 1;
      result.rows.push({ row, status: 'CREATED', message: input.text.slice(0, 80) });
      await audit(req, auth, 'question.imported', 'Question', created.id);
    }
    res.json({ data: result });
  });

  router.patch('/questions/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const input = questionInputSchema.parse(req.body);
    const db = scope(auth);
    const existing = await loadQuestion(db, id);
    if (existing.assessments.length > 0) {
      throw conflict('This question is used in a published assessment and cannot be changed');
    }
    await checkSubject(db, input.subjectId);
    const key = buildAnswerKey(input);
    await db.question.updateMany({
      where: { id },
      data: {
        type: input.type,
        text: input.text,
        subjectId: input.subjectId ?? null,
        ...markingData(input, existing.points),
        options: json(key.options),
        correct: json(key.correct),
      },
    });
    await audit(req, auth, 'question.updated', 'Question', id);
    res.json({ data: toQuestion(await loadQuestion(db, id)) });
  });

  router.delete('/questions/:id', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    await loadQuestion(db, id);
    if ((await db.assessmentQuestion.count({ where: { questionId: id } })) > 0) {
      throw conflict('This question is used in an assessment and cannot be deleted');
    }
    await db.question.deleteMany({ where: { id } });
    await audit(req, auth, 'question.deleted', 'Question', id);
    res.status(204).end();
  });

  return router;
}
