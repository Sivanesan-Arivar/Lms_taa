# Phase 5 report: question bank and assessments

Status: complete and running in the local Docker stack. Built together with Phase 6, which
shares its migration.

## What changed, by part

| Part | Change |
| --- | --- |
| Database schema | New tables `questions`, `assessments`, `assessment_questions`, `assessment_classes` and enums `QuestionType`, `AssessmentStatus` (migration `20261204094842_assessments`). Composite `(academy_id, id)` foreign keys throughout. Checks: points at least 1, time limit 1 to 600 minutes, closing time after opening time. |
| Backend module | New `api/src/modules/assessments`: question bank and assessment building. |
| Administration portal | "Question Bank" (write, edit, delete questions with their answer key) and "Assessments" (create, set time limit and opening window, choose and order questions, choose classes, publish). For academy administrators and teachers. |
| Student and guardian portals | No Phase 5 screens; students meet assessments in Phase 6. |
| Docker services | `api` and the three portals rebuilt; `migrate` run once. |

## Rules the API enforces

- Four kinds of question: one correct answer, several correct answers, true or false, written
  answer. The answer key is validated when the question is saved (at least two choices, a
  correct answer marked, exactly one for single-answer kinds).
- The answer key is returned only to staff. No student endpoint returns it before the
  student's own attempt is fully marked.
- A question used by a published assessment cannot be edited or deleted. A question used by
  any assessment cannot be deleted.
- An assessment cannot be published without questions. Its questions and classes must belong
  to the same academy, or the request answers 404.
- Each question's points are copied into the assessment when it is added, so later edits to
  the bank do not change an assessment's total.

## Verification

| Check | Result |
| --- | --- |
| API integration tests | 83 pass in total; 5 of the 11 new ones cover this phase: answer-key validation, the bank closed to students and other academies, locking of used questions, publishing rules, question order and totals. |
| Portal tests and type checks | pass (admin 17, student 15, guardian 12) |
| Live check | A teacher created two questions and an assessment for the demo class and published it through the running API. |

## Known limits

- The bank lists the first 100 questions and has no search or filter by subject yet.
- No question import, images in questions, or random selection from a pool.
- Any teacher can edit any question or assessment of their academy.
