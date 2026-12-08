# What next: Thamarai Achievers Academy LMS

Where the project stands, what must happen before real students and parents use it, and what
is worth building next. For how everything works today, see [GUIDE.md](GUIDE.md).

_Last updated: 8 December 2026._

---

## 1. Where it stands

Built and working on a local machine (Docker), with tests passing:

| Part | State |
|---|---|
| Public website, editable from the Website editor | Done |
| Login page: Student Login, Parent Login, Staff login | Done |
| Admission form on the website, which creates the parent's account | Done |
| Admissions CRM: stages, search, follow-ups, notes, admit with a pop-up | Done |
| Student portal: courses and videos, exams, homework, results, attendance, calendar | Done |
| Parent portal: child's attendance, results, coursework, calendar, admission status | Done |
| Admin portal: users, classes, courses, question bank, exams, Marking, attendance, reports, audit log | Done |
| Pop-up forms; phone, tablet and desktop layouts | Done |
| Production set-up (HTTPS proxy, backups) | Written; not yet run on a real server |

**Nothing has been committed to git yet.** Everything exists only in this folder.

---

## 2. Must do before going live

In order. None of these needs new code.

1. **Commit and push the code** to the GitHub repository, so it is not only on one computer.
2. **Check the website content with the academy** and publish it from the Website editor:
   result figures, phone numbers, address, course list, and permission to use the logo.
   *The first real save from the Website editor has not been done yet; do it here.*
3. **Add only real achievers and testimonials**, with the people's agreement.
4. **Prepare the production settings** (`.env` on the server):
   - new strong passwords for the database and the platform administrator (the development
     ones have been shared in chat and must not be reused);
   - `LMS_DOMAIN`, `SMTP_URL` (a real mail service, for password resets);
   - `ADMISSIONS_ACADEMY_SLUG` (to open online applications).
5. **Get HTTPS certificates** for the parent domain, `www.`, `admin.`, `student.`,
   `guardian.` and `api.`.
6. **Start with an empty database** and run the seed **without** `--demo`. The demo academies,
   demo users and test applications stay on this computer only.
7. **Set up backups and test one restore** (`infrastructure/scripts/backup.sh`, `restore.sh`).
8. **Try it on real phones** (Android and iPhone): apply for admission, parent login,
   student login, watch a video, take a test.
9. **Add spam protection to the admission form** before announcing it (see 3.1).

---

## 3. Recommended next features

Ordered by value to a NEET/JEE coaching academy.

### 3.1 Admissions (first)

- **Email or SMS to the parent** when an application arrives and when its stage changes.
- **Alert to the office** when a new application arrives.
- **Spam protection** for the form: a CAPTCHA or an email check before the account is created.
- **Enquiry / call-back form** for visitors who only want a call, without creating an account.
- **Export to Excel (CSV)** and an **assigned counsellor** per application.

**Built on the `dev` branch (9 December 2026):** NEET/JEE mock tests with negative marking,
numerical answers, ranks, percentiles and topic analysis; teacher invitations by email, Teacher
Login and the Marking queue; import of students and questions from Excel; exports to Excel;
timetables with live class links; homework images from teachers and students. See GUIDE.md.

### 3.2 Exams built for NEET and JEE

- **Mock tests in the real format**: subject sections (Physics, Chemistry, Biology/Maths),
  **negative marking**, numerical-answer questions, and a section-wise score report.
- **Rank and percentile** within a batch, and topic-wise strengths and weaknesses.
- **Bulk question import** from Excel, with images for diagrams and equations.

### 3.3 Classes and teaching

- **Import students from Excel** instead of adding them one by one.
- **Timetable** per batch, and a **live class link** (Zoom/Meet) on the calendar.
- **Study material library** (PDF notes, previous-year papers) per subject.

### 3.4 Parents and students

- **Notifications** (SMS or WhatsApp) for absence, new results and upcoming tests.
- **Fee status** for parents, if the academy wants fees in the portal.
- **Installable phone app** (a PWA: an icon on the home screen) for students.

### 3.5 Website

- **Image upload** in the Website editor (logo, achiever photos, gallery), instead of addresses.
- **More pages** (About us, Faculty, Gallery) managed the same way.
- **Search-engine details** (page descriptions, sharing previews, sitemap).

### 3.6 Security and operations

- **Two-step sign-in** for administrators.
- **Monitoring and alerts** when the site or the API is down.
- **Video streaming in several qualities** for students on slow connections.

---

## 4. Known limitations today

| Limitation | Effect | Fix |
|---|---|---|
| No email check on the admission form | Anyone can create a parent account by applying | 3.1 spam protection / email check |
| The form says when an email already has an account | Reveals that an email is registered (rate-limited) | Accept, or move to an emailed link |
| Website images are addresses, not uploads | Staff must host images elsewhere | 3.5 image upload |
| One academy takes online applications | Fine for TAA; more branches need a choice on the form | Add a branch choice when needed |
| Demo data on this computer | Test applicants, demo users, test courses | Not copied to production (step 2.6) |

---

## 5. Decisions needed from the academy

1. Which **domain name** to use (for example `thamaraiachieversacademy.org` or a sub-domain).
2. Who is the **platform administrator** and who are the **academy administrators**.
3. Whether to send **SMS/WhatsApp** (needs a paid provider) or **email only**.
4. Whether **fees** belong in the portal.
5. Which of section 3 to build first. Suggested order: 3.1, then 3.2, then 3.3.
