# Phase 7 report: attendance, assignments and calendar

Status: complete and running in the local Docker stack.

## What changed, by part

| Part | Change |
| --- | --- |
| Database schema | Migration `20261204100315_school_life`: tables `attendance_sessions`, `attendance_records`, `assignments`, `assignment_classes`, `submissions`, `calendar_events` and enum `AttendanceStatus`. Composite `(academy_id, id)` foreign keys throughout. One register per class per day and one submission per student per assignment (unique indexes). Checks: points between 0 and the maximum, maximum at least 1, an event cannot end before it starts. |
| Backend module | New `api/src/modules/schoollife`: class registers, assignments with submissions and marking, calendar events, and a combined calendar. |
| Administration portal | "Attendance" (pick a class and a day, mark each student, save or correct), "Assignments" (create, choose classes, publish, read and mark handed-in work), "Calendar" (events plus a "coming up" list). For academy administrators and teachers. |
| Student portal | "Assignments" (write an answer, attach a file, see the mark and feedback), "Attendance" (rate and day-by-day record), "Calendar". |
| Guardian portal | No Phase 7 screens; the same data reaches guardians in Phase 8. |
| Docker services | `api`, `admin-web` and `student-web` rebuilt; `migrate` run once. |

## Rules the API enforces

- A register can list only students of that class, and not for a future day. Saving again
  replaces each student's mark instead of adding a second one.
- A student sees an assignment only when it is published for one of their classes.
- A submission needs text or a file. It can be changed until it is marked; after that it is
  fixed. Work handed in after the due time is flagged as late, not refused.
- A mark cannot exceed the assignment's points, and the points cannot be lowered below a mark
  already given. An assignment with submissions cannot be deleted.
- A submitted file is stored like lesson media (allowed types only, size limit, stored under
  the academy's folder with a random name) and can be downloaded only by staff of the academy
  or the student who handed it in.
- The calendar joins events, assignment due times and assessment openings. A student gets only
  whole-academy events and items of their own classes.

## Verification

| Check | Result |
| --- | --- |
| API integration tests | 6 new for this module: register saved and corrected without duplicates; students outside the class, future days, students and other academies refused; hand-in, file attachment, marking and the student's view; draft or other-class assignments hidden; submitted files private; calendar filtered by class and academy. |
| Administration portal tests | New: the register sends exactly the chosen marks with the CSRF token. |
| Student portal tests | New: handing in an answer; the attendance record. |
| Live check against the running containers | A teacher took a register, published an assignment and added an event. The student saw the assignment, handed in text and a PDF, the teacher gave 17 of 20 with feedback, and the student saw both. A guardian's request for the submitted file answered 403. |

## Known limits

- Attendance is per class per day, not per lesson or period.
- One file per submission; a new file replaces the earlier one.
- Notifications (for example "an assignment was marked") are not built. The Phase 0 plan
  listed them under this phase; the menu entries that pointed to them have been removed
  instead of left as placeholders.
- The calendar is a dated list, not a month grid.
