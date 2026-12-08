import { useEffect } from 'react';
import { SessionLayout } from '../../components/SessionLayout';
import { welcomeLoginUrl } from '../../config/portals';
import { leave } from '../../session/leave';

/**
 * This portal has no sign-in form of its own. Anyone who is not signed in is sent to the
 * login page of the welcome website, which signs them in through the API and brings them
 * back here. Being sent there grants nothing: the API still checks the session on every request.
 */
export function GoToLogin() {
  useEffect(() => {
    leave.to(welcomeLoginUrl);
  }, []);

  return (
    <SessionLayout title="Taking you to the login page">
      <p role="status" className="text-sm text-muted">
        You are not signed in.
      </p>
      <a
        href={welcomeLoginUrl}
        className="mt-5 block w-full rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-primary-strong"
      >
        Go to the login page
      </a>
    </SessionLayout>
  );
}
