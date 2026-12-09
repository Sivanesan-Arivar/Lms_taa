import { z } from 'zod';
import { dataEnvelope } from './envelope.js';

/*
 * Everything the public welcome website shows and how it looks. One record, edited in the
 * administration portal by a platform administrator and read by the website without signing in.
 *
 * Every value is plain text, a colour or an address: nothing here is ever treated as HTML.
 * Addresses are limited to web, mail, telephone and same-site links, so a saved link can
 * never run a script.
 */

const text = (max: number) => z.string().trim().max(max);
const requiredText = (max: number) => z.string().trim().min(1).max(max);

/** A six-digit colour such as #27348b. */
export const colourSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour such as #27348b');

/** Where a button or link leads. Empty hides the link. */
export const linkUrlSchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^$|^(https?:\/\/|mailto:|tel:|#|\/(?!\/))/i, 'Start with https://, mailto:, tel:, # or /');

/** An image address: a file of the website itself ("/taa-logo.png") or a web address. */
export const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^(https:\/\/|http:\/\/|\/(?!\/))/i, 'Start with https:// or /');

export const SITE_SECTION_KEYS = [
  'stats',
  'programmes',
  'features',
  'achievers',
  'testimonials',
  'faqs',
  'contact',
] as const;
export type SiteSectionKey = (typeof SITE_SECTION_KEYS)[number];

export const SITE_ICONS = [
  'video',
  'test',
  'assignment',
  'results',
  'calendar',
  'parents',
  'book',
  'target',
  'clock',
  'star',
  'shield',
  'teacher',
] as const;
export type SiteIcon = (typeof SITE_ICONS)[number];

export const SITE_FONTS = ['Poppins', 'System', 'Serif'] as const;
export const SITE_CORNERS = ['round', 'soft', 'square'] as const;

const MAX_ITEMS = 24;
const heading = { eyebrow: text(60), title: requiredText(120), subtitle: text(300) };

export const siteContentSchema = z.object({
  brand: z.object({
    name: requiredText(80),
    shortName: requiredText(12),
    tagline: text(120),
    logoUrl: imageUrlSchema,
  }),

  theme: z.object({
    primary: colourSchema,
    accent: colourSchema,
    highlight: colourSchema,
    heroFrom: colourSchema,
    heroTo: colourSchema,
    loginFrom: colourSchema,
    loginTo: colourSchema,
    font: z.enum(SITE_FONTS),
    corners: z.enum(SITE_CORNERS),
  }),

  /** The thin strip above the header. */
  announcement: z.object({
    visible: z.boolean(),
    text: text(160),
    linkLabel: text(40),
    linkUrl: linkUrlSchema,
  }),

  header: z.object({
    locationLabel: text(40),
    locationLinkLabel: text(30),
    locationUrl: linkUrlSchema,
    phone: text(20),
    loginLabel: requiredText(20),
    /** Links in the second row, after the sections of the page. */
    extraLinks: z.array(z.object({ label: requiredText(30), url: linkUrlSchema, badge: text(8) })).max(6),
  }),

  hero: z.object({
    eyebrow: text(80),
    title: requiredText(120),
    subtitle: text(400),
    primaryLabel: text(40),
    primaryUrl: linkUrlSchema,
    secondaryLabel: text(40),
    secondaryUrl: linkUrlSchema,
    points: z.array(requiredText(80)).max(6),
    tiles: z.array(z.object({ title: requiredText(40), detail: text(120), colour: colourSchema })).max(6),
  }),

  /** The order of the page below the hero, which parts are shown, and their names in the menu. */
  sections: z
    .array(z.object({ key: z.enum(SITE_SECTION_KEYS), visible: z.boolean(), navLabel: requiredText(30) }))
    .refine(
      (list) =>
        list.length === SITE_SECTION_KEYS.length && new Set(list.map((entry) => entry.key)).size === list.length,
      'Every section must be listed exactly once',
    ),

  stats: z.object({
    ...heading,
    items: z.array(z.object({ value: requiredText(12), label: requiredText(80) })).max(8),
  }),

  programmes: z.object({
    ...heading,
    items: z
      .array(z.object({ name: requiredText(60), audience: text(80), detail: text(300), badge: text(16) }))
      .max(MAX_ITEMS),
  }),

  features: z.object({
    ...heading,
    items: z
      .array(z.object({ icon: z.enum(SITE_ICONS), title: requiredText(60), detail: text(300) }))
      .max(MAX_ITEMS),
  }),

  achievers: z.object({
    ...heading,
    items: z
      .array(z.object({ name: requiredText(80), achievement: requiredText(80), detail: text(200) }))
      .max(MAX_ITEMS),
  }),

  testimonials: z.object({
    ...heading,
    items: z.array(z.object({ quote: requiredText(600), name: requiredText(80), role: text(80) })).max(MAX_ITEMS),
  }),

  faqs: z.object({
    ...heading,
    items: z.array(z.object({ question: requiredText(200), answer: requiredText(1000) })).max(MAX_ITEMS),
  }),

  contact: z.object({
    ...heading,
    addressLines: z.array(requiredText(120)).max(6),
    phones: z.array(requiredText(20)).max(6),
    emails: z.array(z.email().max(120)).max(6),
    hours: text(120),
    mapUrl: linkUrlSchema,
    buttonLabel: text(40),
    buttonUrl: linkUrlSchema,
  }),

  /** The sign-in page that the Login button opens. */
  login: z.object({
    title: requiredText(80),
    subtitle: text(300),
    studentLabel: requiredText(30),
    studentDetail: text(160),
    guardianLabel: requiredText(30),
    guardianDetail: text(160),
    teacherLabel: requiredText(30),
    teacherDetail: text(160),
    helpText: text(300),
    /** The link to the admission form under the sign-in form. Empty hides it. */
    applyLabel: text(60),
    showStaffLink: z.boolean(),
  }),

  footer: z.object({
    about: text(400),
    links: z.array(z.object({ label: requiredText(40), url: linkUrlSchema })).max(12),
    copyright: text(160),
  }),
});
export type SiteContent = z.infer<typeof siteContentSchema>;

export const siteContentResponseSchema = dataEnvelope(siteContentSchema);

/**
 * What the website shows until an administrator saves something else, and what it falls back
 * to when the API cannot be reached. The academy facts were taken from the academy's own
 * website in December 2026; check the figures and contact details with the academy.
 * Achievers and testimonials start empty on purpose: only real ones belong there.
 */
export const defaultSiteContent: SiteContent = {
  brand: {
    name: 'Thamarai Achievers Academy',
    shortName: 'TAA',
    tagline: 'Winning Through Knowledge',
    logoUrl: '/taa-logo.png',
  },
  theme: {
    primary: '#27348b',
    accent: '#a3158f',
    highlight: '#e39a1c',
    heroFrom: '#141b52',
    heroTo: '#7a1272',
    loginFrom: '#1c2666',
    loginTo: '#a3158f',
    font: 'Poppins',
    corners: 'round',
  },
  announcement: {
    visible: true,
    text: 'Admissions are open for NEET, JEE and Foundation batches.',
    linkLabel: 'Apply now',
    linkUrl: '/admission',
  },
  header: {
    locationLabel: 'Thanjavur',
    locationLinkLabel: 'Directions',
    locationUrl: '#contact',
    phone: '8012597421',
    loginLabel: 'Login',
    extraLinks: [
      { label: 'Admissions', url: '/admission', badge: 'OPEN' },
    ],
  },
  hero: {
    eyebrow: 'NEET · JEE · Foundation coaching in Thanjavur',
    title: 'Prepare for NEET and JEE with a classroom that stays with you',
    subtitle:
      'Classroom coaching at Thamarai Achievers Academy, backed by an online classroom: recorded lessons, timed tests, assignments, attendance and results in one place.',
    primaryLabel: 'Go to my classroom',
    primaryUrl: '/login',
    secondaryLabel: 'Apply for admission',
    secondaryUrl: '/admission',
    points: ['Recorded video lessons', 'Timed online tests', 'Parents follow progress'],
    tiles: [
      { title: 'NEET', detail: 'Medical entrance, with crash and repeaters courses', colour: '#27348b' },
      { title: 'JEE', detail: 'Main and Advanced', colour: '#a3158f' },
      { title: 'Foundation', detail: 'IIT - NEET Foundation for Class 11 and 12', colour: '#c27a0a' },
      { title: 'Olympiad and NTSE', detail: 'Talent Olympiad, NTSE and KVPY', colour: '#0f7a70' },
    ],
  },
  sections: [
    { key: 'features', visible: true, navLabel: 'Online Classroom' },
    { key: 'programmes', visible: true, navLabel: 'Courses' },
    { key: 'stats', visible: true, navLabel: 'Results' },
    { key: 'achievers', visible: true, navLabel: 'Achievers' },
    { key: 'testimonials', visible: true, navLabel: 'Students Say' },
    { key: 'faqs', visible: true, navLabel: 'FAQs' },
    { key: 'contact', visible: true, navLabel: 'Contact' },
  ],
  stats: {
    eyebrow: 'Results',
    title: 'Results our students have earned',
    subtitle: 'As published by the academy.',
    items: [
      { value: '99%', label: 'of enrolled students cleared NEET' },
      { value: '~100', label: 'students in government MBBS seats' },
      { value: '60%', label: 'of students cleared JEE Main' },
      { value: '14', label: 'students placed in NIT Trichy' },
    ],
  },
  programmes: {
    eyebrow: 'Courses',
    title: 'Coaching for competitive examinations',
    subtitle: 'Choose the course that matches your goal and your class.',
    items: [
      { name: 'NEET', audience: 'Class 11 and 12', detail: 'Coaching for the medical entrance examination alongside school.', badge: 'Medical' },
      { name: "NEET Repeaters' Course", audience: 'After Class 12', detail: 'A full year of preparation for students attempting NEET again.', badge: 'Medical' },
      { name: 'NEET Crash Course', audience: 'Before the examination', detail: 'Short, intensive revision and practice before NEET.', badge: 'Medical' },
      { name: 'JEE Main and Advanced', audience: 'Class 11 and 12', detail: 'Coaching for the engineering entrance examinations.', badge: 'Engineering' },
      { name: 'IIT - NEET Foundation', audience: 'School students', detail: 'An early start on the concepts that NEET and JEE build on.', badge: 'Foundation' },
      { name: 'Talent Olympiad, NTSE and KVPY', audience: 'School students', detail: 'Preparation for talent and scholarship examinations.', badge: 'Scholarship' },
      { name: 'IISER, NISER and IIST', audience: 'Class 12', detail: 'Preparation for admission to science and research institutes.', badge: 'Science' },
      { name: 'UCEED', audience: 'Class 12', detail: 'Preparation for the undergraduate design entrance examination.', badge: 'Design' },
    ],
  },
  features: {
    eyebrow: 'Online Classroom',
    title: 'Everything from the classroom, online',
    subtitle: 'The student and parent portals keep your coaching in one place between classes.',
    items: [
      { icon: 'video', title: 'Video lessons', detail: 'Watch each lesson again whenever you need it, with the notes and files beside it.' },
      { icon: 'test', title: 'Tests and quizzes', detail: 'Timed tests on the portal, with choice questions marked the moment you hand in.' },
      { icon: 'assignment', title: 'Assignments', detail: "Hand in your work online and read your teacher's marks and feedback." },
      { icon: 'results', title: 'Results', detail: 'Every marked test and assignment in one place, so you know where you stand.' },
      { icon: 'calendar', title: 'Attendance and calendar', detail: 'Your attendance record, upcoming tests, due dates and academy events.' },
      { icon: 'parents', title: 'Parents stay informed', detail: "Parents see their child's attendance, results and coursework in their own portal." },
    ],
  },
  achievers: {
    eyebrow: 'Achievers',
    title: 'Our achievers',
    subtitle: '',
    items: [],
  },
  testimonials: {
    eyebrow: 'Students Say',
    title: 'What students and parents say',
    subtitle: '',
    items: [],
  },
  faqs: {
    eyebrow: 'FAQs',
    title: 'Questions about the online classroom',
    subtitle: '',
    items: [
      { question: 'How do I get my login?', answer: 'Logins are created by the academy for enrolled students and their parents. Contact the academy office if you have not received yours.' },
      { question: 'I am a parent. Which login do I use?', answer: 'Choose Parent Login on the login page. Parents have their own account, separate from the student account.' },
      { question: 'I forgot my password. What should I do?', answer: 'Use "Forgot password?" on the login page. A link to set a new password is sent to your email address.' },
    ],
  },
  contact: {
    eyebrow: 'Contact',
    title: 'Talk to the academy',
    subtitle: 'Visit, call or write to us about admissions and courses.',
    addressLines: ['Plot no. 20, Maruthupandiyar Nagar, Kodikallur', 'Karunthattangudi post, Thanjavur - 613 002'],
    phones: ['8012597421', '7806812920', '9361803029'],
    emails: ['info@thamaraiachieversacademy.org', 'admissions@thamaraiachieversacademy.org'],
    hours: '',
    mapUrl: '',
    buttonLabel: 'Apply for admission',
    buttonUrl: '/admission',
  },
  login: {
    title: 'Welcome back',
    subtitle: 'Sign in to your online classroom.',
    studentLabel: 'Student Login',
    studentDetail: 'Lessons, tests, assignments and results.',
    guardianLabel: 'Parent Login',
    guardianDetail: "Follow your child's attendance and progress.",
    teacherLabel: 'Teacher Login',
    teacherDetail: 'Classes, tests, marking and attendance.',
    helpText: 'Students get their login when they are admitted, and parents when they apply for admission.',
    applyLabel: 'New student? Apply for admission',
    /** No longer shown: staff sign in on the staff portal's own address. Kept so saved content still loads. */
    showStaffLink: false,
  },
  footer: {
    about: 'Thamarai Achievers Academy, Thanjavur. Coaching for NEET, JEE and other competitive examinations.',
    links: [{ label: 'Academy website', url: 'https://www.thamaraiachieversacademy.org' }],
    copyright: 'Thamarai Achievers Academy. All rights reserved.',
  },
};
