import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError, apiSend } from '../api/client';
import { PASSWORD_MIN_LENGTH, messageResponseSchema } from '../contracts';
import { useSession } from '../session/SessionProvider';

const fieldClass = 'mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';

const roleNames: Record<string, string> = {
  ACADEMY_ADMIN: 'Academy administrator',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
  GUARDIAN: 'Guardian',
};

/** Who is signed in, and a way to change the password without signing out. */
export function ProfilePage() {
  const session = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: () =>
      apiSend('POST', '/auth/password/change', { currentPassword: current, newPassword: next }, messageResponseSchema),
    onSuccess: () => {
      setCurrent('');
      setNext('');
      setConfirm('');
    },
    onError: (error) =>
      setProblem(error instanceof ApiError ? error.message : 'The password could not be changed. Try again.'),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    change.reset();
    if (next.length < PASSWORD_MIN_LENGTH) {
      setProblem(`The new password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    if (next !== confirm) {
      setProblem('The two new passwords do not match.');
      return;
    }
    setProblem(null);
    change.mutate();
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="profile-title">
        <h2 id="profile-title" className="text-base font-semibold text-ink">
          Your account
        </h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Name</dt>
            <dd className="text-ink">{session.user.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Email</dt>
            <dd className="text-ink">{session.user.email}</dd>
          </div>
          {session.memberships.map((membership) => (
            <div key={membership.id}>
              <dt className="text-xs text-muted">{membership.academyName}</dt>
              <dd className="text-ink">{roleNames[membership.role] ?? membership.role}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-muted">To correct your name or email, ask your academy's administrator.</p>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="password-title">
        <h2 id="password-title" className="text-base font-semibold text-ink">
          Change password
        </h2>
        <p className="mt-1 text-sm text-muted">Every other browser you are signed in on will be signed out.</p>
        <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
          {problem && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {problem}
            </p>
          )}
          {change.isSuccess && (
            <p role="status" className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
              Your password has been changed.
            </p>
          )}
          <label className="block text-sm font-medium text-ink">
            Current password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            New password
            <input
              type="password"
              autoComplete="new-password"
              required
              value={next}
              onChange={(event) => setNext(event.target.value)}
              className={fieldClass}
            />
            <span className="mt-1 block text-xs font-normal text-muted">At least {PASSWORD_MIN_LENGTH} characters.</span>
          </label>
          <label className="block text-sm font-medium text-ink">
            Repeat new password
            <input
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className={fieldClass}
            />
          </label>
          <button
            type="submit"
            disabled={change.isPending || !current || !next || !confirm}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50"
          >
            {change.isPending ? 'Saving…' : 'Change password'}
          </button>
        </form>
      </section>
    </div>
  );
}
