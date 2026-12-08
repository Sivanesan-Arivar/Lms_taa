import { ApiError, apiGet, apiSend, setCsrfToken } from '../api/client';
import { brand } from '../config/brand';
import { messageResponseSchema, sessionResponseSchema, type SessionInfo } from '../contracts';

function remember(session: SessionInfo): SessionInfo {
  setCsrfToken(session.csrfToken);
  return session;
}

/** The current session, or null when nobody is signed in. */
export async function fetchSession(signal?: AbortSignal): Promise<SessionInfo | null> {
  try {
    return remember((await apiGet('/auth/me', sessionResponseSchema, { signal })).data);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      setCsrfToken(null);
      return null;
    }
    throw error;
  }
}

export async function login(email: string, password: string): Promise<SessionInfo> {
  const response = await apiSend(
    'POST',
    '/auth/login',
    { email, password, portal: brand.portal },
    sessionResponseSchema,
  );
  return remember(response.data);
}

export async function logout(): Promise<void> {
  await apiSend('POST', '/auth/logout', {});
  setCsrfToken(null);
}

export async function switchMembership(membershipId: string): Promise<SessionInfo> {
  const response = await apiSend('POST', '/auth/active-membership', { membershipId }, sessionResponseSchema);
  return remember(response.data);
}

export async function requestPasswordReset(email: string): Promise<string> {
  const response = await apiSend(
    'POST',
    '/auth/password/forgot',
    { email, portal: brand.portal },
    messageResponseSchema,
  );
  return response.data.message;
}

export async function resetPassword(token: string, newPassword: string): Promise<string> {
  const response = await apiSend('POST', '/auth/password/reset', { token, newPassword }, messageResponseSchema);
  return response.data.message;
}
