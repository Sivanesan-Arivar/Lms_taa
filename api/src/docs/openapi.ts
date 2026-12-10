import { z } from 'zod';
import { API_VERSION } from '../config/env.js';
import * as c from '../contracts/index.js';

/*
 * OpenAPI description served at /api/v1/docs.
 *
 * The request and response shapes are generated from the same Zod schemas the routes validate
 * with (src/contracts), so the description cannot drift from the shapes. The list of
 * operations below is kept by hand, next to the access rule each route enforces;
 * tests/openapi.test.ts fails when a route is added without an entry here.
 */

type Role = 'ACADEMY_ADMIN' | 'TEACHER' | 'STUDENT' | 'GUARDIAN';
type Access = 'public' | 'signed-in' | 'system-admin' | Role[];
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Operation {
  method: Method;
  /** Express-style path under /api/v1, for example "/classes/:id". */
  path: string;
  tag: string;
  summary: string;
  access: Access;
  query?: z.ZodType;
  /** A schema for a JSON body, or 'file' when the body is the uploaded file itself. */
  body?: z.ZodType | 'file';
  /** A schema for the JSON answer, 'file' for a download; omitted when there is no body. */
  response?: z.ZodType | 'file';
  /** Success status when it is not 200. */
  status?: 201 | 202 | 204;
}

const STAFF: Role[] = ['ACADEMY_ADMIN', 'TEACHER'];
const ADMIN: Role[] = ['ACADEMY_ADMIN'];
const STUDENT: Role[] = ['STUDENT'];
const GUARDIAN: Role[] = ['GUARDIAN'];

const page = c.paginationQuerySchema;

/** Add, change and remove for a plain collection that only academy administrators edit. */
function adminCollection(tag: string, path: string, noun: string, input: z.ZodType, one: z.ZodType, many: z.ZodType): Operation[] {
  return [
    { method: 'get', path, tag, summary: `List ${noun}s`, access: STAFF, query: page, response: many },
    { method: 'post', path, tag, summary: `Add a ${noun}`, access: ADMIN, body: input, response: one, status: 201 },
    { method: 'patch', path: `${path}/:id`, tag, summary: `Change a ${noun}`, access: ADMIN, body: input, response: one },
    { method: 'delete', path: `${path}/:id`, tag, summary: `Remove a ${noun}`, access: ADMIN, status: 204 },
  ];
}

export const operations: Operation[] = [
  // ---- Health
  { method: 'get', path: '/health', tag: 'Health', summary: 'Liveness check', access: 'public', response: c.healthResponseSchema },
  { method: 'get', path: '/ready', tag: 'Health', summary: 'Readiness check, including the database (503 when it is down)', access: 'public', response: c.readinessResponseSchema },

  // ---- Sign-in and session
  { method: 'post', path: '/auth/login', tag: 'Session', summary: 'Sign in; sets the session cookie of the calling portal (from the welcome website: of the student or guardian portal named in the request)', access: 'public', body: c.loginRequestSchema, response: c.sessionResponseSchema },
  { method: 'get', path: '/auth/me', tag: 'Session', summary: 'The signed-in user, their memberships and the CSRF token', access: 'signed-in', response: c.sessionResponseSchema },
  { method: 'post', path: '/auth/logout', tag: 'Session', summary: 'Sign out', access: 'signed-in', status: 204 },
  { method: 'post', path: '/auth/active-membership', tag: 'Session', summary: 'Switch to another of the user\'s own memberships', access: 'signed-in', body: c.switchMembershipRequestSchema, response: c.sessionResponseSchema },
  { method: 'post', path: '/auth/password/change', tag: 'Session', summary: 'Change the password; signs out every other browser', access: 'signed-in', body: c.changePasswordRequestSchema, response: c.messageResponseSchema },
  { method: 'post', path: '/auth/password/forgot', tag: 'Session', summary: 'Ask for a reset link; the answer is the same whether or not the account exists', access: 'public', body: c.forgotPasswordRequestSchema, response: c.messageResponseSchema, status: 202 },
  { method: 'post', path: '/auth/password/reset', tag: 'Session', summary: 'Choose a new password with a reset link', access: 'public', body: c.resetPasswordRequestSchema, response: c.messageResponseSchema },

  // ---- Platform
  { method: 'get', path: '/academies', tag: 'Academies', summary: 'List academies', access: 'system-admin', query: page, response: c.academyListResponseSchema },
  { method: 'post', path: '/academies', tag: 'Academies', summary: 'Create an academy', access: 'system-admin', body: c.createAcademyRequestSchema, response: c.academyResponseSchema, status: 201 },
  { method: 'get', path: '/academies/:id/admins', tag: 'Academies', summary: "List an academy's administrators", access: 'system-admin', query: page, response: c.memberListResponseSchema },
  { method: 'post', path: '/academies/:id/admins', tag: 'Academies', summary: 'Add an administrator to an existing academy', access: 'system-admin', body: c.createAcademyAdminRequestSchema, response: c.memberResponseSchema, status: 201 },
  { method: 'patch', path: '/academies/:id', tag: 'Academies', summary: 'Rename, suspend or reactivate an academy', access: 'system-admin', body: c.updateAcademyRequestSchema, response: c.academyResponseSchema },

  // ---- People
  { method: 'get', path: '/members', tag: 'Members', summary: 'List the academy\'s members, optionally by role', access: ADMIN, query: page, response: c.memberListResponseSchema },
  { method: 'post', path: '/members', tag: 'Members', summary: 'Add a member (creates the user when new)', access: ADMIN, body: c.createMemberRequestSchema, response: c.memberResponseSchema, status: 201 },
  { method: 'post', path: '/members/import', tag: 'Members', summary: 'Add many students from spreadsheet rows, optionally into classes; each row is reported', access: ['ACADEMY_ADMIN'], body: c.importRequestSchema, response: c.importResultResponseSchema },
  { method: 'get', path: '/members/:id', tag: 'Members', summary: 'One member', access: ADMIN, response: c.memberResponseSchema },
  { method: 'patch', path: '/members/:id', tag: 'Members', summary: 'Change a member\'s name, role or status', access: ADMIN, body: c.updateMemberRequestSchema, response: c.memberResponseSchema },
  { method: 'get', path: '/audit-logs', tag: 'Members', summary: 'The academy\'s audit log, newest first', access: ADMIN, query: page, response: c.auditLogListResponseSchema },

  // ---- Academic set-up
  ...adminCollection('Academic set-up', '/academic-years', 'academic year', c.academicYearInputSchema, c.academicYearResponseSchema, c.academicYearListResponseSchema),
  ...adminCollection('Academic set-up', '/terms', 'term', c.termInputSchema, c.termResponseSchema, c.termListResponseSchema),
  ...adminCollection('Academic set-up', '/subjects', 'subject', c.subjectInputSchema, c.subjectResponseSchema, c.subjectListResponseSchema),
  ...adminCollection('Academic set-up', '/classes', 'class', c.classInputSchema, c.classResponseSchema, c.classListResponseSchema),
  { method: 'get', path: '/classes/:id/students', tag: 'Academic set-up', summary: 'Students of a class', access: STAFF, query: page, response: c.classStudentListResponseSchema },
  { method: 'post', path: '/classes/:id/students', tag: 'Academic set-up', summary: 'Add a student to a class', access: ADMIN, body: c.addClassStudentRequestSchema, status: 201 },
  { method: 'delete', path: '/classes/:id/students/:membershipId', tag: 'Academic set-up', summary: 'Remove a student from a class', access: ADMIN, status: 204 },
  { method: 'get', path: '/guardian-links', tag: 'Academic set-up', summary: 'List guardian-to-student links', access: ADMIN, query: page, response: c.guardianLinkListResponseSchema },
  { method: 'post', path: '/guardian-links', tag: 'Academic set-up', summary: 'Link a guardian to a student', access: ADMIN, body: c.createGuardianLinkRequestSchema, response: c.guardianLinkResponseSchema, status: 201 },
  { method: 'delete', path: '/guardian-links/:id', tag: 'Academic set-up', summary: 'Remove a guardian link', access: ADMIN, status: 204 },

  // ---- Courses and media
  { method: 'get', path: '/courses', tag: 'Courses', summary: 'List courses', access: STAFF, query: page, response: c.courseListResponseSchema },
  { method: 'post', path: '/courses', tag: 'Courses', summary: 'Create a course', access: STAFF, body: c.courseInputSchema, response: c.courseResponseSchema, status: 201 },
  { method: 'get', path: '/courses/:id', tag: 'Courses', summary: 'A course with its lessons and files', access: STAFF, response: c.courseDetailResponseSchema },
  { method: 'patch', path: '/courses/:id', tag: 'Courses', summary: 'Change a course, its classes or its status', access: STAFF, body: c.courseUpdateSchema, response: c.courseResponseSchema },
  { method: 'delete', path: '/courses/:id', tag: 'Courses', summary: 'Delete a course with its lessons and files', access: STAFF, status: 204 },
  { method: 'post', path: '/courses/:id/lessons', tag: 'Courses', summary: 'Add a lesson', access: STAFF, body: c.lessonInputSchema, response: c.lessonResponseSchema, status: 201 },
  { method: 'patch', path: '/lessons/:id', tag: 'Courses', summary: 'Change or move a lesson', access: STAFF, body: c.lessonUpdateSchema, response: c.lessonResponseSchema },
  { method: 'delete', path: '/lessons/:id', tag: 'Courses', summary: 'Delete a lesson and its files', access: STAFF, status: 204 },
  { method: 'post', path: '/lessons/:id/files', tag: 'Courses', summary: 'Upload a file to a lesson', access: STAFF, body: 'file', response: c.mediaFileResponseSchema, status: 201 },
  { method: 'delete', path: '/files/:id', tag: 'Courses', summary: 'Delete an uploaded file', access: STAFF, status: 204 },
  { method: 'get', path: '/files/:id', tag: 'Courses', summary: 'Download a lesson file (students: only from their own published courses)', access: [...STAFF, 'STUDENT'], response: 'file' },

  // ---- Question bank and assessments
  { method: 'get', path: '/questions', tag: 'Assessments', summary: 'List questions with their answer keys', access: STAFF, query: page, response: c.questionListResponseSchema },
  { method: 'post', path: '/questions', tag: 'Assessments', summary: 'Add a question', access: STAFF, body: c.questionInputSchema, response: c.questionResponseSchema, status: 201 },
  { method: 'post', path: '/questions/import', tag: 'Question bank', summary: 'Add many questions from spreadsheet rows; each row is checked and reported', access: STAFF, body: c.importRequestSchema, response: c.importResultResponseSchema },
  { method: 'patch', path: '/questions/:id', tag: 'Assessments', summary: 'Change a question (refused once a published assessment uses it)', access: STAFF, body: c.questionInputSchema, response: c.questionResponseSchema },
  { method: 'delete', path: '/questions/:id', tag: 'Assessments', summary: 'Delete an unused question', access: STAFF, status: 204 },
  { method: 'put', path: '/questions/:id/practice', tag: 'Question bank', summary: 'Open or close a question for student practice (allowed while a test uses it)', access: STAFF, body: z.object({ practice: z.boolean() }), response: c.questionResponseSchema },
  { method: 'put', path: '/questions/:id/image', tag: 'Question bank', summary: 'Add or replace the picture (the body is the image)', access: STAFF, body: 'file', response: c.questionResponseSchema },
  { method: 'delete', path: '/questions/:id/image', tag: 'Question bank', summary: 'Remove the picture', access: STAFF, response: c.questionResponseSchema },
  { method: 'get', path: '/questions/:id/image', tag: 'Question bank', summary: 'The picture (students: practice questions and tests they have started)', access: [...STAFF, 'STUDENT'], response: 'file' },

  // ---- Practice and weak topics
  { method: 'get', path: '/student/practice', tag: 'Practice', summary: 'Practice questions available, by subject and topic', access: STUDENT, response: c.practiceCatalogResponseSchema },
  { method: 'post', path: '/student/practice/session', tag: 'Practice', summary: 'A random set of practice questions for a subject or topic, without answers', access: STUDENT, body: c.practiceSessionRequestSchema, response: c.practiceSessionResponseSchema },
  { method: 'post', path: '/student/practice/answers', tag: 'Practice', summary: 'Check one practice answer and get the right answer', access: STUDENT, body: c.practiceAnswerRequestSchema, response: c.practiceAnswerResponseSchema },
  { method: 'get', path: '/student/weak-topics', tag: 'Practice', summary: 'My topics from marked tests and practice, weakest first', access: STUDENT, response: c.weakTopicListResponseSchema },
  { method: 'get', path: '/guardian/children/:id/weak-topics', tag: 'Practice', summary: "A linked child's topics, weakest first", access: GUARDIAN, response: c.weakTopicListResponseSchema },
  { method: 'get', path: '/students/:id/weak-topics', tag: 'Practice', summary: "A student's topics, weakest first", access: STAFF, response: c.weakTopicListResponseSchema },
  { method: 'get', path: '/assessments', tag: 'Assessments', summary: 'List assessments', access: STAFF, query: page, response: c.assessmentListResponseSchema },
  { method: 'post', path: '/assessments', tag: 'Assessments', summary: 'Create an assessment', access: STAFF, body: c.assessmentInputSchema, response: c.assessmentResponseSchema, status: 201 },
  { method: 'get', path: '/assessments/:id', tag: 'Assessments', summary: 'An assessment with its questions and classes', access: STAFF, response: c.assessmentDetailResponseSchema },
  { method: 'patch', path: '/assessments/:id', tag: 'Assessments', summary: 'Change an assessment, its questions, classes or status (fixed once started)', access: STAFF, body: c.assessmentUpdateSchema, response: c.assessmentResponseSchema },
  { method: 'delete', path: '/assessments/:id', tag: 'Assessments', summary: 'Delete an assessment nobody has started', access: STAFF, status: 204 },
  { method: 'get', path: '/assessments/:id/results', tag: 'Assessments', summary: 'Rank list with section scores, and topic accuracy across the class', access: STAFF, response: c.assessmentResultsResponseSchema },
  { method: 'get', path: '/assessments/:id/attempts', tag: 'Assessments', summary: 'Students\' attempts at an assessment', access: STAFF, response: c.attemptSummaryListResponseSchema },
  { method: 'get', path: '/attempts/:id', tag: 'Assessments', summary: 'One attempt with answers and the key, for marking', access: STAFF, response: c.attemptResponseSchema },
  { method: 'post', path: '/attempts/:id/grades', tag: 'Assessments', summary: 'Mark the written answers of an attempt', access: STAFF, body: c.gradeAttemptRequestSchema, response: c.attemptResponseSchema },

  // ---- Attendance, assignments, calendar
  { method: 'get', path: '/classes/:id/attendance', tag: 'School life', summary: 'The register of a class for one day', access: STAFF, query: c.attendanceQuerySchema, response: c.attendanceRegisterResponseSchema },
  { method: 'put', path: '/classes/:id/attendance', tag: 'School life', summary: 'Save or correct the register of a class for one day', access: STAFF, body: c.saveAttendanceRequestSchema, status: 204 },
  { method: 'get', path: '/assignments', tag: 'School life', summary: 'List assignments', access: STAFF, query: page, response: c.assignmentListResponseSchema },
  { method: 'post', path: '/assignments', tag: 'School life', summary: 'Create an assignment', access: STAFF, body: c.assignmentInputSchema, response: c.assignmentResponseSchema, status: 201 },
  { method: 'get', path: '/assignments/:id', tag: 'School life', summary: 'One assignment', access: STAFF, response: c.assignmentResponseSchema },
  { method: 'patch', path: '/assignments/:id', tag: 'School life', summary: 'Change an assignment, its classes or its status', access: STAFF, body: c.assignmentUpdateSchema, response: c.assignmentResponseSchema },
  { method: 'delete', path: '/assignments/:id', tag: 'School life', summary: 'Delete an assignment with no submissions', access: STAFF, status: 204 },
  { method: 'get', path: '/assignments/:id/submissions', tag: 'School life', summary: 'Work handed in for an assignment', access: STAFF, response: c.submissionListResponseSchema },
  { method: 'post', path: '/submissions/:id/grade', tag: 'School life', summary: 'Mark a submission', access: STAFF, body: c.gradeSubmissionRequestSchema, response: c.submissionResponseSchema },
  { method: 'get', path: '/submissions/:id/file', tag: 'School life', summary: 'Download a submitted file (students: only their own)', access: [...STAFF, 'STUDENT'], response: 'file' },
  { method: 'get', path: '/events', tag: 'School life', summary: 'List calendar events', access: STAFF, query: page, response: c.eventListResponseSchema },
  { method: 'post', path: '/events', tag: 'School life', summary: 'Add a calendar event', access: STAFF, body: c.eventInputSchema, response: c.eventResponseSchema, status: 201 },
  { method: 'patch', path: '/events/:id', tag: 'School life', summary: 'Change a calendar event', access: STAFF, body: c.eventInputSchema, response: c.eventResponseSchema },
  { method: 'delete', path: '/events/:id', tag: 'School life', summary: 'Delete a calendar event', access: STAFF, status: 204 },
  { method: 'get', path: '/calendar', tag: 'School life', summary: 'Events, assignment due dates and assessment openings in a period (students: their own classes)', access: [...STAFF, 'STUDENT'], query: c.calendarQuerySchema, response: c.calendarResponseSchema },

  // ---- Reports
  { method: 'get', path: '/reports/summary', tag: 'Reports', summary: 'The academy at a glance', access: STAFF, response: c.academyStatsResponseSchema },
  { method: 'get', path: '/reports/classes/:id', tag: 'Reports', summary: 'Attendance and average marks for each student of a class', access: STAFF, response: c.classReportResponseSchema },

  // ---- Welcome website
  { method: 'get', path: '/site/content', tag: 'Welcome website', summary: 'Everything the public welcome website shows and how it looks', access: 'public', response: c.siteContentResponseSchema },
  { method: 'put', path: '/site/content', tag: 'Welcome website', summary: 'Replace the welcome website content and design', access: 'system-admin', body: c.siteContentSchema, response: c.siteContentResponseSchema },
  { method: 'get', path: '/site/images', tag: 'Welcome website', summary: 'Pictures uploaded for the website, newest first', access: 'system-admin', query: page, response: c.siteImageListResponseSchema },
  { method: 'post', path: '/site/images', tag: 'Welcome website', summary: 'Upload a picture (the body is the image); returns its public address', access: 'system-admin', body: 'file', response: c.siteImageResponseSchema, status: 201 },
  { method: 'delete', path: '/site/images/:id', tag: 'Welcome website', summary: 'Delete a picture', access: 'system-admin', status: 204 },
  { method: 'get', path: '/site/images/:id', tag: 'Welcome website', summary: 'A website picture', access: 'public', response: 'file' },

  // ---- Homework images
  { method: 'post', path: '/assignments/:id/images', tag: 'Assignments', summary: 'Add an image to the homework (the body is the image)', access: STAFF, body: 'file', response: c.assignmentResponseSchema, status: 201 },
  { method: 'delete', path: '/assignments/:id/images/:imageId', tag: 'Assignments', summary: 'Remove an image from the homework', access: STAFF, status: 204 },
  { method: 'post', path: '/student/assignments/:id/submission/images', tag: 'Student', summary: 'Add a photo of written work to the hand-in (the body is the image)', access: STUDENT, body: 'file', response: c.myAssignmentResponseSchema, status: 201 },
  { method: 'delete', path: '/student/assignments/:id/submission/images/:imageId', tag: 'Student', summary: 'Remove a photo from the hand-in before it is marked', access: STUDENT, response: c.myAssignmentResponseSchema },
  { method: 'get', path: '/homework-images/:id', tag: 'Assignments', summary: "A homework image: staff any; a student their class's homework and their own photos", access: [...STAFF, 'STUDENT'], response: 'file' },

  // ---- Timetable
  { method: 'get', path: '/timetable', tag: 'Timetable', summary: 'Weekly timetable slots, optionally for one class', access: STAFF, query: page, response: c.timetableSlotListResponseSchema },
  { method: 'post', path: '/timetable', tag: 'Timetable', summary: 'Add a slot: class, day, times, subject, teacher, room, live class link', access: STAFF, body: c.timetableSlotInputSchema, response: c.timetableSlotResponseSchema, status: 201 },
  { method: 'patch', path: '/timetable/:id', tag: 'Timetable', summary: 'Change a slot', access: STAFF, body: c.timetableSlotUpdateSchema, response: c.timetableSlotResponseSchema },
  { method: 'delete', path: '/timetable/:id', tag: 'Timetable', summary: 'Remove a slot', access: STAFF, status: 204 },
  { method: 'get', path: '/student/timetable', tag: 'Timetable', summary: "The student's weekly timetable, with live class links", access: STUDENT, response: c.myTimetableResponseSchema },

  // ---- Study material library
  { method: 'get', path: '/materials', tag: 'Library', summary: 'Notes and previous-year papers, by subject, class or kind', access: STAFF, query: page.extend(c.materialListQuerySchema.shape), response: c.studyMaterialListResponseSchema },
  { method: 'post', path: '/materials', tag: 'Library', summary: 'Upload an item (PDF or picture); its details travel in the query string', access: STAFF, query: c.materialUploadQuerySchema, body: 'file', response: c.studyMaterialResponseSchema, status: 201 },
  { method: 'patch', path: '/materials/:id', tag: 'Library', summary: 'Change the title, subject, class, kind or year', access: STAFF, body: c.materialUpdateSchema, response: c.studyMaterialResponseSchema },
  { method: 'delete', path: '/materials/:id', tag: 'Library', summary: 'Remove an item and its file', access: STAFF, status: 204 },
  { method: 'get', path: '/materials/:id/file', tag: 'Library', summary: 'Download an item (students: only items for the academy or their classes)', access: [...STAFF, 'STUDENT'], response: 'file' },
  { method: 'get', path: '/student/materials', tag: 'Library', summary: "The student's library: items for the academy and for their classes", access: STUDENT, query: c.materialListQuerySchema, response: c.myMaterialsResponseSchema },

  // ---- Class teachers
  { method: 'get', path: '/classes/:id/teachers', tag: 'Academics', summary: 'Teachers assigned to a class', access: [...STAFF, 'STUDENT', 'GUARDIAN'], response: c.classTeacherListResponseSchema },
  { method: 'post', path: '/classes/:id/teachers', tag: 'Academics', summary: 'Assign a teacher to a class', access: ADMIN, body: c.addClassTeacherRequestSchema, status: 201 },
  { method: 'delete', path: '/classes/:id/teachers/:membershipId', tag: 'Academics', summary: 'Take a teacher off a class', access: ADMIN, status: 204 },

  // ---- Admission form
  { method: 'get', path: '/admissions/form/settings', tag: 'Admissions', summary: 'The website admission form as the academy set it up', access: ADMIN, response: c.admissionFormSettingsResponseSchema },
  { method: 'put', path: '/admissions/form/settings', tag: 'Admissions', summary: 'Change the form: open or closed, wording, programmes, questions', access: ADMIN, body: c.admissionFormSettingsSchema, response: c.admissionFormSettingsResponseSchema },

  // ---- Notifications
  { method: 'get', path: '/students/directory', tag: 'Notifications', summary: 'Students with their classes and guardians; search, class and "no guardian yet" filters', access: STAFF, query: page.extend(c.directoryQuerySchema.shape), response: c.directoryListResponseSchema },
  { method: 'post', path: '/notifications', tag: 'Notifications', summary: 'Send a notification to classes or students, their guardians or both', access: STAFF, body: c.notificationSendSchema, response: c.notificationSendResultSchema, status: 201 },
  { method: 'get', path: '/notifications', tag: 'Notifications', summary: 'Sent notifications with read counts (teachers: their own)', access: STAFF, query: page, response: c.sentNotificationListResponseSchema },
  { method: 'get', path: '/my/notifications', tag: 'Notifications', summary: 'My inbox, newest first, with the unread count', access: [...STUDENT, ...GUARDIAN], response: c.myNotificationsResponseSchema },
  { method: 'post', path: '/my/notifications/:id/read', tag: 'Notifications', summary: 'Mark one as read', access: [...STUDENT, ...GUARDIAN], status: 204 },
  { method: 'post', path: '/my/notifications/read-all', tag: 'Notifications', summary: 'Mark all as read', access: [...STUDENT, ...GUARDIAN], status: 204 },

  // ---- Doubts
  { method: 'get', path: '/doubts', tag: 'Doubts', summary: 'Doubts students asked on lessons, by status, class, course or search; open ones oldest first', access: STAFF, query: page.extend(c.doubtListQuerySchema.shape), response: c.doubtListResponseSchema },
  { method: 'put', path: '/doubts/:id/answer', tag: 'Doubts', summary: 'Answer a doubt, or change the answer', access: STAFF, body: c.doubtAnswerSchema, response: c.doubtResponseSchema },
  { method: 'delete', path: '/doubts/:id', tag: 'Doubts', summary: 'Remove a doubt', access: STAFF, status: 204 },
  { method: 'get', path: '/student/lessons/:id/doubts', tag: 'Doubts', summary: "The student's doubts on a lesson, and classmates' answered ones (without names)", access: STUDENT, response: c.lessonDoubtListResponseSchema },
  { method: 'post', path: '/student/lessons/:id/doubts', tag: 'Doubts', summary: 'Ask a doubt on a lesson of one of my courses', access: STUDENT, body: c.doubtQuestionSchema, response: c.lessonDoubtResponseSchema, status: 201 },
  { method: 'delete', path: '/student/doubts/:id', tag: 'Doubts', summary: 'Take back my own doubt before it is answered', access: STUDENT, status: 204 },

  // ---- Marking
  { method: 'get', path: '/marking/queue', tag: 'Marking', summary: 'Written exam answers and homework still waiting for a mark, oldest first', access: STAFF, response: c.markingQueueResponseSchema },

  // ---- Admissions
  { method: 'get', path: '/admissions/form', tag: 'Admissions', summary: 'Whether the website takes applications, and for which academy', access: 'public', response: c.admissionFormInfoResponseSchema },
  { method: 'post', path: '/admissions/apply', tag: 'Admissions', summary: "Apply for admission; also creates the parent's account (rate-limited)", access: 'public', body: c.admissionApplyRequestSchema, response: c.admissionApplyResponseSchema, status: 201 },
  { method: 'get', path: '/admissions', tag: 'Admissions', summary: 'Applications, with how many are at each stage', access: ['ACADEMY_ADMIN'], query: c.admissionListQuerySchema, response: c.admissionListResponseSchema },
  { method: 'get', path: '/admissions/:id', tag: 'Admissions', summary: 'One application with its history', access: ['ACADEMY_ADMIN'], response: c.admissionDetailResponseSchema },
  { method: 'patch', path: '/admissions/:id', tag: 'Admissions', summary: 'Move to another stage or set the follow-up date', access: ['ACADEMY_ADMIN'], body: c.updateAdmissionRequestSchema, response: c.admissionDetailResponseSchema },
  { method: 'post', path: '/admissions/:id/notes', tag: 'Admissions', summary: 'Add a note to the history', access: ['ACADEMY_ADMIN'], body: c.addAdmissionNoteRequestSchema, response: c.admissionDetailResponseSchema, status: 201 },
  { method: 'post', path: '/admissions/:id/admit', tag: 'Admissions', summary: 'Admit: create the student, link them to the parent, optionally place them in a class', access: ['ACADEMY_ADMIN'], body: c.admitRequestSchema, response: c.admissionDetailResponseSchema },
  { method: 'get', path: '/guardian/applications', tag: 'Admissions', summary: "The parent's own applications and their stage", access: ['GUARDIAN'], response: c.myApplicationListResponseSchema },

  // ---- Student
  { method: 'get', path: '/student/overview', tag: 'Student', summary: 'Everything about the signed-in student in one answer', access: STUDENT, response: c.studentOverviewResponseSchema },
  { method: 'get', path: '/student/classes', tag: 'Student', summary: 'The student\'s classes', access: STUDENT, response: c.myClassListResponseSchema },
  { method: 'get', path: '/student/courses', tag: 'Student', summary: 'Published courses of the student\'s classes', access: STUDENT, response: c.myCourseListResponseSchema },
  { method: 'get', path: '/student/courses/:id', tag: 'Student', summary: 'One such course with its lessons and files', access: STUDENT, response: c.courseDetailResponseSchema },
  { method: 'get', path: '/student/assessments', tag: 'Student', summary: 'Assessments set for the student, with the state of their attempt', access: STUDENT, response: c.myAssessmentListResponseSchema },
  { method: 'post', path: '/student/assessments/:id/start', tag: 'Student', summary: 'Start (or resume) the attempt; the deadline is fixed here', access: STUDENT, response: c.attemptResponseSchema },
  { method: 'get', path: '/student/attempts/:id', tag: 'Student', summary: 'The student\'s own attempt; the answer key appears only once it is marked', access: STUDENT, response: c.attemptResponseSchema },
  { method: 'post', path: '/student/attempts/:id/answers', tag: 'Student', summary: 'Save one answer (refused after the deadline)', access: STUDENT, body: c.saveAnswerRequestSchema, status: 204 },
  { method: 'post', path: '/student/attempts/:id/submit', tag: 'Student', summary: 'Hand in the attempt', access: STUDENT, response: c.attemptResponseSchema },
  { method: 'get', path: '/student/attendance', tag: 'Student', summary: 'The student\'s attendance record', access: STUDENT, response: c.attendanceOverviewResponseSchema },
  { method: 'get', path: '/student/assignments', tag: 'Student', summary: 'Assignments set for the student, with their submission', access: STUDENT, response: c.myAssignmentListResponseSchema },
  { method: 'post', path: '/student/assignments/:id/submission', tag: 'Student', summary: 'Hand in or update a written answer', access: STUDENT, body: c.submitAssignmentRequestSchema, response: c.myAssignmentResponseSchema },
  { method: 'post', path: '/student/assignments/:id/submission/file', tag: 'Student', summary: 'Attach a file to the submission, replacing any earlier one', access: STUDENT, body: 'file', response: c.myAssignmentResponseSchema, status: 201 },

  // ---- Guardian
  { method: 'get', path: '/guardian/children', tag: 'Guardian', summary: 'Students linked to the signed-in guardian', access: GUARDIAN, response: c.childListResponseSchema },
  { method: 'get', path: '/guardian/children/:id/overview', tag: 'Guardian', summary: 'Attendance, results, coursework and calendar of one linked student', access: GUARDIAN, response: c.studentOverviewResponseSchema },
];

const roleNames: Record<Role, string> = {
  ACADEMY_ADMIN: 'academy administrators',
  TEACHER: 'teachers',
  STUDENT: 'students',
  GUARDIAN: 'guardians',
};

function accessText(access: Access): string {
  if (access === 'public') return 'No sign-in needed.';
  if (access === 'signed-in') return 'Any signed-in user.';
  if (access === 'system-admin') return 'Platform administrators only.';
  return `Signed-in ${access.map((role) => roleNames[role]).join(' and ')} only, within their own academy.`;
}

/** JSON Schema for a contract. A shape that cannot be expressed is described loosely, never wrongly. */
function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): object {
  try {
    const { $schema: _dialect, ...rest } = z.toJSONSchema(schema, { io, unrepresentable: 'any', target: 'openapi-3.0' }) as Record<string, unknown>;
    return rest;
  } catch {
    return { type: 'object' };
  }
}

const json = (schema: object) => ({ 'application/json': { schema } });
const errorResponse = (description: string) => ({
  description,
  content: json({ $ref: '#/components/schemas/Error' }),
});
const binary = { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } };

function toOpenApi(operation: Operation): object {
  const { access } = operation;
  const pathParams = [...operation.path.matchAll(/:(\w+)/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  }));
  const querySchema = operation.query ? (jsonSchema(operation.query, 'input') as { properties?: Record<string, object>; required?: string[] }) : null;
  const queryParams = Object.entries(querySchema?.properties ?? {}).map(([name, schema]) => ({
    name,
    in: 'query',
    required: querySchema?.required?.includes(name) ?? false,
    schema,
  }));

  const status = String(operation.status ?? 200);
  const success =
    operation.response === undefined
      ? { description: 'Done; no content' }
      : operation.response === 'file'
        ? { description: 'The file', content: binary }
        : { description: 'Success', content: json(jsonSchema(operation.response, 'output')) };

  const writes = operation.method !== 'get';
  return {
    tags: [operation.tag],
    summary: operation.summary,
    description:
      accessText(access) +
      (writes && access !== 'public' ? ' Send the CSRF token from the session in the `X-CSRF-Token` header.' : '') +
      (operation.body === 'file'
        ? ' The request body is the file itself; its `Content-Type` must be an allowed type and its name goes URI-encoded in `X-File-Name`.'
        : ''),
    ...(access === 'public' ? {} : { security: [{ sessionCookie: [] }] }),
    ...(pathParams.length + queryParams.length > 0 ? { parameters: [...pathParams, ...queryParams] } : {}),
    ...(operation.body === undefined
      ? {}
      : {
          requestBody: {
            required: true,
            content: operation.body === 'file' ? binary : json(jsonSchema(operation.body, 'input')),
          },
        }),
    responses: {
      [status]: success,
      ...(operation.body !== undefined || operation.query ? { '400': errorResponse('The request is not valid') } : {}),
      ...(access === 'public' ? {} : { '401': errorResponse('Not signed in'), '403': errorResponse('Not allowed for this role, or the CSRF token is missing') }),
      ...(pathParams.length > 0 ? { '404': errorResponse('No such record in the caller\'s academy') } : {}),
      '429': errorResponse('Too many requests'),
    },
  };
}

const paths: Record<string, Record<string, object>> = {};
for (const operation of operations) {
  const path = operation.path.replace(/:(\w+)/g, '{$1}');
  (paths[path] ??= {})[operation.method] = toOpenApi(operation);
}

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'LMS API',
    version: API_VERSION,
    description:
      'Shared backend for the administration, student and guardian portals. ' +
      'Success responses are `{ data }` (lists add `meta`); failures are `{ error: { code, message, details? } }`. ' +
      'Every record belongs to one academy: the academy is taken from the signed-in session, never from the request, ' +
      'and a record of another academy is answered with 404.',
  },
  servers: [{ url: '/api/v1' }],
  tags: [...new Set(operations.map((operation) => operation.tag))].map((name) => ({ name })),
  paths,
  components: {
    securitySchemes: {
      sessionCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'lms_session_admin',
        description:
          'HttpOnly session cookie set by POST /auth/login. Each portal has its own: ' +
          '`lms_session_admin`, `lms_session_student`, `lms_session_guardian`.',
      },
    },
    schemas: { Error: jsonSchema(c.apiErrorSchema, 'output') },
  },
};
