import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { SessionInfo } from '../contracts';
import { fetchSession, login, logout, switchMembership } from './sessionApi';

const SESSION_KEY = ['session'] as const;

interface SessionValue {
  /** `loading` until the first answer from the API; `error` when it cannot be reached. */
  status: 'loading' | 'error' | 'signedOut' | 'signedIn';
  session: SessionInfo | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  switchTo: (membershipId: string) => Promise<void>;
  retry: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Holds who is signed in. The answer always comes from the API (GET /auth/me), which reads
 * the HttpOnly session cookie; the browser stores no credentials of its own.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: SESSION_KEY,
    queryFn: ({ signal }) => fetchSession(signal),
    retry: false,
    staleTime: 60_000,
  });

  const signIn = useCallback(
    async (email: string, password: string) => {
      queryClient.setQueryData(SESSION_KEY, await login(email, password));
    },
    [queryClient],
  );

  // Replaces the session and drops everything fetched under the previous one, so data
  // loaded for one user or academy is never shown to the next.
  const replaceSession = useCallback(
    (session: SessionInfo | null) => {
      queryClient.setQueryData(SESSION_KEY, session);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] });
    },
    [queryClient],
  );

  const signOut = useCallback(async () => {
    try {
      await logout();
    } finally {
      replaceSession(null);
    }
  }, [replaceSession]);

  const switchTo = useCallback(
    async (membershipId: string) => {
      replaceSession(await switchMembership(membershipId));
    },
    [replaceSession],
  );

  const value = useMemo<SessionValue>(() => {
    const session = data ?? null;
    const status = isPending ? 'loading' : isError ? 'error' : session ? 'signedIn' : 'signedOut';
    return { status, session, signIn, signOut, switchTo, retry: () => void refetch() };
  }, [data, isPending, isError, refetch, signIn, signOut, switchTo]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useAuth(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useAuth must be used inside <SessionProvider>');
  return value;
}

/** For pages rendered only when signed in (everything under RequireSession). */
export function useSession(): SessionInfo {
  const { session } = useAuth();
  if (!session) throw new Error('useSession must be used on a signed-in page');
  return session;
}
