import { ArrowLeft, CheckCircle2, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiUrl, portalUrls } from '../../config/portals';
import {
  ADMISSION_GRADES,
  DEFAULT_ADMISSION_FORM,
  PASSWORD_MIN_LENGTH,
  admissionFormInfoResponseSchema,
  apiErrorSchema,
  type AdmissionFormSettings,
  type SiteContent,
} from '../../contracts';
import { CustomQuestions } from './CustomQuestions';
import { Field, Section, fieldClass as field } from './Field';

const NOT_SURE = 'Not sure yet';

interface AdmissionPageProps {
  content: SiteContent;
  /** Where the browser is sent after applying. Replaced in tests. */
  navigate?: (url: string) => void;
}

type Stage = { kind: 'form' } | { kind: 'sending' } | { kind: 'done'; signedIn: false };

/**
 * The admission form. Sending it creates the application and the parent's account in one
 * step; the parent is then signed in to the guardian portal to follow the application.
 * Passwords go to the API only and are kept nowhere in the browser.
 */
export function AdmissionPage({ content, navigate = (url) => window.location.assign(url) }: AdmissionPageProps) {
  const { brand, programmes } = content;
  const [open, setOpen] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<AdmissionFormSettings>(DEFAULT_ADMISSION_FORM);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [stage, setStage] = useState<Stage>({ kind: 'form' });
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  // Spam protection: the token that comes with the form, and a trap field only bots fill in.
  const [formToken, setFormToken] = useState<string | undefined>(undefined);
  const [trap, setTrap] = useState('');
  const [form, setForm] = useState({
    studentName: '',
    dateOfBirth: '',
    grade: '',
    programme: '',
    currentSchool: '',
    parentName: '',
    phone: '',
    email: '',
    password: '',
    confirm: '',
    message: '',
    consent: false,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiUrl}/admissions/form`, { signal: controller.signal })
      .then(async (response) => {
        const info = admissionFormInfoResponseSchema.parse(await response.json()).data;
        setSettings(info.form ?? DEFAULT_ADMISSION_FORM);
        setFormToken(info.formToken);
        setOpen(info.open);
      })
      .catch(() => {
        if (!controller.signal.aborted) setOpen(true); // let the send itself report a problem
      });
    return () => controller.abort();
  }, []);

  // The academy's own programme list, else the courses on the website; "Not sure yet" is always offered.
  const offered = settings.programmes.length > 0 ? settings.programmes : programmes.items.map((item) => item.name);
  const courses = [...offered.filter((course) => course !== NOT_SURE), NOT_SURE];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (stage.kind === 'sending') return;
    setError(null);
    if (form.password !== form.confirm) {
      setError('The two passwords are not the same.');
      return;
    }
    setStage({ kind: 'sending' });
    const { confirm: _confirm, dateOfBirth, currentSchool, message, ...rest } = form;
    // Only the questions on the form are sent, and only the ones answered.
    const asked = new Set(settings.questions.map((question) => question.id));
    const sentAnswers = Object.fromEntries(
      Object.entries(answers)
        .map(([id, value]) => [id, value.trim()] as const)
        .filter(([id, value]) => asked.has(id) && value !== ''),
    );
    const body = {
      ...rest,
      ...(settings.askDateOfBirth && dateOfBirth ? { dateOfBirth } : {}),
      ...(settings.askCurrentSchool ? { currentSchool } : {}),
      ...(settings.askMessage ? { message } : {}),
      ...(Object.keys(sentAnswers).length > 0 ? { answers: sentAnswers } : {}),
      ...(formToken ? { formToken } : {}),
      website: trap,
    };
    try {
      const response = await fetch(`${apiUrl}/admissions/apply`, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const parsed = apiErrorSchema.safeParse(await response.json().catch(() => null));
        const details = parsed.success ? (parsed.data.error.details ?? []) : [];
        setError(
          details.length > 0
            ? details.map((detail) => detail.message).join(' ')
            : parsed.success
              ? parsed.data.error.message
              : 'The application could not be sent. Please try again.',
        );
        setStage({ kind: 'form' });
        return;
      }

      // Sign the parent in to their portal, where the application can be followed.
      const login = await fetch(`${apiUrl}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: form.email.trim(), password: form.password, portal: 'guardian' }),
      }).catch(() => null);
      setForm((current) => ({ ...current, password: '', confirm: '' }));
      if (login?.ok) {
        navigate(`${portalUrls.guardian}/admission`);
        return;
      }
      setStage({ kind: 'done', signedIn: false });
    } catch {
      setError('The server could not be reached. Check your connection and try again.');
      setStage({ kind: 'form' });
    }
  }

  const sending = stage.kind === 'sending';

  return (
    <div className="login-page flex min-h-dvh flex-col items-center px-3 py-8 sm:px-4 sm:py-12">
      <main className="login-card w-full max-w-3xl rounded-2xl bg-white p-5 sm:p-9">
        <a href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-primary">
          <ArrowLeft size={14} aria-hidden="true" /> Back to website
        </a>
        <div className="mt-5 text-center">
          <img src={brand.logoUrl} alt={brand.name} className="mx-auto h-14 w-auto" />
          <h1 className="mt-5 text-2xl font-bold text-ink">{settings.title}</h1>
          {settings.intro && <p className="mt-1.5 whitespace-pre-line text-sm text-muted">{settings.intro}</p>}
        </div>

        {stage.kind === 'done' ? (
          <div role="status" className="mt-8 rounded-xl bg-success-soft p-6 text-center">
            <CheckCircle2 size={36} aria-hidden="true" className="mx-auto text-success" />
            <h2 className="mt-3 text-lg font-semibold text-ink">Application received</h2>
            {settings.successMessage && <p className="mt-1 whitespace-pre-line text-sm text-ink">{settings.successMessage}</p>}
            <p className="mt-1 text-sm text-ink">
              Your parent account is ready. Sign in with <strong>Parent Login</strong> to follow the application.
            </p>
            <a
              href="/login?portal=guardian"
              className="mt-5 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-strong"
            >
              Go to Parent Login
            </a>
          </div>
        ) : open === false ? (
          <p role="status" className="mt-8 rounded-xl bg-canvas p-5 text-center text-sm text-ink">
            Online applications are not open at the moment. Please contact the academy.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-6" aria-label="Admission application">
            <Section title="About the student">
              <Field label="Student's full name">
                {(id) => <input id={id} required maxLength={120} autoComplete="off" value={form.studentName} onChange={(e) => set('studentName', e.target.value)} className={field} />}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                {settings.askDateOfBirth && (
                  <Field label="Date of birth" optional>
                    {(id) => <input id={id} type="date" value={form.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} className={field} />}
                  </Field>
                )}
                <Field label="Class this year">
                  {(id) => (
                    <select id={id} required value={form.grade} onChange={(e) => set('grade', e.target.value)} className={field}>
                      <option value="">Choose…</option>
                      {ADMISSION_GRADES.map((grade) => (
                        <option key={grade}>{grade}</option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Course">
                  {(id) => (
                    <select id={id} required value={form.programme} onChange={(e) => set('programme', e.target.value)} className={field}>
                      <option value="">Choose…</option>
                      {courses.map((course) => (
                        <option key={course}>{course}</option>
                      ))}
                    </select>
                  )}
                </Field>
                {settings.askCurrentSchool && (
                  <Field label="Current school" optional>
                    {(id) => <input id={id} maxLength={160} value={form.currentSchool} onChange={(e) => set('currentSchool', e.target.value)} className={field} />}
                  </Field>
                )}
              </div>
            </Section>

            <Section title="Parent or guardian">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your full name">
                  {(id) => <input id={id} required maxLength={120} autoComplete="name" value={form.parentName} onChange={(e) => set('parentName', e.target.value)} className={field} />}
                </Field>
                <Field label="Mobile number">
                  {(id) => <input id={id} required type="tel" autoComplete="tel" placeholder="98765 43210" value={form.phone} onChange={(e) => set('phone', e.target.value)} className={field} />}
                </Field>
              </div>
            </Section>

            <Section
              title="Your parent account"
              text="Use this email and password with Parent Login to follow the application, and later your child's progress."
            >
              <Field label="Email address">
                {(id) => <input id={id} required type="email" autoComplete="username" value={form.email} onChange={(e) => set('email', e.target.value)} className={field} />}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Choose a password" hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}>
                  {(id) => (
                    <div className="relative">
                      <input
                        id={id}
                        required
                        minLength={PASSWORD_MIN_LENGTH}
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(e) => set('password', e.target.value)}
                        className={`${field} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((shown) => !shown)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 mt-[3px] flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:text-primary"
                      >
                        {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                      </button>
                    </div>
                  )}
                </Field>
                <Field label="Type the password again">
                  {(id) => (
                    <input
                      id={id}
                      required
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={form.confirm}
                      onChange={(e) => set('confirm', e.target.value)}
                      className={field}
                    />
                  )}
                </Field>
              </div>
            </Section>

            <CustomQuestions
              questions={settings.questions}
              answers={answers}
              onChange={(id, value) => setAnswers((current) => ({ ...current, [id]: value }))}
            />

            <Section title={settings.askMessage ? 'Anything else?' : 'Before you send'}>
              {settings.askMessage && (
                <Field label="Message to the academy" optional>
                  {(id) => <textarea id={id} rows={3} maxLength={2000} value={form.message} onChange={(e) => set('message', e.target.value)} className={field} />}
                </Field>
              )}
              <label className="flex items-start gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  required
                  checked={form.consent}
                  onChange={(e) => set('consent', e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                <span>
                  I agree that {brand.name} may contact me by phone, SMS or email about this application.
                </span>
              </label>
            </Section>

            {/* Spam trap: kept off screen and away from keyboards and screen readers; bots fill it in. */}
            <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
              <label>
                Website
                <input type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={sending}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white shadow-md hover:bg-primary-strong disabled:opacity-70"
            >
              {sending && <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />}
              {sending ? 'Sending…' : 'Send application'}
            </button>
            <p className="text-center text-xs text-muted">
              Already applied?{' '}
              <a href="/login?portal=guardian" className="font-medium text-primary-strong hover:underline">
                Sign in with Parent Login
              </a>
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
