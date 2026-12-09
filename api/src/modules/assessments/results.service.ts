// The class results of one assessment: rank list with section scores and topic accuracy.
import type { AssessmentResults } from '../../contracts/index.js';
import type { AssessmentRow } from './assessments.service.js';
import { count, resultsOf, type AttemptRow } from './attempts.service.js';
import { breakdown, sectionName, standing, type QuestionResult } from './scoring.js';

/** `rows` are the handed-in attempts, best score first. */
export function buildResults(assessment: AssessmentRow, rows: AttemptRow[]): AssessmentResults {
  const scores = rows.flatMap((row) => (row.status === 'GRADED' && row.score !== null ? [row.score] : []));
  const sections: string[] = [];
  for (const link of assessment.questions) {
    const name = sectionName(link.question.subject?.name);
    if (!sections.includes(name)) sections.push(name);
  }

  const everyone: QuestionResult[] = [];
  return {
    assessment: {
      id: assessment.id,
      title: assessment.title,
      maxScore: assessment.questions.reduce((sum, link) => sum + link.points, 0),
    },
    sections,
    rows: rows.map((row) => {
      const results = resultsOf(row);
      const graded = row.status === 'GRADED' && row.score !== null;
      if (graded) everyone.push(...results);
      const bySection = breakdown(results, (result) => result.section);
      const place = graded ? standing(row.score!, scores) : null;
      return {
        attemptId: row.id,
        rank: place?.rank ?? null,
        percentile: place?.percentile ?? null,
        student: { membershipId: row.student.id, fullName: row.student.user.fullName, email: row.student.user.email },
        status: row.status,
        score: row.score,
        maxScore: row.maxScore,
        correct: count(results, 'CORRECT'),
        wrong: count(results, 'WRONG'),
        unanswered: count(results, 'UNANSWERED'),
        sectionScores: sections.map((name) => bySection.get(name)?.score ?? 0),
      };
    }),
    topics: (() => {
      const subjectOf = new Map(everyone.map((result) => [result.topic, result.section]));
      return [...breakdown(everyone, (result) => result.topic).values()]
        .map((topic) => {
          const attempted = topic.correct + topic.wrong;
          return {
            ...topic,
            subject: subjectOf.get(topic.name) ?? 'General',
            accuracy: attempted > 0 ? Math.round((topic.correct / attempted) * 100) : 0,
          };
        })
        .sort((a, b) => a.accuracy - b.accuracy);
    })(),
    average: scores.length > 0 ? Math.round((scores.reduce((sum, value) => sum + value, 0) / scores.length) * 10) / 10 : null,
    highest: scores.length > 0 ? Math.max(...scores) : null,
  };
}
