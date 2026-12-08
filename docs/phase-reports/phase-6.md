# Phase 6 report: timed examinations and grading

Status: complete and running in the local Docker stack.

## What changed, by part

| Part | Change |
| --- | --- |
| Database schema | New tables `attempts` and `attempt_answers` and enum `AttemptStatus`, in the Phase 5 migration `20261204094842_assessments`. One attempt per student per assessment (unique index). Checks: score between 0 and the maximum, marks not negative. |
| Backend module | `api/src/modules/assessments`: starting an attempt, saving answers, handing in, automatic marking, teacher marking, results. |
| Student portal | "Exams & Quizzes" (what is open, upcoming, closed, in progress or marked), the exam screen with a countdown, and "Results". |
| Administration portal | Each assessment lists students' work; "Grading" lists assessments with work waiting; a marking screen shows every answer against the key and takes marks for written answers. |
| Guardian portal | No new screens (children's results arrive in Phase 8). |
| Docker services | `api` and the three portals rebuilt. |

## How time is enforced

- The deadline is fixed in the database when the attempt starts (start time plus the time
  limit). The browser's countdown is only a display, corrected by the server's clock sent with
  each response.
- The API refuses an answer that arrives more than 5 seconds after the deadline and closes the
  attempt at that moment. Answers saved in time still count.
- An attempt that was abandoned is closed the next time the student or a teacher looks at it.
- Starting twice returns the same attempt with the same deadline; refreshing the page never
  restarts the clock. An attempt can be started only inside the opening window.
- Written answers are saved shortly after typing stops, and choices at once, so little is lost
  if the connection or the time runs out.

## How marking works

- On hand-in every choice question is marked: full points when the selection is exactly the
  correct set, otherwise zero. A blank answer scores zero.
- Written answers wait for a teacher. Until they are marked the attempt shows "handed in" and
  no score.
- A teacher can mark only written answers and never above the question's points. When the last
  one is marked the total is calculated and the student sees marks and correct answers.
- Once a student has started, the assessment's questions, time limit and status are fixed.

## Verification

| Check | Result |
| --- | --- |
| API integration tests | 83 pass in total. This phase: the answer key never appears while an attempt is open, automatic and manual marking with the expected total, refusal of late answers with automatic hand-in, closing of abandoned attempts, the opening window and class assignment, attempts private to their student and academy, students refused the staff view. |
| Student portal tests | 15 pass; 3 new: countdown, saving an answer with the CSRF token, hand-in only after confirmation, automatic hand-in at zero, marks and correct answers shown only when marked. |
| Live check against the running containers | A teacher published a two-question quiz. The student started it (no answer key in the response), answered, handed in and saw "handed in" with no score. The teacher saw one attempt to mark, gave 3 of 3, and both then saw 5 / 5 with per-question marks. The student's request for the staff view answered 403. |

## Known limits

- One attempt per student; no retakes or per-student extra time.
- A student cannot be stopped from opening other tabs or applications; there is no lockdown
  or proctoring.
- Partial credit is not given for several-answer questions.
- The exam screens were verified by component tests and by requests against the live API, not
  by a click-through in a browser.
