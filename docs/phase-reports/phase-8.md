# Phase 8 report: guardian portal and reports

Status: complete and running in the local Docker stack.

## What changed, by part

| Part | Change |
| --- | --- |
| Database schema | None. This phase only reads what earlier phases store. |
| Backend module | New `api/src/modules/reports`: one student's overview (for the student, and for a linked guardian), the academy summary and the class report. It reuses the readers of the courses and school-life modules, so a guardian sees exactly what the student sees. |
| Guardian portal | Now a working portal: "Overview", "Attendance", "Results", "Coursework" and "Calendar" for the linked child, with a chooser when more than one child is linked, and "Profile & Settings". |
| Administration portal | "Reports" (academy numbers and a per-student class report). The dashboard shows the same numbers instead of the delivery plan. "My Account" lets every user change their password. |
| Student portal | The dashboard shows the student's own numbers and what is coming up. "Profile & Settings" added. |
| Docker services | `api` and the three portals rebuilt. No migration. |

## Rules the API enforces

- `GET /guardian/children/:id/overview` looks for a link between the signed-in guardian's own
  membership and the requested student. Without one the answer is 404, whether the student is
  unlinked, in another academy, or does not exist. Removing the link closes the view at once.
- The overview contains attendance, assignments with marks and feedback, handed-in assessments
  (with a score only once fully marked), published courses and the next 30 days. It never
  contains answer keys, the student's answers, or anything about other students.
- Reports are for academy administrators and teachers of the same academy. Averages count
  marked work only; attendance counts "present" and "late" as attended.
- The role checks are separate per endpoint: a student cannot call the guardian route, a
  guardian cannot call the student or staff routes.

## Verification

| Check | Result |
| --- | --- |
| API integration tests | 6 new, 95 in total: student and linked guardian get the same overview with no answer key; unlinked student, other academy and removed link answer 404; each role is kept to its own endpoint; summary numbers do not leak between academies; class report figures; reports closed to students, guardians and other academies. |
| Guardian portal tests | 4 new, 13 in total: the child's overview, marks only for marked work, switching between two children, and no request about a student when none is linked. |
| Administration and student portal tests | 19 and 15 pass. |
| Live check against the running containers | An administrator linked the guardian to the student. The guardian's overview showed 100% attendance, "Algebra quiz 1" 5/5, "Essay on rivers" 17/20 and two upcoming items. The same request from a guardian of the other academy answered 404, from a student 403. The class report showed 100% for assessments and 85% for assignments. |
| Browser check | Signed in to the guardian, administration and student portals and looked at the overview, the attendance register and the assignment page. |

## What this completes from the definition of done

A student took and handed in an assessment in `student-web` (Phase 6), a teacher marked it in
`admin-web` (Phase 6), and a guardian now sees that result for the linked child in
`guardian-web`.

## Known limits

- Guardians see everything listed above for a linked child. A per-academy policy that hides
  some of it (planned in Phase 0 as "policy settings") is not built.
- No announcements or notifications. Whole-academy calendar events are the nearest thing.
- Guardians cannot download the child's submitted files or lesson media.
- Reports are on screen only; there is no export to a file.
