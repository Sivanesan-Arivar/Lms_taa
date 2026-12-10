# Walkthrough from the start: system administrator to parent

One complete pass through the Thamarai Achievers Academy LMS, in the order it is used: the
system administrator gives the academy an administrator; the academy administrator creates
users, the academic year, a class, a quiz and homework; the student does the work; the
administrator marks it; the student and the parent see the results.

Every step and screenshot was recorded in Chrome on a freshly installed `lms2` stack
(10 December 2026). Names, emails and passwords below are demo values; use your own.

| Part | Who | What happens |
|---|---|---|
| [1](#1-start-the-app) | — | Start the app and create the first accounts |
| [2](#2-system-administrator-give-the-academy-an-administrator) | System administrator | Add an administrator to Thamarai Achievers Academy |
| [3](#3-academy-administrator-sign-in) | Academy administrator | Sign in |
| [4](#4-create-users) | Academy administrator | Create a teacher, a student and a parent |
| [5](#5-link-the-parent-to-the-student) | Academy administrator | Link the parent to the student |
| [6](#6-academic-year-and-subject) | Academy administrator | Academic year 2026/27 and subject Mathematics |
| [7](#7-class) | Academy administrator | Class Grade 10 A with its student and teacher |
| [8](#8-questions) | Academy administrator | Two questions in the question bank |
| [9](#9-quiz) | Academy administrator | A quiz for Grade 10 A, published |
| [10](#10-homework) | Academy administrator | A homework for Grade 10 A, published |
| [11](#11-student-take-the-quiz-and-hand-in-the-homework) | Student | Take the quiz, hand in the homework |
| [12](#12-marking) | Academy administrator | Mark the written answer and the homework |
| [13](#13-student-see-the-results) | Student | See the marks and feedback |
| [14](#14-parent-see-the-childs-progress) | Parent | See the child's results and coursework |

---

## 1. Start the app

From the repository root, with Docker running and `.env` filled in (see
[README.md](README.md#installation) for a first install):

```bash
docker compose up -d                                            # or: docker compose -p lms2 up -d
docker compose run --rm api node dist/scripts/seed.js --demo    # first time only
```

This creates the system administrator (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env`)
and the academy **Thamarai Achievers Academy** with one demo account of each role. The
addresses:

| What | Address |
|---|---|
| Administration portal (system admin, academy admins, teachers) | http://localhost:5173 |
| Website, with Student Login and Parent Login | http://localhost:5170 |
| Test mailbox for invitation emails | http://localhost:8025 |

## 2. System administrator: give the academy an administrator

Open http://localhost:5173, enter the system administrator's email and password and press
**Sign in**.

![Sign in to the administration portal](doc2-images/01-sign-in.png)

The system administrator lands on **Academies**. The menu holds only the platform sections:
Academies, Website and My Account. Thamarai Achievers Academy has **1 administrator** (the
demo one from the seed).

![Academies page](doc2-images/02-academies.png)

Click **Add administrator** on the academy's row. Enter the person's full name, email and a
password of at least 12 characters, then press **Add administrator**.

![Add administrator](doc2-images/03-add-administrator.png)

The window closes and the column now reads **2 administrators**. Click it to see everyone with
their email and status.

![The academy's administrators](doc2-images/04-administrators-list.png)

## 3. Academy administrator: sign in

The new administrator, **Priya Walkthrough**, signs in at the same address with the email and
password from step 2. She lands on the **Dashboard**: shortcuts for everyday tasks and counts of
students, teachers, classes and work to mark, all limited to her academy.

![Academy administrator's dashboard](doc2-images/05-dashboard.png)

## 4. Create users

Open **Users** and click **Add user** for each person:

| Field | What to enter |
|---|---|
| Full name, Email | As they should appear; the email is their sign-in |
| Role | Academy administrator, Teacher, Student or Guardian (parent) |
| Initial password *(optional)* | Leave empty to email them a link to set their own (best for teachers); or give one of at least 12 characters |

**Teacher**: Meena Raghavan, `meena.teacher@thamarai.example`, no password, so she receives an
invitation email (in development it lands in Mailpit, http://localhost:8025).

![Adding a teacher](doc2-images/06-add-teacher.png)

**Student**: Arjun Kumar, `arjun.student@thamarai.example`, with an initial password.

![Adding a student](doc2-images/07-add-student.png)

**Parent**: Lakshmi Kumar, `lakshmi.parent@thamarai.example`, role *Guardian*, with an initial
password. All three are listed as *Active*.

![Users after adding three people](doc2-images/08-users-added.png)

## 5. Link the parent to the student

A parent sees only the children linked to them. Under **Guardian links** click **Link guardian
to student**, choose Lakshmi and Arjun, type the relationship and **Save**.

![Linking the parent to the student](doc2-images/09-link-parent.png)

## 6. Academic year and subject

Open **Academic Setup**. **Add academic year**: name `2026/27`, starts 1 June 2026, ends
30 April 2027.

![Adding the academic year](doc2-images/10-academic-year.png)

**Add subject**: `Mathematics`, short code `MATH`. Questions and courses are organised by
subject. (Terms are optional.)

![Academic year and subject](doc2-images/11-academic-setup-done.png)

## 7. Class

Open **Classes** → **Add class**, choose the year and name it `Grade 10 A`.

![Adding a class](doc2-images/12-add-class.png)

**Students** on the class's row → choose Arjun → **Add to class**.

![Adding the student to the class](doc2-images/13-class-students.png)

**Teachers** on the row → choose Meena → **Assign**. A teacher works only with the classes they
are assigned to.

![Assigning the teacher](doc2-images/14-class-teachers.png)

![The class with its student and teacher](doc2-images/15-classes-done.png)

## 8. Questions

Open **Question Bank** → **Add question**. Each question has a kind, an optional subject and
topic (used for "topics to revise"), the marks, and its answer.

*What is 7 x 8?*: **One correct answer**, Mathematics, topic Multiplication, 2 marks, choices
54 / 56 / 64 with 56 ticked as correct. Choice questions are marked automatically.

![Adding a multiple-choice question](doc2-images/16-add-question.png)

*Explain in one sentence what a prime number is.*: **Written answer (marked by a teacher)**,
topic Prime numbers, 4 marks.

![The question bank](doc2-images/17-question-bank.png)

## 9. Quiz

Open **Assessments** → **Add assessment**: title `Maths quiz 1`, 30 minutes, no opening or
closing time (it opens at once). Press **Create and add questions**.

![Creating the quiz](doc2-images/18-add-assessment.png)

The quiz page walks through three steps: **Add all 2 Mathematics** questions from the bank,
tick **Grade 10 A** and **Save classes**, then **Publish to students**.

![The quiz with its questions and class](doc2-images/19-assessment-questions.png)

## 10. Homework

Open **Assignments** → **Add assignment**: title, instructions, due date and points (10), then
**Save**.

![Creating the homework](doc2-images/20-add-homework.png)

**Open** it, tick **Grade 10 A** and press **Publish**.

![The homework, published](doc2-images/21-homework-published.png)

## 11. Student: take the quiz and hand in the homework

Arjun opens the website, http://localhost:5170, chooses **Student Login** and signs in.

![Student Login on the website](doc2-images/22-student-login.png)

His dashboard shows what is waiting and coming up: the homework due on 20 December, and his
class.

![Student dashboard](doc2-images/23-student-dashboard.png)

**Exams & Quizzes** → **Start**. The clock starts; every answer is saved as he goes.

![Taking the quiz](doc2-images/24-student-takes-quiz.png)

**Hand in** → **Yes, hand in**. The choice question is marked at once; the written answer
waits for a teacher.

![Quiz handed in, waiting for marks](doc2-images/25-quiz-handed-in.png)

**Assignments** → **Hand in work**, type the answer and press **Hand in**. He can change it
until it is marked.

![Handing in the homework](doc2-images/26-hand-in-homework.png)

## 12. Marking

Back in the administration portal, **Marking** lists everything waiting: here **2 waiting**,
one quiz and one homework.

![Marking page](doc2-images/27-marking.png)

**Mark answers** on the quiz opens Arjun's attempt, showing only the answers that need a
teacher. **Full marks** (or type the marks) → **Save marks**. The total becomes **6 / 6** and
the attempt *Marked*.

![Marking the written answer](doc2-images/28-mark-answer.png)

**Mark homework** opens each piece handed in: give points and optional feedback → **Save
mark**.

![Marking the homework](doc2-images/29-mark-homework.png)

When everything is done the page says **Nothing is waiting to be marked**.

![Everything marked](doc2-images/30-marking-done.png)

## 13. Student: see the results

**Results** shows the quiz as **6 / 6, 100%**, with the answer key now visible.

![Student results](doc2-images/31-student-results.png)

**Assignments** shows the homework **Marked 10/10** with the teacher's feedback.

![Homework marked, with feedback](doc2-images/32-student-homework-marked.png)

## 14. Parent: see the child's progress

Lakshmi opens http://localhost:5170, chooses **Parent Login** and signs in.

![Parent Login on the website](doc2-images/33-parent-login.png)

Her overview shows Arjun, his class, attendance, marked results and what is coming up.

![Parent overview](doc2-images/34-parent-dashboard.png)

**Results**: the quiz at 6 / 6, and *Topics to revise* built from the question topics.

![Parent: results and topics](doc2-images/35-parent-results.png)

**Coursework**: the homework, its mark and the teacher's feedback.

![Parent: coursework](doc2-images/36-parent-coursework.png)

---

## Notes

- A fault found while recording the first version of this walkthrough is fixed: opening
  **Teachers** on a class with no teachers showed "Something went wrong" (part 7 now opens
  cleanly with "No teacher assigned yet").
- Still open: saving an academic year with both dates missing shows "Invalid ISO date" twice
  without naming the field; the date pickers normally prevent it.
