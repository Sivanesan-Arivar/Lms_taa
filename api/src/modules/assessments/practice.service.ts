// Practice mode and the weak-topic list: which questions a student may practise, how a
// practice answer is checked, and how marked tests and practice add up per topic.
import type { Prisma } from '@prisma/client';
import {
  WEAK_TOPIC_ACCURACY,
  type PracticeCatalog,
  type PracticeQuestion,
  type QuestionType,
  type WeakTopic,
} from '../../contracts/index.js';
import type { TenantClient } from '../../lib/tenant.js';
import { attemptInclude, resultsOf } from './attempts.service.js';
import { questionImagePath } from './questions.service.js';
import { sectionName, topicName } from './scoring.js';
import { asOptions } from './stored-values.js';

/** Question types the computer can check on the spot. Written answers need a teacher. */
export const PRACTICE_TYPES: QuestionType[] = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'NUMERIC'];

/** Questions a student may practise. */
export const practisable: Prisma.QuestionWhereInput = { practice: true, type: { in: PRACTICE_TYPES } };

/** Most practice answers read for one weak-topic list: the latest ones. */
const PRACTICE_HISTORY_LIMIT = 3_000;
/** Most marked tests read for one weak-topic list: the latest ones. */
const TEST_HISTORY_LIMIT = 100;

const keyOf = (subjectId: string | null | undefined, topic: string) => `${subjectId ?? ''}|${topicName(topic)}`;

/** A topic as a filter: "General" also matches questions saved without a topic. */
export const topicFilter = (topic: string): Prisma.QuestionWhereInput =>
  topic === 'General' ? { topic: { in: ['', 'General'] } } : { topic };

export async function practiceCatalog(db: TenantClient): Promise<PracticeCatalog> {
  const groups = await db.question.groupBy({
    by: ['subjectId', 'topic'],
    where: practisable,
    _count: { _all: true },
  });
  const ids = [...new Set(groups.flatMap((group) => (group.subjectId ? [group.subjectId] : [])))];
  const subjects = ids.length > 0 ? await db.subject.findMany({ where: { id: { in: ids } } }) : [];
  const nameOf = new Map(subjects.map((subject) => [subject.id, subject.name]));

  const bySubject = new Map<string, PracticeCatalog['subjects'][number]>();
  for (const group of groups) {
    const id = group.subjectId ?? null;
    const entry = bySubject.get(id ?? '') ?? {
      id,
      name: sectionName(id ? nameOf.get(id) : null),
      questionCount: 0,
      topics: [],
    };
    entry.questionCount += group._count._all;
    const topic = topicName(group.topic);
    const existing = entry.topics.find((candidate) => candidate.name === topic);
    if (existing) existing.questionCount += group._count._all;
    else entry.topics.push({ name: topic, questionCount: group._count._all });
    bySubject.set(id ?? '', entry);
  }
  const list = [...bySubject.values()];
  for (const entry of list) entry.topics.sort((a, b) => a.name.localeCompare(b.name));
  return { subjects: list.sort((a, b) => a.name.localeCompare(b.name)) };
}

/** Random order without bias (Fisher-Yates). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other]!, copy[index]!];
  }
  return copy;
}

const practiceInclude = { subject: true } satisfies Prisma.QuestionInclude;
type PracticeRow = Prisma.QuestionGetPayload<{ include: typeof practiceInclude }>;

/** A question as a student practises it: never the answer. */
export const toPracticeQuestion = (row: PracticeRow): PracticeQuestion => ({
  id: row.id,
  type: row.type,
  text: row.text,
  options: asOptions(row.options),
  subject: row.subject?.name ?? null,
  topic: row.topic,
  image: questionImagePath(row),
});

export async function pickPracticeQuestions(db: TenantClient, where: Prisma.QuestionWhereInput, count: number) {
  const ids = await db.question.findMany({ where: { AND: [practisable, where] }, select: { id: true } });
  const picked = shuffle(ids.map((row) => row.id)).slice(0, count);
  if (picked.length === 0) return [];
  const rows = await db.question.findMany({ where: { id: { in: picked } }, include: practiceInclude });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return picked.flatMap((id) => {
    const row = byId.get(id);
    return row ? [toPracticeQuestion(row)] : [];
  });
}

interface Tally {
  subjectId: string | null;
  subject: string;
  topic: string;
  answered: number;
  correct: number;
  fromTests: number;
  fromPractice: number;
}

/**
 * Every topic a student has met, in marked tests and in practice, weakest first. A topic is
 * weak below WEAK_TOPIC_ACCURACY per cent right; blanks in a test count as not right.
 */
export async function weakTopicsOf(db: TenantClient, studentMembershipId: string): Promise<WeakTopic[]> {
  const [attempts, practice, available] = await Promise.all([
    db.attempt.findMany({
      where: { studentMembershipId, status: 'GRADED' },
      orderBy: { submittedAt: 'desc' },
      take: TEST_HISTORY_LIMIT,
      include: attemptInclude,
    }),
    db.practiceAnswer.findMany({
      where: { studentMembershipId },
      orderBy: { answeredAt: 'desc' },
      take: PRACTICE_HISTORY_LIMIT,
      include: { question: { include: { subject: true } } },
    }),
    db.question.groupBy({ by: ['subjectId', 'topic'], where: practisable, _count: { _all: true } }),
  ]);

  const tallies = new Map<string, Tally>();
  const tallyFor = (subjectId: string | null, subject: string, topic: string) => {
    const key = keyOf(subjectId, topic);
    const existing = tallies.get(key);
    if (existing) return existing;
    const created: Tally = { subjectId, subject, topic: topicName(topic), answered: 0, correct: 0, fromTests: 0, fromPractice: 0 };
    tallies.set(key, created);
    return created;
  };

  for (const attempt of attempts) {
    for (const result of resultsOf(attempt)) {
      if (result.outcome === 'PENDING') continue;
      const tally = tallyFor(result.subjectId ?? null, result.section, result.topic);
      tally.answered += 1;
      tally.fromTests += 1;
      if (result.outcome === 'CORRECT') tally.correct += 1;
    }
  }
  for (const answer of practice) {
    const question = answer.question;
    const tally = tallyFor(question.subjectId, sectionName(question.subject?.name), question.topic);
    tally.answered += 1;
    tally.fromPractice += 1;
    if (answer.correct) tally.correct += 1;
  }

  const practiceCount = new Map<string, number>();
  for (const group of available) {
    const key = keyOf(group.subjectId, group.topic);
    practiceCount.set(key, (practiceCount.get(key) ?? 0) + group._count._all);
  }

  return [...tallies.entries()]
    .map(([key, tally]) => {
      const accuracy = tally.answered > 0 ? Math.round((tally.correct / tally.answered) * 1000) / 10 : 0;
      return { ...tally, accuracy, practiceQuestions: practiceCount.get(key) ?? 0, weak: accuracy < WEAK_TOPIC_ACCURACY };
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.answered - a.answered || a.topic.localeCompare(b.topic));
}
