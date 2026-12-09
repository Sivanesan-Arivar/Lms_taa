# What next: Thamarai Achievers Academy LMS

Where the project stands, what must happen before real students and parents use it, and what
is worth building next. For how everything works today, see [GUIDE.md](GUIDE.md); for how the
code is organised, see [CONVENTIONS.md](CONVENTIONS.md).

_Last updated: 9 December 2026._

---

## 1. Where it stands

Built and working on a local machine (Docker), with every test passing (API: 25 unit and 166
integration tests; admin 60, student 47, parent 29, website 32) and a 33-step end-to-end check
of sign-in, permissions and the main flows.

| Part | State |
|---|---|
| Public website, editable from the Website editor | Done |
| Website: **About, Faculty and Gallery pages**, **picture uploads**, search-engine details (titles, descriptions, link previews, sitemap, robots.txt) | Done |
| Login page: **Student Login and Parent Login only**; staff use the staff portal's own address | Done |
| Admission form on the website, **edited by the academy administrator** (wording, courses, own questions) | Done |
| Admissions CRM: stages, search, follow-ups, notes, answers to the form's questions, admit | Done |
| Student portal: courses and videos, doubts, study material, exams, homework, results, attendance | Done |
| Student timetable: live class with Join, countdown, day timeline, week view; **Today** card on the dashboard | Done |
| Month calendar in the admin, student and parent portals | Done |
| Parent portal: child's attendance, results, coursework, calendar, admission status, Connect inbox | Done |
| Admin portal: users, classes **with assigned teachers**, courses, question bank, exams, Marking, attendance, reports, audit log | Done |
| NEET/JEE mock tests: negative marking, numerical answers, ranks, percentiles, topic analysis | Done |
| **Pictures in questions**, **practice mode** with instant answers, **weak-topic revision list** (student, parent and staff) | Done |
| Teacher invitations, Excel import/export, timetable with live class links, homework images | Done |
| Study material library: notes and previous-year papers per subject, for everyone or one class | Done |
| Doubts: students ask under a lesson; teachers filter by class, course and wait time and answer | Done |
| **Connect**: messages from staff to classes or students and their parents, with read counts; bell and inbox for students and parents | Done |
| One permanent favicon in every app and the API | Done |
| Code layout rules written down ([CONVENTIONS.md](CONVENTIONS.md)) | Done |
| Production set-up (HTTPS proxy, backups) | Written; not yet run on a real server |

**Git:** all work is on the `dev` branch on GitHub. `main` still has only the first commit.

---

## 2. Must do before going live

In order. None of these needs new code.

1. **Merge `dev` into `main`** with a pull request, after one last look through the screens.
2. **Check the website content with the academy** and publish it from the Website editor:
   result figures, phone numbers, address, course list, and permission to use the logo.
   *The first real save from the Website editor has not been done yet; do it here.*
3. **Set up the admission form** (Admissions → Application form): courses offered, your own
   questions, the thank-you message.
4. **Add only real achievers and testimonials**, with the people's agreement.
5. **Prepare the production settings** (`.env` on the server):
   - new strong passwords for the database and the platform administrator (the development
     ones have been shared in chat and must not be reused);
   - `LMS_DOMAIN`, `SMTP_URL` (a real mail service: password resets, teacher invitations and
     Connect's "also send by email" use it);
   - `ADMISSIONS_ACADEMY_SLUG` (to open online applications).
6. **Get HTTPS certificates** for the parent domain, `www.`, `admin.`, `student.`,
   `guardian.` and `api.`.
7. **Start with an empty database** and run the seed **without** `--demo`. The demo academies,
   demo users, test applications and "Flow check" messages stay on this computer only.
8. **Set up the academy:** academic year, classes, subjects; invite teachers and **assign them to
   classes**; import students; **link every student to a parent** (Connect → Students & guardians
   → "No guardian linked" shows who is missing); enter the timetable.
9. **Set up backups and test one restore** (`infrastructure/scripts/backup.sh`, `restore.sh`).
10. **Try it on real phones** (Android and iPhone): apply for admission, parent login, student
    login, join a live class, watch a video, take a test, ask a doubt, read a Connect message.
11. **Add spam protection to the admission form** before announcing it (see 3.1).

---

## 3. What is left to build

Ordered by value to a NEET/JEE coaching academy.

### 3.1 Admissions (first)

- **Spam protection** for the form: a CAPTCHA or an email check before the account is created.
- **Email or SMS to the parent** when an application arrives and when its stage changes, and an
  **alert to the office** for each new application.
- **Enquiry / call-back form** for visitors who only want a call, without creating an account.
- An **assigned counsellor** per application.

### 3.2 Connect and automatic messages

- **Automatic messages:** to parents when a child is marked absent, when results are published,
  and to the student when a doubt is answered; to the teacher when a doubt arrives.
- **SMS or WhatsApp** as well as in-app and email (needs a paid provider; see decision 5.3).
- **Scheduled messages** (send tomorrow at 7:00) and **replies** from parents.
- **Instant delivery:** today the bell checks every minute; push notifications would be immediate.

### 3.3 Exams built for NEET and JEE

Pictures in questions, practice mode and the weak-topic list are done. Still possible:

- **Equations typed as maths** (LaTeX) in question text, beside pictures.
- **Weak topics for staff in the portal**: the API already serves `/students/:id/weak-topics`;
  a screen for it in the admin portal is not built yet.
- **Practice by previous test**: re-sit a closed mock test untimed.

### 3.4 Teaching

- **Teachers limited to their own classes** (doubts, Connect, directory, marking), now that
  classes have assigned teachers. Today every teacher sees the whole academy.
- **Calendar by month:** load any month the user opens (see limitations).
- **Study material for parents** to see, if the academy wants it.

### 3.5 Parents and students

- **Fee status** for parents, if the academy wants fees in the portal (decision 5.4).
- **Installable phone app** (a PWA: an icon on the home screen) for students and parents.

### 3.6 Website

Picture uploads, About, Faculty and Gallery pages and search-engine details are done. Still possible:

- **Photos for achievers and testimonials** (the picture field exists; those sections do not use it yet).
- **Register the site with Google Search Console** once the domain is live, and submit `/sitemap.xml`.
- **Server-side rendering** if search ranking matters a lot: today crawlers that do not run
  scripts see only the defaults in `index.html` (Google runs scripts and sees everything).

### 3.7 Security and operations

- **Two-step sign-in** for administrators.
- **Monitoring and alerts** when the site or the API is down.
- **Video streaming in several qualities** for students on slow connections.
- **Continuous integration** on GitHub: run every check in [CONVENTIONS.md](CONVENTIONS.md) §6 on
  each push to `dev`.

---

## 4. Known limitations today

| Limitation | Effect | Fix |
|---|---|---|
| No email check on the admission form | Anyone can create a parent account by applying | 3.1 spam protection / email check |
| The form says when an email already has an account | Reveals that an email is registered (rate-limited) | Accept, or move to an emailed link |
| Calendars load a fixed range (parent: next 30 days; student: last week to two months ahead; admin: two months ahead) | Months outside the range look empty | 3.4 calendar by month |
| Teachers see every class's doubts, students and Connect history of the academy | Fine for a small staff; not for many teachers | 3.4 teachers limited to their classes |
| Connect is in-app (and optional email) only; the bell refreshes every minute | No SMS/WhatsApp; not instant | 3.2 |
| A parent with several children in one message gets one copy, labelled with the first child | Slightly vague label | Show every child it concerns |
| The sitemap always lists /faculty and /gallery | A switched-off page answers "not available" and tells search engines not to index it | Fine as is |
| One academy takes online applications | Fine for TAA; more branches need a choice on the form | Add a branch choice when needed |
| Demo data on this computer | Test applicants, demo users, test courses, "Flow check" messages | Not copied to production (step 2.7) |

---

## 5. Decisions needed from the academy

1. Which **domain name** to use (for example `thamaraiachieversacademy.org` or a sub-domain).
2. Who is the **platform administrator** and who are the **academy administrators**.
3. Whether to send **SMS/WhatsApp** (needs a paid provider) or **email and in-app only**.
4. Whether **fees** belong in the portal.
5. Whether **teachers should see only their own classes**.
6. Which of section 3 to build first. Suggested order: 3.1, then 3.2, then 3.4.
