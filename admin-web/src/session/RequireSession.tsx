import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { SessionLayout } from '../components/SessionLayout';
import { belongsHere } from '../config/portals';
import { WrongPortalPage } from '../pages/session/WrongPortalPage';
import { useAuth } from './SessionProvider';

/**
 * Wraps every signed-in page. This is a convenience for the user, not the security boundary:
 * the API checks the session, role and academy on every request.
 */
export function RequireSession() {
  const { status, session, retry } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <SessionLayout title="Loading">
        <p role="status" className="text-sm text-muted">
          Checking your session…
        </p>
      </SessionLayout>
    );
  }

  if (status === 'error') {
    return (
      <SessionLayout title="Cannot reach the server">
        <p className="text-sm text-muted">
          The portal could not contact the server. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={retry}
          className="mt-5 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-strong"
        >
          Try again
        </button>
      </SessionLayout>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!belongsHere(session)) return <WrongPortalPage />;

  return <Outlet />;
}
