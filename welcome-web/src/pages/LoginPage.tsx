import { ArrowLeft, Eye, EyeOff, GraduationCap, LoaderCircle, Presentation, UsersRound, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiUrl, portalUrls, staffLoginUrl } from '../config/portals';
import { apiErrorSchema, type SiteContent } from '../contracts';

type LoginPortal = 'student' | 'guardian' | 'admin';

interface LoginPageProps {
  content: SiteContent;
  /** Where the browser is sent after signing in. Replaced in tests. */
  navigate?: (url: string) => void;
}

/**
 * The page the Login button opens: choose Student or Parent, then sign in.
 *
 * The password goes straight to the API over the network and is kept nowhere: not in
 * storage, not in the address. The API answers with an HttpOnly session cookie for the
 * chosen portal, which this page can never read, and the browser is then sent to that
 * portal. Whether the account really is a student's or a parent's is decided by the API.
 */
export function LoginPage({ content, navigate = (url) => window.location.assign(url) }: LoginPageProps) {
  const { brand, login } = content;
  const requested = new URLSearchParams(window.location.search).get('portal');
  const [portal, setPortal] = useState<LoginPortal>(
    requested === 'guardian' ? 'guardian' : requested === 'teacher' || requested === 'admin' ? 'admin' : 'student',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choices: { portal: LoginPortal; label: string; detail: string; icon: LucideIcon }[] = [
    { portal: 'student', label: login.studentLabel, detail: login.studentDetail, icon: GraduationCap },
    { portal: 'guardian', label: login.guardianLabel, detail: login.guardianDetail, icon: UsersRound },
    { portal: 'admin', label: login.teacherLabel, detail: login.teacherDetail, icon: Presentation },
  ];
  const chosen = choices.find((choice) => choice.portal === portal) ?? choices[0]!;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${apiUrl}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, portal }),
      });
      if (response.ok) {
        setPassword('');
        navigate(`${portalUrls[portal]}/`);
        return;
      }
      const parsed = apiErrorSchema.safeParse(await response.json().catch(() => null));
      setError(parsed.success ? parsed.data.error.message : 'Sign-in did not work. Please try again.');
    } catch {
      setError('The server could not be reached. Check your connection and try again.');
    }
    setBusy(false);
  }

  const field =
    'login-field mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted';

  return (
    <div className="login-page flex min-h-dvh flex-col items-center justify-center px-3 py-8 sm:px-4 sm:py-10">
      <main className="login-card w-full max-w-xl rounded-2xl bg-white p-5 sm:p-9">
        <a href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-primary">
          <ArrowLeft size={14} aria-hidden="true" /> Back to website
        </a>

        <div className="mt-5 text-center">
          <img src={brand.logoUrl} alt={brand.name} className="mx-auto h-14 w-auto" />
          <h1 className="mt-5 text-2xl font-bold text-ink">{login.title}</h1>
          {login.subtitle && <p className="mt-1.5 text-sm text-muted">{login.subtitle}</p>}
        </div>

        <div role="radiogroup" aria-label="Who is signing in" className="mt-7 grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
          {choices.map(({ portal: value, label, detail, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={portal === value}
              onClick={() => {
                setPortal(value);
                setError(null);
              }}
              className={`login-choice rounded-xl border-2 border-line p-3.5 text-left ${portal === value ? 'is-chosen' : 'hover:border-primary'}`}
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                  portal === value ? 'bg-primary text-white' : 'bg-primary-soft text-primary'
                }`}
              >
                <Icon size={20} aria-hidden="true" />
              </span>
              <span className="mt-3 block text-sm font-semibold text-ink">{label}</span>
              {detail && <span className="mt-0.5 block text-xs text-muted">{detail}</span>}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="text-sm font-medium text-ink">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={field}
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-sm font-medium text-ink">
                Password
              </label>
              <a href={`${portalUrls[portal]}/forgot-password`} className="text-xs font-medium text-primary-strong hover:underline">
                Forgot password?
              </a>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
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
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white shadow-md hover:bg-primary-strong disabled:opacity-70"
          >
            {busy && <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />}
            {busy ? 'Signing in…' : `Sign in · ${chosen.label}`}
          </button>
        </form>

        {login.helpText && <p className="mt-5 text-center text-xs text-muted">{login.helpText}</p>}
        {login.applyLabel && (
          <a
            href="/admission"
            className="mt-4 flex w-full items-center justify-center rounded-lg border-2 border-primary px-5 py-2.5 text-sm font-semibold text-primary-strong hover:bg-primary-soft"
          >
            {login.applyLabel}
          </a>
        )}
        {login.showStaffLink && (
          <p className="mt-4 text-center text-xs text-muted">
            Platform administrator?{' '}
            <a href={staffLoginUrl} className="font-medium text-primary-strong hover:underline">
              Sign in here
            </a>
          </p>
        )}
      </main>
      <p className="mt-6 text-center text-xs text-white/85">
        {brand.name}
        {brand.tagline && ` · ${brand.tagline}`}
      </p>
    </div>
  );
}
