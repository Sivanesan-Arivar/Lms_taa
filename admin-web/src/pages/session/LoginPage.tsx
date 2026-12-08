import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { FormError, SessionLayout, fieldClass, primaryButtonClass } from '../../components/SessionLayout';
import { useAuth } from '../../session/SessionProvider';

export function LoginPage() {
  const { status, signIn } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'signedIn') {
    const from: unknown = (location.state as { from?: unknown } | null)?.from;
    // Only ever return to a path inside this portal.
    const target = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
    return <Navigate to={target} replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Sign-in failed. Try again.');
      setBusy(false);
    }
  }

  return (
    <SessionLayout title="Sign in">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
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
        <label className="block text-sm font-medium text-ink">
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={fieldClass}
          />
        </label>
        <button type="submit" disabled={busy || !email || !password} className={primaryButtonClass}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="text-center text-sm">
          <Link to="/forgot-password" className="font-medium text-primary-strong hover:underline">
            Forgot your password?
          </Link>
        </p>
      </form>
    </SessionLayout>
  );
}
