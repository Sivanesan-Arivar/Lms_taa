import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { FormError, SessionLayout, fieldClass, primaryButtonClass } from '../../components/SessionLayout';
import { PASSWORD_MIN_LENGTH } from '../../contracts';
import { requestPasswordReset, resetPassword } from '../../session/sessionApi';

const backToSignIn = (
  <p className="mt-5 text-center text-sm">
    <Link to="/login" className="font-medium text-primary-strong hover:underline">
      Back to sign in
    </Link>
  </p>
);

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      setSent(await requestPasswordReset(email));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'The request failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SessionLayout title="Reset your password">
      {sent ? (
        <p role="status" className="rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success">
          {sent}
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <p className="text-sm text-muted">
            Enter your email and we will send a link to choose a new password.
          </p>
          <FormError message={error} />
          <label className="block text-sm font-medium text-ink">
            Email
            <input
              type="email"
              name="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={fieldClass}
            />
          </label>
          <button type="submit" disabled={busy || !email} className={primaryButtonClass}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
      {backToSignIn}
    </SessionLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      setDone(await resetPassword(token, password));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'The request failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SessionLayout title="Choose a new password">
      {!token ? (
        <FormError message="This reset link is incomplete. Request a new one." />
      ) : done ? (
        <p role="status" className="rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success">
          {done}
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormError message={error} />
          <label className="block text-sm font-medium text-ink">
            New password
            <input
              type="password"
              name="new-password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={fieldClass}
            />
            <span className="mt-1 block text-xs font-normal text-muted">
              At least {PASSWORD_MIN_LENGTH} characters.
            </span>
          </label>
          <label className="block text-sm font-medium text-ink">
            Repeat new password
            <input
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className={fieldClass}
            />
          </label>
          <button type="submit" disabled={busy || !password || !confirm} className={primaryButtonClass}>
            {busy ? 'Saving…' : 'Save new password'}
          </button>
        </form>
      )}
      {backToSignIn}
    </SessionLayout>
  );
}
