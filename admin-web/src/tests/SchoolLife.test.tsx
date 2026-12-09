import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { AcademyStats, AttendanceRegister, ClassReport, SessionInfo } from '../contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'tee@north.example', fullName: 'Tee Teacher', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role: 'TEACHER' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};

const classes = [{ id: 'c1', academicYearId: 'y1', academicYearName: '2026/27', name: 'Grade 7A', studentCount: 2, teachers: [] }];
const person = (membershipId: string, fullName: string) => ({ membershipId, fullName, email: `${membershipId}@north.example` });

const register: AttendanceRegister = {
  date: '2026-12-04',
  taken: false,
  records: [
    { student: person('s1', 'Alex Example'), status: null, note: '' },
    { student: person('s2', 'Robin Example'), status: null, note: '' },
  ],
};

const stats: AcademyStats = {
  students: 42,
  teachers: 5,
  guardians: 30,
  classes: 3,
  publishedCourses: 4,
  publishedAssessments: 2,
  toMark: 7,
  attendanceRate: 93,
};

const report: ClassReport = {
  class: { id: 'c1', name: 'Grade 7A', academicYearName: '2026/27' },
  rows: [
    {
      student: person('s1', 'Alex Example'),
      attendance: { present: 9, absent: 1, late: 0, excused: 0, total: 10, rate: 90 },
      assessments: { taken: 2, marked: 2, averagePercent: 81 },
      assignments: { submitted: 1, marked: 0, averagePercent: null },
    },
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.includes('/classes/c1/attendance') && method === 'PUT') return new Response(null, { status: 204 });
    if (url.includes('/classes/c1/attendance')) return json({ data: register });
    if (url.includes('/reports/summary')) return json({ data: stats });
    if (url.includes('/reports/classes/c1')) return json({ data: report });
    if (url.includes('/classes')) return json({ data: classes, meta: { page: 1, pageSize: 100, total: 1 } });
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Attendance register', () => {
  it('saves the marks of a class for the day', async () => {
    const fetchMock = stub();
    renderAt('/attendance');

    const alex = await screen.findByRole('radiogroup', { name: 'Attendance of Alex Example' });
    expect(screen.getByText(/2 students not marked/)).toBeInTheDocument();
    fireEvent.click(alex.querySelector('button:nth-of-type(2)')!); // Absent
    fireEvent.change(screen.getByLabelText('Note for Alex Example'), { target: { value: 'Unwell' } });
    fireEvent.click(screen.getByRole('button', { name: /Mark the rest present/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save register' }));

    expect(await screen.findByText('Register saved.')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(String(call?.[0])).toContain('/classes/c1/attendance');
    expect(call?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      date: '2026-12-04',
      records: [
        { membershipId: 's1', status: 'ABSENT', note: 'Unwell' },
        { membershipId: 's2', status: 'PRESENT' },
      ],
    });
  });
});

describe('Reports', () => {
  it('shows the academy numbers and the report of a class', async () => {
    stub();
    renderAt('/reports');

    expect(await screen.findByText('Pieces of work to mark')).toBeInTheDocument();
    expect(screen.getByText('93%')).toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: /Alex Example/ })).toBeInTheDocument();
    expect(screen.getByText('81%')).toBeInTheDocument();
    expect(screen.getByText('1 handed in, 0 marked')).toBeInTheDocument();
  });
});
