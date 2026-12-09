import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import { visibleNavigation } from '../config/navigation';
import type { MembershipRole, SessionInfo } from '../contracts';

function sessionAs(role: MembershipRole | null, isSystemAdmin = false): SessionInfo {
  return {
    user: { id: 'u1', email: 'pat@north.example', fullName: 'Pat Example', isSystemAdmin },
    memberships: role ? [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role }] : [],
    activeMembershipId: role ? 'm1' : null,
    csrfToken: 'csrf-token-for-test',
  };
}

const labels = (session: SessionInfo) =>
  visibleNavigation(session).flatMap((group) => group.items.map((item) => item.label));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Administration menu by role', () => {
  it('gives an academy administrator the academy sections but not the platform one', () => {
    const menu = labels(sessionAs('ACADEMY_ADMIN'));
    expect(menu).toEqual(expect.arrayContaining(['Users', 'Academic Setup', 'Classes', 'Audit Log']));
    expect(menu).not.toContain('Academies');
  });

  it('hides user management and the audit log from a teacher', () => {
    const menu = labels(sessionAs('TEACHER'));
    expect(menu).toEqual(expect.arrayContaining(['Academic Setup', 'Classes']));
    expect(menu).not.toContain('Users');
    expect(menu).not.toContain('Audit Log');
    expect(menu).not.toContain('Academies');
  });

  it('gives a system administrator without an academy only the platform sections', () => {
    expect(labels(sessionAs(null, true))).toEqual(['Dashboard', 'Academies', 'Website', 'My Account']);
  });
});

describe('Academic setup', () => {
  function stub(session: SessionInfo) {
    const subjects = [{ id: 's1', name: 'Mathematics', code: 'MATH' }];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/auth/me')) return json({ data: session });
      if (url.includes('/subjects') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { name: string; code?: string };
        const created = { id: `s${subjects.length + 1}`, name: body.name, code: body.code ?? null };
        subjects.push(created as (typeof subjects)[number]);
        return json({ data: created }, 201);
      }
      if (method === 'GET' && /\/(subjects|terms|academic-years)\?/.test(url)) {
        const data = url.includes('/subjects') ? subjects : [];
        return json({ data, meta: { page: 1, pageSize: 100, total: data.length } });
      }
      throw new TypeError('offline');
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  function renderSetup() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/academics']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('adds a subject through the API with the CSRF token and lists it', async () => {
    const fetchMock = stub(sessionAs('ACADEMY_ADMIN'));
    renderSetup();

    expect(await screen.findByText('Mathematics')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }));
    const form = screen.getByRole('form', { name: 'Add subject' });
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Physics' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Physics')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/subjects') && init?.method === 'POST',
    );
    expect(call?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });
    // The optional code was left empty, so it is not sent at all.
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ name: 'Physics' });
  });

  it('opens Add and Edit in a window, starting in the first field, and closes it with Escape', async () => {
    const fetchMock = stub(sessionAs('ACADEMY_ADMIN'));
    renderSetup();

    const add = await screen.findByRole('button', { name: 'Add subject' });
    add.focus();
    fireEvent.click(add);
    const dialog = screen.getByRole('dialog', { name: 'Add subject' });
    expect(within(dialog).getByLabelText('Name')).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(add).toHaveFocus();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    const edit = screen.getByRole('dialog', { name: 'Edit subject' });
    expect(within(edit).getByLabelText('Name')).toHaveValue('Mathematics');
    fireEvent.click(within(edit).getByRole('button', { name: /Cancel/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a teacher the records without any way to change them', async () => {
    stub(sessionAs('TEACHER'));
    renderSetup();

    expect(await screen.findByText('Mathematics')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add subject' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit|Delete/ })).not.toBeInTheDocument();
  });
});
