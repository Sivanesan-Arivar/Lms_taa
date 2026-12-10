# Academy administrator walkthrough: users, academic year, subjects and classes

A step-by-step guide for an **academy administrator** at Thamarai Achievers Academy, from
signing in to having a class with a teacher, a student and a parent. Every step and screenshot
below was recorded in Chrome on the local `lms2` stack (see [docs.md](docs.md) for how to run it).

The order matters: users first, then the academic year, then classes (a class belongs to a
year, and only existing students and teachers can be put in it).

| Step | Where | What you end up with |
|---|---|---|
| 1 | Sign in | You are in the Administration Portal |
| 2 | Users | A teacher, a student and a parent |
| 3 | Users → Guardian links | The parent can see their child |
| 4 | Academic Setup | Academic year 2026/27 and the subject Mathematics |
| 5 | Classes | Class Grade 10 A with its student and teacher |
| 6 | Marking | The student's exam answer and homework marked, with feedback |

---

## 0. Before you start: get an administrator account

The **system administrator** creates academy administrators: *Academies* → **Add
administrator** on the academy's row → full name, email and a password of at least 12
characters. The new administrator appears in the *Administrators* column straight away.

For this walkthrough the administrator is **Priya Walkthrough**
(`priya.admin@thamarai.example`).

## 1. Sign in

Open the Administration Portal at http://localhost:5173, enter your email and password and
press **Sign in**.

![Sign-in page](doc2-images/01-sign-in.png)

You land on the **Dashboard**: quick links for everyday tasks and counts of students,
teachers, guardians, classes and work to mark. Everything you see is limited to your own
academy.

![Dashboard](doc2-images/02-dashboard.png)

## 2. Create users

Open **Users** in the menu. The list shows everyone in the academy with their role and status.

![Users page](doc2-images/03-users.png)

Click **Add user**, fill in the window and press **Save**:

| Field | What to enter |
|---|---|
| Full name | The person's name as it should appear everywhere |
| Email | Their sign-in email; must be unique |
| Role | Academy administrator, Teacher, Student or Guardian (parent) |
| Initial password *(optional)* | Leave empty to email them a link to set their own password (best for teachers and staff). Or type one of at least 12 characters to hand over yourself. |

**A teacher**: Meena Raghavan, `meena.teacher@thamarai.example`, role *Teacher*, password left
empty, so she is emailed an invitation link (valid for 72 hours).

![Adding a teacher](doc2-images/04-add-teacher.png)

**A student**: Arjun Kumar, `arjun.student@thamarai.example`, role *Student*, with an initial
password so he can sign in straight away.

![Adding a student](doc2-images/05-add-student.png)

**A parent**: Lakshmi Kumar, `lakshmi.parent@thamarai.example`, role *Guardian*, with an
initial password.

Each person appears in the list as soon as you save, with the status *Active*. Use
**Suspend** on a row to block someone without deleting them.

![All three users added](doc2-images/06-users-added.png)

> Many students at once? **Import students** on the same page takes a spreadsheet.

## 3. Link the parent to the student

A parent sees only the children linked to them. Further down the Users page, under **Guardian
links**, click **Link guardian to student**, choose the guardian and the student, type the
relationship (Mother, Father, Guardian…) and press **Save**.

![Linking a parent to a student](doc2-images/07-link-parent.png)

## 4. Academic year and subjects

Open **Academic Setup**.

**Academic year**: click **Add academic year**, give it a name (for example `2026/27`) and its
start and end dates, then **Save**. Classes and terms belong to a year, so this comes first.

![Adding an academic year](doc2-images/08-academic-year.png)

**Subject**: click **Add subject**, enter a name (`Mathematics`) and an optional short code
(`MATH`), then **Save**. Courses, the question bank and assessments are built on subjects.

**Terms** (optional) divide a year into periods: **Add term**, choose the year and the dates.

![Academic year and subject created](doc2-images/09-academic-setup-done.png)

## 5. Classes

Open **Classes** and click **Add class**. Choose the academic year and type the class name
(for example `Grade 10 A`), then **Save**.

![Adding a class](doc2-images/10-add-class.png)

**Put students in the class**: click **Students** on the class's row, pick the student under
*Add a student* and press **Add to class**. The count in the window and in the table goes up
at once; **Remove** takes a student out again.

![Adding a student to the class](doc2-images/11-class-students.png)

**Assign the teacher**: click **Teachers** on the row, pick the teacher under *Assign a
teacher* and press **Assign**. A teacher sees and teaches only the classes they are assigned to.

![Assigning a teacher](doc2-images/12-class-teachers.png)

The class list now shows each class with its year, number of students and teachers.

![Classes with students and teachers](doc2-images/13-classes-done.png)

## 6. Marking

**Marking** collects everything students have handed in that needs a teacher. Choice
questions in exams and quizzes are marked automatically when the student hands in; written
answers and homework wait here.

For this check, a quiz *Maths quiz 1* (one multiple-choice question worth 2, one written
answer worth 4) and a homework *Homework: prime numbers* (10 points) were set for Grade 10 A,
and Arjun took the quiz and handed in the homework.

The page shows how much is waiting, with **Start marking** to go straight to the first piece,
and one row per quiz and per homework.

![Marking page with work waiting](doc2-images/14-marking.png)

**A written exam answer**: only the answers that need a teacher are shown (the choice
question already has its 2 marks). Type the marks or use **Full marks** / **0**, then **Save
marks**, or **Save and mark next** to move to the next student. The total updates at once
(here 6 / 6) and the attempt changes to *Marked*.

![Marking a written answer](doc2-images/15-mark-answer.png)

**Homework**: read what was handed in, give points (up to the homework's maximum) and
optional feedback, then **Save mark**.

![Marking homework](doc2-images/16-mark-homework.png)

When everything is done the page says **Nothing is waiting to be marked** and each row shows
*All marked*.

![Everything marked](doc2-images/17-marking-done.png)

The student sees the result straight away: Arjun's quiz shows *Marked, 6 / 6* with the answer
key, and his homework shows 10 points and the feedback. A parent linked to him sees the same
results in the parent portal.

## What each person can do now

| Person | Signs in at | Sees |
|---|---|---|
| Meena (teacher) | http://localhost:5173, after setting her password from the email | Her classes, courses, attendance, marking |
| Arjun (student) | http://localhost:5170 → **Student Login** | His class's courses, assignments, exams, results, attendance |
| Lakshmi (parent) | http://localhost:5170 → **Parent Login** | Arjun's attendance, results, coursework and calendar |

In development, invitation and password emails are caught by Mailpit at
http://localhost:8025 instead of being delivered.

## Problems found during this walkthrough

| Problem | Status |
|---|---|
| Opening **Teachers** on a class with no teachers yet showed "Something went wrong. Try again." The API answered the empty list with `pageSize: 0`, which the portal rejects. | **Fixed**: the API now reports `pageSize` of at least 1; covered by an integration test. |
| Saving an academic year with both dates missing shows "Invalid ISO date. Invalid ISO date" without saying which field. | Open: the browser's date picker normally prevents this; the message could name the field. |
