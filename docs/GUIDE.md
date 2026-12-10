# Thamarai Achievers Academy LMS: complete guide

This guide explains the whole system: what each part is, how to run it, how students, parents,
teachers and administrators use it, how the public website is managed, how it is kept secure,
and how to deploy, test and troubleshoot it.

What to do before going live, and what to build next, is in [NEXT-STEPS.md](NEXT-STEPS.md).

For deeper detail, see [architecture.md](architecture.md) (design) and
[deployment.md](deployment.md) (servers, backups, restores). What each build phase delivered is
in [phase-reports/](phase-reports/).

---

## Contents

1. [The system at a glance](#1-the-system-at-a-glance)
2. [Running it on your computer](#2-running-it-on-your-computer)
3. [Accounts and signing in](#3-accounts-and-signing-in)
4. [The public website](#4-the-public-website)
5. [Student flow](#5-student-flow)
6. [Parent flow](#6-parent-flow)
7. [Teacher and academy administrator flow](#7-teacher-and-academy-administrator-flow)
8. [Platform administrator flow](#8-platform-administrator-flow)
9. [Managing the website (Website editor)](#9-managing-the-website-website-editor)
10. [Phones, tablets and desktops](#10-phones-tablets-and-desktops)
11. [Security](#11-security)
12. [Settings](#12-settings)
13. [Going live](#13-going-live)
14. [Tests](#14-tests)
15. [Troubleshooting](#15-troubleshooting)
16. [Before launch: checklist](#16-before-launch-checklist)
17. [Project layout](#17-project-layout)

---

## 1. The system at a glance

The LMS is five separate applications and a database, each in its own Docker container.

| Part | Who uses it | Local address | Folder |
|---|---|---|---|
| **Website** (with the login page) | everyone: visitors, students, parents | http://localhost:5170 | `welcome-web/` |
| **Student portal** | students | http://localhost:5174 | `student-web/` |
| **Guardian portal** | parents and guardians | http://localhost:5175 | `guardian-web/` |
| **Administration portal** | teachers, academy administrators, the platform administrator | http://localhost:5173 | `admin-web/` |
| **API** | all of the above (never visited directly) | http://localhost:4000/api/v1 | `api/` |
| **Database** (PostgreSQL 17) | the API only | 127.0.0.1:5432 | Docker volume `lms_pgdata` |
| **Mail catcher** (development only) | developers, to read password-reset emails | http://localhost:8025 | `mailpit` service |

How they fit together:

```text
                    Visitor / student / parent                 Teacher / administrator
                               |                                          |
                               v                                          v
   +----------------------------------------------+        +--------------------------+
   |  Website  (5170)                             |        |  Administration portal   |
   |  home page + /login (Student | Parent)       |        |  (5173), own staff login |
   +----------------------------------------------+        +--------------------------+
          | after sign-in, sent to:                                       |
          v                         v                                     |
   +----------------+      +-----------------+                            |
   | Student portal |      | Guardian portal |                            |
   |     (5174)     |      |     (5175)      |                            |
   +----------------+      +-----------------+                            |
          |                         |                                     |
          +------------+------------+-------------------------------------+
                       v
              +-----------------+         +------------------+
              |   API (4000)    | ------> |  PostgreSQL       |
              | the only way in |         |  + uploaded files |
              +-----------------+         +------------------+
```

Key ideas:

- **The API is the only thing that touches the database and the uploaded files.** The website
  and the portals only talk to the API.
- **Multi-tenant:** every record belongs to one academy. The API works out the academy from the
  signed-in session, never from anything the browser sends.
- **Each portal is a separate project** with its own code, tests and container, so one can be
  changed and redeployed without touching the others.

---

## 2. Running it on your computer

You need Docker with Docker Compose v2. Node.js 22+ is only needed to work on a project outside
Docker.

```bash
cp .env.example .env            # then fill in every CHANGE_ME value
docker compose up -d --build    # builds and starts everything
docker compose ps               # every service "healthy"; "migrate" exits with 0
```

Create the first platform administrator and the demo academies (development only):

```bash
docker compose run --rm api node dist/scripts/seed.js --demo
```

The administrator's email and password come from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`
in `.env`. Every demo user gets the password in `SEED_DEMO_PASSWORD`. Never use `--demo` on a
real server.

Then open http://localhost:5170.

Everyday commands:

```bash
docker compose build student-web               # rebuild one application (do one at a time)
docker compose up -d --no-deps student-web     # replace only its container
docker compose logs -f api                     # API logs
docker compose run --rm migrate                # apply database changes
docker compose down                            # stop everything; data is kept
```

`docker compose down -v` **deletes the database**. Do not use it unless that is what you want.

---

## 3. Accounts and signing in

### Who signs in where

| Person | Signs in at | Lands on |
|---|---|---|
| Student | Website → **Login** → **Student Login** | Student portal dashboard |
| Parent / guardian | Website → **Login** → **Parent Login** | Guardian portal overview |
| Teacher | Administration portal sign-in page (invited by email by the academy administrator) | Administration dashboard |
| Academy administrator | Administration portal sign-in page | Administration dashboard |
| Platform administrator | Administration portal sign-in page | Administration dashboard (Academies, Website) |

Staff (teachers and administrators) **never sign in on the website**: the website login offers only
Student Login and Parent Login, and the API refuses a staff sign-in coming from it. Give staff the
administration portal's own address (for example `admin.<domain>/login`).

The student and guardian portals **have no sign-in page of their own.** Anyone who opens them
without being signed in, opens their old `/login` address, or signs out, is taken to the
website's login page.

### Demo accounts (development only)

Created by `seed.js --demo`. Passwords are in `.env` and are deliberately not written here.

| Email | Role | Password |
|---|---|---|
| `admin@platform.example` | Platform administrator | `SEED_ADMIN_PASSWORD` |
| `academy-admin@north.example` | Academy administrator, Thamarai Achievers Academy | `SEED_DEMO_PASSWORD` |
| `teacher@north.example` | Teacher, Thamarai Achievers Academy | `SEED_DEMO_PASSWORD` |
| `student@north.example` | Student, Thamarai Achievers Academy | `SEED_DEMO_PASSWORD` |
| `guardian@north.example` | Guardian of that student | `SEED_DEMO_PASSWORD` |

A second demo academy, South Academy, has the same set of users (`...@south.example`). It is there to
show that one academy can never see another's data.

### How the login page works

1. The visitor clicks **Login** in the website header.
2. The login page offers **Student Login** and **Parent Login** (Student is chosen by default).
3. They enter their email and password and press **Sign in**.
4. The API checks the password **and** that the account really is a student's (or a parent's).
   A student who picks Parent Login is told: "This is not a parent account. Choose the login that
   matches your account." Nothing is signed in.
5. On success the browser is sent to the matching portal's dashboard.

### New families: applying for admission

1. On the website, **Apply for admission** (header, banner, contact section, or the
   **New student? Apply for admission** button on the login page) opens the form at `/admission`.
2. The parent fills in the student's details, their own name, mobile and email, chooses a
   password, and agrees to be contacted.
3. Sending it creates the application **and the parent's account** (Parent Login). The parent is
   signed in straight away and sees the application under **Admission** in the guardian portal.
4. The academy works the application in the administration portal (**Admissions**, section 7).
5. When the student is admitted, the academy creates the student's account. It is linked to the
   parent, so the child's attendance, results and coursework appear in the parent's portal.

If the email already has an account, the form says so and asks the parent to sign in instead.
Online applications go to the academy named by `ADMISSIONS_ACADEMY_SLUG`; when it is empty,
the form says applications are closed.

### Forgotten passwords

"Forgot password?" on the login page opens the portal's reset page. A reset link is emailed.
In development, emails are caught at http://localhost:8025. The link works once and expires
after 30 minutes.

### Being signed in to several portals at once

Each portal has its own session, so one browser can be signed in to the student, guardian and
administration portals at the same time with different accounts.

---

## 4. The public website

Address: http://localhost:5170 (in production, the main domain).

What a visitor sees, top to bottom. Everything in it is editable in the Website editor
([section 9](#9-managing-the-website-website-editor)).

| Part | What it shows |
|---|---|
| Announcement strip | One line across the top, for example "Admissions are open…", with a link |
| Header, row 1 | Logo, location with Directions link, phone number, **Login** button |
| Header, row 2 | A link to each section of the page, plus extra links such as **Admissions** with an OPEN badge |
| Top banner | Headline, text, two buttons, short points, and coloured goal tiles (NEET, JEE, Foundation, Olympiad and NTSE) |
| Results | Headline figures |
| Courses | A card for each course with who it is for, a badge and an Enquire link |
| Online classroom | What the portals offer: video lessons, tests, assignments, results, attendance, parent access |
| Achievers | Real students and what they achieved (hidden until some are added) |
| Testimonials | What students and parents said (hidden until some are added) |
| FAQs | Questions that open and close |
| Contact | Address, phones, emails, optional hours and map link, an enquiry button |
| Sign-in band | "Already studying with TAA?" with Student Login and Parent Login buttons |
| Footer | Logo, about text, section links, links to the About, Faculty and Gallery pages, login links, extra links, contact, copyright |

**Pages of their own** (each shown in the menu only when switched on in the Website editor):

| Page | What it shows |
|---|---|
| `/about` | The academy's story, an optional picture, highlight figures, mission and vision |
| `/faculty` | A card per teacher: photo (or initials), subject, qualification, experience, a few words; filter by subject |
| `/gallery` | Photos with captions, grouped into albums; click one to view it large (arrow keys move, Esc closes) |

**Search engines and link previews:** every page sets its title, description, keywords and the
picture shown when the link is shared on WhatsApp or Facebook, from the **Search engines** tab.
`/sitemap.xml` and `/robots.txt` are served with the site's own address (set by
`PUBLIC_WELCOME_URL` in development, the domain in production).

If the API cannot be reached, the website still shows: it uses the content it last received, or
the built-in starting content.

---

## 5. Student flow

1. Website → **Login** → **Student Login** → email and password → **Sign in**.
2. **Dashboard**: number of courses, assignments to hand in, marked results, attendance; a
   **Today** card with today's classes (and **Join live class** when one is on); what is coming up
   in the next 30 days; and the student's classes.
   **Connect** (menu, and the bell at the top with the unread count): messages from teachers and
   the office; open one to mark it read, or **Mark all as read**.
3. **Courses**: the published courses of the student's classes. Open one to watch its videos and
   download its files. Under each lesson is a **Doubts** box: type a question and press **Ask
   doubt**. The teacher's answer appears there. Answers to classmates' doubts on the same lesson
   are shown too, without their names. A doubt can be taken back until it is answered.
4. **Study Material**: notes and previous-year papers for the whole academy and for the student's
   own classes, grouped by subject, with tabs for Notes, Previous-year papers and Other. **Open**
   shows or downloads the file.
5. **Assignments**: press **Hand in work** (or **Change your answer**) to write the answer and
   attach a file in a pop-up window; read the teacher's marks and feedback.
6. **Exams & Quizzes**: start a timed test. The deadline is fixed when it starts. Answers are saved
   as they go. Choice questions are marked the moment it is handed in; written answers are
   marked by a teacher.
7. **Results**: every marked test and assignment.
   **Practice**: choose a subject (and a topic) and how many questions; answer one at a time and
   press **Check** to see at once whether it was right and what the right answer is. The
   **My weak topics** tab lists topics weakest first, from marked tests and practice, each with
   **Practise this topic**. The dashboard shows the three weakest as **Topics to revise**.
   Questions may carry a picture (a diagram or a graph), in tests and in practice.
8. **Timetable**: a **Live now** card with **Join live class** and a countdown to the next class;
   **Day** view (choose a day, classes on a timeline with free gaps) and **Week** view.
   **Attendance** and **Calendar**: their record, and a **Month** grid (or **List**) of tests, due
   dates and academy events; pick a day to see what is on.
9. **Profile & Settings**: their details and changing their password.
10. **Sign out** returns to the website's login page.

---

## 6. Parent flow

1. Website → **Login** → **Parent Login** → email and password → **Sign in**.
2. **Overview**: the child's attendance, marked results, assignments not handed in, courses, and
   what is coming up. A parent with more than one linked child chooses which child to see.
3. **Attendance**, **Results**, **Coursework**, **Calendar**: the child's records, read-only.
   **Results** ends with **Topics to revise**: the child's weakest topics from tests and practice.
   A parent who has applied but whose child is not admitted yet sees a link to their application.
4. **Admission**: each application, its stage (Applied → Contacted → Test / visit → Decision) and
   what that stage means. The academy's internal notes are never shown to parents.
5. **Connect** (menu, and the bell at the top): messages from the academy, each marked with the
   child it is about.
6. **Profile & Settings**, and **Sign out** (returns to the website's login page).

A parent sees only children an academy administrator has linked to them, and only that
academy's data.

---

## 7. Teacher and academy administrator flow

Sign in on the administration portal. The dashboard starts with **What would you like to do?**:

| Quick action | Steps |
|---|---|
| **Upload a lesson video** | Courses → create a course → add a lesson → drag a video or file onto it (a progress bar shows the upload) → tick the classes → Publish |
| **Make an exam or quiz** | Assessments → create → write questions (or pick from the question bank) → choose the classes → Publish |
| **Write questions** | Question Bank → add single-choice, multiple-choice, true/false or short written questions to reuse |
| **Mark students' work** | Grading → open a handed-in attempt → mark the written answers |
| **Set an assignment** | Assignments → create → students hand in → mark and give feedback |
| **Take attendance** | Attendance → class and day → Present / Absent / Late / Excused → Save register |

Every **Add** and **Edit** form opens in a pop-up window over the page, with **Cancel** and
**Save** at the bottom: users, classes, subjects, terms, years, courses, lessons, questions,
assessments, assignments, events, academies, guardian links, and **Mark** on handed-in work.
Escape, the × button or a click outside closes it without saving (not while it is saving).

Course and assessment pages show a short checklist ("Add a lesson", "Upload a video or file",
"Tick the classes", "Publish") so it is clear what is left before students can see them.

### Mock tests (NEET / JEE)

- **Questions** have a **topic**, **marks if right** and **marks off if wrong** (presets: NEET +4/−1,
  JEE Main +4/−1, School +1). **Numerical answer** questions take a number, with an allowed
  margin (for example 9.8 ± 0.05). The question's subject is its **section**.
- **Marking:** right = +marks, wrong = −penalty, blank = 0. Written answers are marked by a teacher.
- **Students** see the marking (+4 / −1) on each question, a **question palette** of answered
  questions, subject sections, and **Clear response** (a blank never loses marks). Once marked they
  see **rank, percentile**, right / wrong / blank, a score per subject, and topics to work on first.
- **Staff:** each exam page has **Results and ranks**: the rank list with section scores, topic
  accuracy across the class (weakest first) and **Export to Excel**.
- **Pictures:** a question can carry one picture (PNG, JPEG, WebP or GIF), added in the question
  window. Students see a test question's picture only once they have started that test.
- **Practice:** tick **Students may practise this question**, or press **Open for practice** in
  the Question Bank (allowed even when a published test uses it, to open a past paper after the
  test). Students then see the answer as soon as they answer, so leave it off for questions in a
  test that has not been held yet. Written-answer questions are never used for practice.

### Teachers

- Add a teacher under **Users** with their email and **no password**: they are emailed a link
  (valid 3 days) to set their own. Existing accounts get a notice instead.
- Teachers sign in on the **administration portal's own sign-in page** (the website login is for
  students and parents only). The academy administrator assigns them to classes (Classes →
  **Teachers**).
- **Marking** (menu): everything waiting, exams and homework, oldest first. **Start marking**
  and **Save and mark next** go from one piece of work to the next; **Full marks** / **0** set a mark
  in one tap; "Show only the answers to mark" hides automatically marked questions.

### Import, export, timetable and homework images

- **Import from Excel:** Users → **Import students** (name, email, class, optional password) and
  Question Bank → **Import from Excel** (type, question, options A–F, correct, marks, negative
  marks, margin, subject, topic). Download the template, fill it, choose the file, check the
  preview, import; skipped rows are listed with the reason.
- **Export to Excel:** Users, Admissions, a class report (Reports) and exam results.
- **Timetable** (menu): each class's weekly slots with subject, teacher, room and a **live class
  link**. Students see their week; from ten minutes before an online class a **Join live class**
  button appears.
- **Homework images:** teachers add **Pictures** to a homework; students add **photos of their
  pages** when handing in (up to 10). Teachers see the photos on each hand-in and while marking.

### Study material and doubts

- **Study Material** (menu): press **Upload material**, give a title, subject, kind (Notes,
  Previous-year paper or Other), who it is for (**Every student** or one class), the exam year if
  it is a paper, and choose a PDF or a picture (PNG, JPEG, WebP). Filter by subject and kind; **Open**,
  **Edit** and **Delete** on each item. A subject or class that still holds material cannot be deleted.
- **Doubts** (menu): questions students asked under lessons. **Waiting for an answer** lists the
  oldest first, with the student, course and lesson; write the answer and press **Send answer**.
  **Answered** lists the rest; an answer can be changed later. Every student of that lesson sees
  the answer, without the asker's name.

### Class teachers, Connect and the admission form

- **Signing in:** the website's Login page is for **students and parents only**. Teachers and
  administrators sign in on the staff portal's own address (for example `admin.<domain>/login`);
  old "Teacher Login" links forward there.
- **Class teachers:** Classes → **Teachers** on a class: the academy administrator assigns teachers
  (added under Users) to each class. The Teachers column shows who teaches what.
- **Who sees what:** only **academy administrators** see the whole academy. A **teacher sees only
  the classes they are assigned to** and the students in them: class lists and registers,
  attendance, homework and exams set for those classes (or not yet set for any class), results,
  the marking queue, doubts, weak topics, reports, the timetable, the calendar, study material
  (academy-wide items plus their classes'), and Connect (directory and recipients). Anything else
  answers "not found". A teacher with no class assigned sees no students, so **assign teachers to
  classes before they start**. Courses, lessons and the question bank stay shared by all staff.
  When a teacher changes the classes of homework or an exam that another teacher's class also
  uses, that other class stays on it.
- **Connect** (menu): **Send** a message (start from a template: test reminder, absence,
  homework, holiday, fees) to whole classes and/or chosen students, to the students, their
  guardians or both, optionally also by email. **Students & guardians** lists the students you can
  reach (a teacher: those of their own classes) with
  their classes and guardians, flags those with **no guardian linked**, and lets you tick students
  and press **Notify selected**. **Sent** shows how many have read each message. Students and
  parents see a bell with the unread count and a **Connect** page.
- **Admission form:** Admissions → **Application form**: open or close the form, change the
  title, introduction and thank-you message, list the courses offered, switch the optional
  standard questions (date of birth, current school, message) and **add your own questions**
  (short answer, paragraph, list, date, number; required or not; reorder or delete). The website
  shows the changes at once, and the answers appear on each application.
- **Doubts** now show the student's classes, the course and lesson, and how long each has waited
  (amber after 6 hours, red after a day); filter by class, course, "only my classes" or search,
  and **Send & next** moves straight to the next waiting doubt.

### Admissions (academy administrators)

**Admissions** in the menu is the admissions CRM:

- **Stage tiles** at the top: All, New, Contacted, Test / visit, Admitted, Not admitted,
  Withdrawn, each with its count. Click one to show only that stage.
- **Search** by student, parent, email or phone.
- **The list** shows the student and class, course, parent with a tap-to-call number, the date
  applied, the next follow-up (red when due) and the stage.
- **One application** (click the student's name):
  - **Call** and **Email** buttons.
  - **Move to stage** buttons. Every move is written to the history.
  - **Follow up**: the next date to contact the family.
  - **History and notes**: write what happened ("called, test on Saturday"); stage changes are
    recorded automatically with who made them.
  - **Admit student** opens a pop-up: the student's name, their email (their Student Login), an
    initial password, optionally a class, and the parent's relationship. Admitting creates the
    student's account, links it to the parent, places the student in the class and marks the
    application Admitted. It cannot be undone from here, and an admitted application cannot be
    moved back.

The dashboard's **Review admissions** quick action opens the same page.

Other sections:

| Section | Who | What |
|---|---|---|
| Users | academy administrator | add staff, students and parents; link a parent to a student |
| Academic Setup | administrator (teachers read only) | academic years, terms, subjects |
| Classes | administrator (teachers read only) | classes and which students are in them |
| Calendar | staff | academy events, optionally for one class |
| Reports | staff | the academy at a glance; attendance and average marks per class |
| Audit Log | academy administrator | who changed what, and when |
| My Account | everyone | their details and password |

Teachers see the teaching sections. User management and the audit log are for academy
administrators. The API enforces this on every request; the menu only hides what would be
refused anyway.

---

## 8. Platform administrator flow

The platform administrator runs the platform, not one academy.

1. Sign in on the administration portal as the platform administrator.
2. **Academies**: create an academy (with its first administrator) and suspend or reactivate
   one. Suspending an academy blocks all of its users at once.
3. **Website**: edit everything on the public website and its login page ([section 9](#9-managing-the-website-website-editor)).

---

## 9. Managing the website (Website editor)

**Where:** Administration portal → **Website** (only visible to the platform administrator).

**How it works:**

- The editor opens with what is published now.
- Change anything in the tabs. While there are unpublished changes, a bar stays at the bottom of
  the screen with **Discard** and **Save and publish**.
- **Save and publish** makes the change live at once for every visitor.
- If something is wrong (an empty required field, a link that isn't a link, a colour that isn't
  a colour), nothing is saved. A message at the top lists each problem and which tab it is on,
  and the editor opens that tab.
- **Load original content** puts back the starting content in the editor; it is only published
  when you press Save and publish.
- **View website** opens the website in a new tab.
- Closing or reloading the browser tab with unsaved changes asks for confirmation first.
- Every save is recorded in the audit log.

**The tabs:**

| Tab | What you can change |
|---|---|
| Design | Academy name, short name, tagline, logo (upload, choose an uploaded picture, or an address); main, second and highlight colours; banner gradient; login-page gradient (with previews); font (Poppins, System, Serif); corner style (round, soft, square) |
| Header | Announcement strip (on/off, text, link); location and its link; phone number; Login button text; extra menu links with optional badges |
| Top banner | Small label, headline, text, two buttons and their links, short points, goal tiles (title, detail, colour) |
| Page order | The order of the sections below the banner, whether each is shown, and its name in the menu |
| Results | Section heading and the figures |
| Courses | Section heading and each course: name, who it is for, badge, description |
| Online classroom | Section heading and each feature: icon, title, description |
| Achievers | Section heading and each achiever: name, achievement, detail |
| Testimonials | Section heading and each testimonial: what they said, name, who they are |
| FAQs | Section heading and each question and answer |
| Contact | Section heading, address lines, phones, emails, opening hours, map link, enquiry button |
| Login page | Title, text, the names and descriptions of Student Login and Parent Login, help text |
| Footer | About text, copyright line (the year is added automatically), links |
| About page | Show or hide, name in the menu, heading, picture, paragraphs, mission, vision, highlight figures |
| Faculty page | Show or hide, name in the menu, heading, and each teacher: name, subject, qualification, experience, photo, a few words |
| Gallery page | Show or hide, name in the menu, heading; **Add photos** uploads several at once; each photo has a caption and an album |
| Search engines | Title and description shown on Google (with a preview and length counters), keywords, website address, town and state, link-preview picture |
| Pictures | Every picture uploaded for the website: upload more, copy an address, delete. These take effect at once, without Save and publish |

List entries can be added, removed and moved up or down. A section with no entries is hidden
automatically, whatever its Show switch says.

**Rules the editor and the API both enforce:**

- Links must start with `https://`, `http://`, `mailto:`, `tel:`, `#` (a part of the page) or
  `/` (a page of the website, such as `/login`). Anything else, such as `javascript:`, is
  refused.
- Pictures must be `/taa-logo.png` (the logo that comes with the website), an uploaded picture
  or an `https://` image address. Uploads are PNG, JPEG, WebP or GIF up to 8 MB; SVG is refused
  because it can carry scripts. Uploaded pictures are public, like the website.
- Colours are six-digit codes such as `#27348b`. The banner and login page have white text, so
  keep their colours dark.
- Everything is shown as plain text. HTML typed into a field is displayed, never run.

**Content guidance:** add achievers and testimonials only for real people who have agreed.
Publish only result figures the academy can stand behind.

---

## 10. Phones, tablets and desktops

Every page works at phone (360 px), tablet (768 px) and desktop widths.

- **Website on a phone:** the section links move into a menu button (☰) next to Login. The menu
  lists every section, the extra links, Student Login and Parent Login, and the location. It
  closes when you choose something or press Escape.
- **Portals on a phone:** a menu button (☰) at the top left opens a slide-out menu with full
  labels and the filter box. It closes when you pick a page, tap outside it, or press Escape.
- **Portals on a tablet or desktop:** the sidebar is always there and can be collapsed to icons.
- **Wide tables** scroll sideways inside their own card instead of widening the page.

---

## 11. Security

| Topic | How it is handled |
|---|---|
| Database access | Only the API connects to PostgreSQL. No front end has database credentials. In production the database is on an internal network with no public port. |
| Sessions | An HttpOnly cookie that page scripts cannot read, one per portal. Nothing about sign-in is stored in `localStorage` or `sessionStorage`. Sessions expire after inactivity and after a maximum age. |
| CSRF | Every change needs a token held in memory and must come from an allowed address (`CORS_ORIGINS`). |
| Which portal a login opens | The website's login page may only sign in students and parents, and only into the portal that matches the account. Staff sign in on the administration portal. |
| Tenant isolation | The academy is taken from the session, never from the request. Another academy's record answers "not found". |
| Roles | Checked by the API on every request. Hiding a menu item is only a convenience. |
| Website content | Anyone may read it. Only the platform administrator may change it. Links and colours are checked; all text is shown as text. |
| Passwords | Hashed with Argon2. Wrong-password answers look the same whether or not the account exists. Failed sign-ins are rate-limited per account and per address. |
| Browser security headers | Each site sends a strict Content-Security-Policy and refuses to be framed. |
| Audit | Sign-ins, failed sign-ins, changes and website saves are recorded. |
| Secrets | Only in `.env` or a secrets manager, never in the code or the front-end builds. |

---

## 12. Settings

All settings are in `.env` (copy `.env.example`). The most important:

| Setting | Meaning |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Database login |
| `CORS_ORIGINS` | Exact addresses allowed to call the API: the website and the three portals |
| `PORTAL_URL_WELCOME` | The website address; the only place student and parent sign-in is accepted from |
| `PORTAL_URL_ADMIN`, `PORTAL_URL_STUDENT`, `PORTAL_URL_GUARDIAN` | Portal addresses, used in password-reset links and to tell the portals apart |
| `PUBLIC_API_URL`, `PUBLIC_WELCOME_URL` | Public addresses built into the front ends |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | The first platform administrator |
| `SEED_DEMO_PASSWORD` | Password of every demo user (development only) |
| `SMTP_URL` | Mail server for password-reset emails |
| `UPLOADS_HOST_DIR`, `MAX_UPLOAD_MB` | Where uploaded files are kept, and the largest upload |
| `LOGIN_RATE_LIMIT_MAX`, `API_RATE_LIMIT_PER_MINUTE` | Abuse limits |
| `SESSION_IDLE_MINUTES`, `SESSION_ABSOLUTE_HOURS` | Session lifetime |
| `ADMISSIONS_ACADEMY_SLUG` | Short identifier of the academy that takes applications from the website; empty closes online applications |
| `LMS_DOMAIN` | Production parent domain |

Front-end addresses are built into the images, so change them and **rebuild** the affected image.

---

## 13. Going live

`docker-compose.prod.yml` runs everything behind an nginx proxy with HTTPS. With
`LMS_DOMAIN=example.org`:

| Address | Serves |
|---|---|
| `https://example.org` | Website and login page |
| `https://www.example.org` | Redirects to `https://example.org` |
| `https://student.example.org` | Student portal |
| `https://guardian.example.org` | Guardian portal |
| `https://admin.example.org` | Administration portal |
| `https://api.example.org` | API |

Only ports 80 and 443 are public. Database migrations run as a separate step. Step-by-step first
deployment, upgrades, rollback, backups and restores are in [deployment.md](deployment.md).

---

## 14. Tests

| Project | Command | What it covers |
|---|---|---|
| API | `cd api && npm test` | unit tests, no database |
| API | `cd api && npm run test:integration` | the API against a real test database (`TEST_DATABASE_URL`, name ending `_test`): sign-in, roles, tenant isolation, courses, assessments, school life, reports, website content and website sign-in |
| Administration portal | `cd admin-web && npm test` | menus by role, management pages, website editor, phone menu |
| Student portal | `cd student-web && npm test` | sign-in hand-over, exams, school life, phone menu |
| Guardian portal | `cd guardian-web && npm test` | sign-in hand-over, child pages, phone menu |
| Website | `cd welcome-web && npm test` | content rendering, phone menu, login page |
| Contracts | `node infrastructure/scripts/sync-contracts.mjs --check` | every project has the same copy of the API contracts |

On Windows, run Vitest from PowerShell. Last full run (9 December 2026): API 25 unit and 166
integration tests; admin 60, student 47, guardian 29, website 32; all passing. The checks to run
before every commit are listed in [CONVENTIONS.md](CONVENTIONS.md).

---

## 15. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| "Email or password is incorrect" | Wrong password, or the account is disabled. Demo passwords are in `.env`. |
| "This is not a student account…" / "…not a parent account…" | The other login choice was picked. Choose the one matching the account. |
| "An account already uses this email address" on the admission form | The parent already has an account: sign in with Parent Login, or apply with another email. |
| "Online applications are not open" | `ADMISSIONS_ACADEMY_SLUG` is empty or names a suspended academy. |
| Teacher cannot sign in on the website | That is by design: staff sign in on the administration portal's own address (for example `admin.<domain>/login`). |
| "This is not your portal" | Signed in to a portal that does not match the account's role. Follow the link to the right portal. |
| "The server could not be reached" | The API is down. `docker compose ps`, then `docker compose logs api`. |
| Website sign-in refused from a new address | Add the address to `CORS_ORIGINS` and set `PORTAL_URL_WELCOME`, then restart the API. |
| Website editor not in the menu | Only the platform administrator sees it. |
| Website editor will not save | Read the message at the top: it names each problem and its tab. |
| A change on the website does not appear | Reload the page. The website loads the latest content on every visit. |
| Upload refused | File too large (`MAX_UPLOAD_MB`) or a type that is not allowed. |
| Password-reset email not arriving (development) | Open http://localhost:8025. |

---

## 16. Before launch: checklist

- [ ] Confirm with the academy the result figures, phone numbers, addresses and course list on
      the website. The starting content was copied from the academy's existing website.
- [ ] Confirm permission to use the academy logo.
- [ ] Add achievers and testimonials only with the people's agreement.
- [ ] Replace every `CHANGE_ME` in `.env`; use strong, unique passwords.
- [ ] Set `SMTP_URL` to a real mail server.
- [ ] Obtain certificates for the parent domain, `www.`, `admin.`, `student.`, `guardian.` and
      `api.`.
- [ ] Run the seed without `--demo`.
- [ ] Set up and test backups (`infrastructure/scripts/backup.sh`) and a restore.
- [ ] Sign in once as each kind of user and walk through sections 5 to 9.

---

## 17. Project layout

```text
<portal>/src/pages/<feature>/  one folder per feature with an index.ts (see CONVENTIONS.md)
<portal>/src/tests/            feature tests
welcome-web/            the website and its login page
admin-web/              administration portal (staff and platform administrator)
student-web/            student portal
guardian-web/           guardian portal
api/                    the API: routes, database schema and migrations, tests
  src/contracts/        the canonical request/response shapes, copied into every project
  prisma/               database schema and migrations
infrastructure/nginx/   production reverse proxy
infrastructure/scripts/ contract sync, backup and restore
storage/uploads/        uploaded files (not in git)
docs/                   this guide, conventions, next steps, architecture, deployment, phase reports
  reference/            the original requirements and UI reference
CLAUDE.md               short rules for AI assistants; points to docs/CONVENTIONS.md
docker-compose.yml      development stack
docker-compose.prod.yml production stack
.env.example            every setting, with explanations
```
