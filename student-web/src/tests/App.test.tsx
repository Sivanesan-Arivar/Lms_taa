import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import { brand } from '../config/brand';
import { visibleNavigation } from '../config/navigation';
import type { MembershipRole, Portal, SessionInfo } from '../contracts';
import { leave } from '../session/leave';

const thisPortal = brand.portal as Portal;
const LOGIN_PAGE = `http://localhost:5170/login?portal=${thisPortal}`;
const ROLE_HERE: Record<Portal, MembershipRole> = {
  admin: 'ACADEMY_ADMIN',
  student: 'STUDENT',
  guardian: 'GUARDIAN',
};
// A role that belongs in a different portal than this one.
const ROLE_ELSEWHERE: MembershipRole = thisPortal === 'admin' ? 'STUDENT' : 'TEACHER';

function sessionAs(role: MembershipRole): SessionInfo {
  return {
    user: { id: 'u1', email: 'pat@north.example', fullName: 'Pat Example', isSystemAdmin: false },
    memberships: [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role }],
    activeMembershipId: 'm1',
    csrfToken: 'csrf-token-for-test',
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

interface ApiStub {
  session: SessionInfo | null;
  /** Response for GET /ready; the request fails when omitted. */
  ready?: { status: number; body: unknown };
  /** Session returned by a successful POST /auth/login; sign-in is rejected when omitted. */
  loginAs?: SessionInfo;
}

function stubApi(stub: ApiStub) {
  let session = stub.session;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) {
      return session
        ? json({ data: session })
        : json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue' } }, 401);
    }
    if (url.endsWith('/auth/login') && method === 'POST') {
      if (!stub.loginAs) {
        return json({ error: { code: 'UNAUTHENTICATED', message: 'Email or password is incorrect' } }, 401);
      }
      session = stub.loginAs;
      return json({ data: session });
    }
    if (url.endsWith('/auth/logout') && method === 'POST') {
      session = null;
      return new Response(null, { status: 204 });
    }
    if (url.endsWith('/ready') && stub.ready) return json(stub.ready.body, stub.ready.status);
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe(`${brand.portalName} access`, () => {
  it('sends a visitor who is not signed in to the login page of the welcome website', async () => {
    const left = vi.spyOn(leave, 'to').mockImplementation(() => {});
    stubApi({ session: null });
    renderAt('/');

    await waitFor(() => expect(left).toHaveBeenCalledWith(LOGIN_PAGE));
    expect(screen.getByRole('link', { name: 'Go to the login page' })).toHaveAttribute('href', LOGIN_PAGE);
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('has no sign-in form of its own: the old /login address leads to the same place', async () => {
    const left = vi.spyOn(leave, 'to').mockImplementation(() => {});
    const fetchMock = stubApi({ session: null });
    renderAt('/login');

    await waitFor(() => expect(left).toHaveBeenCalledWith(LOGIN_PAGE));
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/login'))).toBe(false);
  });

  it('keeps nothing about the session in browser storage', async () => {
    stubApi({ session: sessionAs(ROLE_HERE[thisPortal]) });
    renderAt('/');
    await screen.findByText('Pat Example');

    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('shows no portal pages to an account whose role belongs in another portal', async () => {
    stubApi({ session: sessionAs(ROLE_ELSEWHERE) });
    renderAt('/');

    expect(await screen.findByRole('heading', { name: 'This is not your portal' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Go to the / })).toBeInTheDocument();
  });

  it('signs out with the CSRF token and returns to the login page of the welcome website', async () => {
    const fetchMock = stubApi({ session: sessionAs(ROLE_HERE[thisPortal]) });
    renderAt('/');

    const left = vi.spyOn(leave, 'to').mockImplementation(() => {});
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(left).toHaveBeenCalledWith(LOGIN_PAGE));
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/logout'));
    expect(call?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });
  });

  it('says so when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    renderAt('/');

    expect(await screen.findByRole('heading', { name: 'Cannot reach the server' })).toBeInTheDocument();
  });
});

describe(`${brand.portalName} shell`, () => {
  const signedIn = () => sessionAs(ROLE_HERE[thisPortal]);

  it('on a phone, opens a menu with every entry from the top bar and closes it with Escape', async () => {
    stubApi({ session: signedIn() });
    renderAt('/');

    fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }));
    const menu = screen.getByRole('dialog', { name: 'Menu' });
    for (const item of visibleNavigation(signedIn()).flatMap((group) => group.items)) {
      expect(within(menu).getByRole('link', { name: item.label })).toHaveAttribute('href', item.path);
    }
    expect(within(menu).getByRole('button', { name: 'Close menu' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus();
  });

  it('closes the menu once a page is chosen', async () => {
    stubApi({ session: signedIn() });
    renderAt('/');

    fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }));
    const menu = screen.getByRole('dialog', { name: 'Menu' });
    const target = visibleNavigation(signedIn()).flatMap((group) => group.items).find((item) => item.path !== '/');
    if (!target) throw new Error('no second page in the menu');
    fireEvent.click(within(menu).getByRole('link', { name: target.label }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument());
  });

  it('shows the user, the academy and every navigation entry for the role', async () => {
    stubApi({ session: signedIn() });
    renderAt('/');

    expect(await screen.findByText('Pat Example')).toBeInTheDocument();
    expect(screen.getAllByText(/North Academy/).length).toBeGreaterThan(0);
    for (const item of visibleNavigation(signedIn()).flatMap((group) => group.items)) {
      // The top bar may link to the same page (for example the notification bell).
      const links = screen.getAllByRole('link', { name: item.label });
      expect(links.some((link) => link.getAttribute('href') === item.path)).toBe(true);
    }
  });

  it('shows a not-found message for an unknown address', async () => {
    stubApi({ session: signedIn() });
    renderAt('/no-such-page');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Pat Example')).toBeInTheDocument());
  });
});
