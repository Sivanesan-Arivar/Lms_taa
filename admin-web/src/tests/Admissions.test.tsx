import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import { visibleNavigation } from '../config/navigation';
import type { AdmissionDetail, MembershipRole, SessionInfo } from '../contracts';

const session = (role: MembershipRole): SessionInfo => ({
  user: { id: 'u1', email: 'pat@north.example', fullName: 'Pat Example', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'Thamarai Achievers Academy', role }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const counts = { NEW: 1, CONTACTED: 0, ASSESSMENT: 0, ADMITTED: 0, NOT_ADMITTED: 0, WITHDRAWN: 0 };
const base: AdmissionDetail = {
  id: '11111111-1111-4111-8111-111111111111',
  studentName: 'Kavya R',
  grade: 'Class 11',
  programme: 'NEET',
  parentName: 'Ravi K',
  email: 'ravi@example.org',
  phone: '98765 43210',
  status: 'NEW',
  nextFollowUpOn: null,
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:00.000Z',
  dateOfBirth: '2010-04-12',
  currentSchool: 'Town School',
  message: 'Weekend batch preferred.',
  answers: [],
  student: null,
  notes: [{ id: 'n1', kind: 'STATUS', text: 'Application received from the website.', author: null, createdAt: '2026-12-08T10:00:00.000Z' }],
};

function stub() {
  let detail = structuredClone(base);
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (url.endsWith('/auth/me')) return json({ data: session('ACADEMY_ADMIN') });
    if (url.includes('/admissions?')) {
      const { notes: _notes, dateOfBirth: _d, currentSchool: _c, message: _m, answers: _a, student: _s, ...summary } = detail;
      return json({ data: [summary], meta: { page: 1, pageSize: 25, total: 1 }, counts });
    }
    if (url.includes('/classes?')) {
      return json({ data: [{ id: 'c1', academicYearId: 'y1', academicYearName: '2026/27', name: 'NEET 2027 A', studentCount: 0, teachers: [] }], meta: { page: 1, pageSize: 100, total: 1 } });
    }
    if (url.endsWith(`/admissions/${base.id}`) && method === 'PATCH') {
      detail = { ...detail, status: body.status as AdmissionDetail['status'], notes: [{ id: 'n2', kind: 'STATUS', text: 'Moved from New to Contacted.', author: 'Pat Example', createdAt: '2026-12-08T11:00:00.000Z' }, ...detail.notes] };
      return json({ data: detail });
    }
    if (url.endsWith(`/admissions/${base.id}/notes`)) {
      detail = { ...detail, notes: [{ id: 'n3', kind: 'NOTE', text: String(body.text), author: 'Pat Example', createdAt: '2026-12-08T12:00:00.000Z' }, ...detail.notes] };
      return json({ data: detail }, 201);
    }
    if (url.endsWith(`/admissions/${base.id}/admit`)) {
      detail = { ...detail, status: 'ADMITTED', student: { membershipId: 's1', fullName: String(body.studentName), email: String(body.email) } };
      return json({ data: detail });
    }
    if (url.endsWith(`/admissions/${base.id}`)) return json({ data: detail });
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const sent = (fetchMock: ReturnType<typeof stub>, suffix: string) => {
  const call = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith(suffix) && (init?.method ?? 'GET') !== 'GET');
  return call ? { init: call[1]!, body: JSON.parse(String(call[1]?.body)) as Record<string, unknown> } : null;
};

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Admissions CRM', () => {
  it('is in the menu for academy administrators, not for teachers', () => {
    const labels = (role: MembershipRole) => visibleNavigation(session(role)).flatMap((group) => group.items.map((item) => item.label));
    expect(labels('ACADEMY_ADMIN')).toContain('Admissions');
    expect(labels('TEACHER')).not.toContain('Admissions');
  });

  it('lists applications with a count per stage and filters by stage', async () => {
    const fetchMock = stub();
    renderAt('/admissions');

    // The first page of the run loads the whole app; allow it longer than the default second.
    expect(await screen.findByRole('link', { name: 'Kavya R' }, { timeout: 5_000 })).toHaveAttribute('href', `/admissions/${base.id}`);
    const stages = screen.getByRole('group', { name: 'Stages' });
    fireEvent.click(within(stages).getByRole('button', { name: /New/ }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/admissions?') && String(url).includes('status=NEW'))).toBe(true),
    );
  });

  it('moves the application to a stage and adds a note, with the CSRF token', async () => {
    const fetchMock = stub();
    renderAt(`/admissions/${base.id}`);

    fireEvent.click(await screen.findByRole('button', { name: 'Contacted' }));
    expect(await screen.findByText('Moved from New to Contacted.')).toBeInTheDocument();
    const patch = sent(fetchMock, `/admissions/${base.id}`);
    expect(patch?.body).toEqual({ status: 'CONTACTED' });
    expect(patch?.init.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });

    fireEvent.change(screen.getByLabelText('New note'), { target: { value: 'Called; test on Saturday.' } });
    fireEvent.click(screen.getByRole('button', { name: /Add note/ }));
    expect(await screen.findByText('Called; test on Saturday.')).toBeInTheDocument();
  });

  it('admits through a window: creates the student account in a class', async () => {
    const fetchMock = stub();
    renderAt(`/admissions/${base.id}`);

    fireEvent.click(await screen.findByRole('button', { name: /Admit student/ }));
    const dialog = screen.getByRole('dialog', { name: 'Admit student' });
    expect(within(dialog).getByLabelText("Student's full name")).toHaveValue('Kavya R');
    fireEvent.change(within(dialog).getByLabelText(/Student's email/), { target: { value: 'kavya@example.org' } });
    fireEvent.change(within(dialog).getByLabelText(/Initial password/), { target: { value: 'a student password' } });
    await within(dialog).findByRole('option', { name: /NEET 2027 A/ });
    fireEvent.change(within(dialog).getByLabelText(/Class/), { target: { value: 'c1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Admit and create account/ }));

    expect(await screen.findByText(/signs in with Student Login as/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sent(fetchMock, '/admit')?.body).toEqual({
      studentName: 'Kavya R',
      email: 'kavya@example.org',
      password: 'a student password',
      classId: 'c1',
      relationship: 'Parent',
    });
  });
});
