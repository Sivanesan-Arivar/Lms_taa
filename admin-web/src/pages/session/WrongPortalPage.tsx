import { useState } from 'react';
import { ApiError } from '../../api/client';
import { FormError, SessionLayout, primaryButtonClass } from '../../components/SessionLayout';
import { brand } from '../../config/brand';
import { membershipsForThisPortal, portalNames, portalUrls, roleLabels } from '../../config/portals';
import { PORTAL_FOR_ROLE, type Portal } from '../../contracts';
import { useAuth, useSession } from '../../session/SessionProvider';

/**
 * Shown when the signed-in account's current role does not belong in this portal.
 * Nothing from this portal's pages is rendered or fetched for such an account.
 */
export function WrongPortalPage() {
  const session = useSession();
  const { signOut, switchTo } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const usableHere = membershipsForThisPortal(session);
  const thisPortal = brand.portal as Portal;
  const otherPortals = [
    ...new Set(session.memberships.map((m) => PORTAL_FOR_ROLE[m.role]).filter((p) => p !== thisPortal)),
  ];

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'That did not work. Try again.');
    }
  }

  return (
    <SessionLayout title="This is not your portal">
      <p className="text-sm text-muted">
        You are signed in as <span className="font-medium text-ink">{session.user.email}</span>, and
        that account's current role does not use the {brand.portalName}.
      </p>
      <div className="mt-5 space-y-3">
        <FormError message={error} />
        {usableHere.map((membership) => (
          <button
            key={membership.id}
            type="button"
            onClick={() => run(() => switchTo(membership.id))}
            className={primaryButtonClass}
          >
            Continue as {roleLabels[membership.role]} at {membership.academyName}
          </button>
        ))}
        {otherPortals.map((portal) => (
          <a
            key={portal}
            href={portalUrls[portal]}
            className="block w-full rounded-lg border border-line px-4 py-2.5 text-center text-sm font-medium text-ink hover:bg-primary-soft"
          >
            Go to the {portalNames[portal]}
          </a>
        ))}
        {session.memberships.length === 0 && !session.user.isSystemAdmin && (
          <p className="text-sm text-muted">
            This account is not an active member of any academy. Contact your academy administrator.
          </p>
        )}
        <button
          type="button"
          onClick={() => run(signOut)}
          className="w-full rounded-lg px-4 py-2.5 text-sm font-medium text-primary-strong hover:bg-primary-soft"
        >
          Sign out
        </button>
      </div>
    </SessionLayout>
  );
}
