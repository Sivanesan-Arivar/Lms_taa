import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { MyAssignment, SessionInfo, StudentOverview } from '../contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'pat@north.example', fullName: 'Pat Example', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role: 'STUDENT' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};

const inAWeek = new Date(Date.now() + 7 * 86_400_000).toISOString();
const essay: MyAssignment = {
  id: 'as1',
  title: 'Essay on rivers',
  instructions: 'Write 200 words.',
  dueAt: inAWeek,
  maxPoints: 20,
  images: [],
  submission: null,
};
const handedIn: MyAssignment = {
  ...essay,
  submission: {
    id: 'sub1',
    text: 'Rivers run to the sea.',
    file: null,
    images: [],
    submittedAt: new Date().toISOString(),
    late: false,
    points: null,
    feedback: '',
    gradedAt: null,
  },
};

const overview: StudentOverview = {
  student: { membershipId: 'm1', fullName: 'Pat Example', email: 'pat@north.example' },
  classes: ['Grade 7A'],
  courses: [],
  attendance: {
    summary: { present: 8, absent: 1, late: 1, excused: 0, total: 10 },
    records: [{ date: '2026-12-01', className: 'Grade 7A', status: 'LATE', note: 'Arrived 9:20' }],
  },
  assignments: [essay],
  results: [],
  upcoming: [{ id: 'as1', kind: 'ASSIGNMENT', title: 'Essay on rivers', startsAt: inAWeek, endsAt: null, detail: '' }],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub() {
  let assignments = [essay];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.endsWith('/student/overview')) return json({ data: overview });
    if (url.endsWith('/student/classes')) return json({ data: [] });
    if (url.endsWith('/student/attendance')) return json({ data: overview.attendance });
    if (url.endsWith('/student/assignments/as1/submission') && method === 'POST') {
      assignments = [handedIn];
      return json({ data: handedIn });
    }
    if (url.endsWith('/student/assignments')) return json({ data: assignments });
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

describe('Student school life', () => {
  it('summarises the student on the dashboard', async () => {
    stub();
    renderAt('/');

    expect(await screen.findByText('Assignments to hand in')).toBeInTheDocument();
    // 8 present + 1 late out of 10 marked days.
    expect(screen.getByText('90%')).toBeInTheDocument();
    expect(screen.getByText('Essay on rivers')).toBeInTheDocument();
  });

  it('hands in an answer with the CSRF token and shows the new state', async () => {
    const fetchMock = stub();
    renderAt('/assignments');

    // The answer is written in a window opened from the assignment.
    expect(screen.queryByLabelText('Your answer to Essay on rivers')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Hand in work' }));
    const dialog = screen.getByRole('dialog', { name: 'Hand in work' });
    const answer = within(dialog).getByLabelText('Your answer to Essay on rivers');
    expect(answer).toHaveFocus();
    const handIn = within(dialog).getByRole('button', { name: 'Hand in' });
    expect(handIn).toBeDisabled();
    fireEvent.change(answer, { target: { value: 'Rivers run to the sea.' } });
    fireEvent.click(handIn);

    expect(await screen.findByText('Handed in')).toBeInTheDocument();
    // The window closes, and the answer can still be changed until it is marked.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Change your answer' })).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/submission'));
    expect(call?.[1]).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(call?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ text: 'Rivers run to the sea.' });
  });

  it('closes the hand-in window with Escape without sending anything', async () => {
    const fetchMock = stub();
    renderAt('/assignments');

    const opener = await screen.findByRole('button', { name: 'Hand in work' });
    opener.focus(); // a real click puts focus on the button; a simulated one does not
    fireEvent.click(opener);
    fireEvent.change(screen.getByLabelText('Your answer to Essay on rivers'), { target: { value: 'Draft' } });
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/submission'))).toBe(false);
  });

  it('shows the attendance record day by day', async () => {
    stub();
    renderAt('/attendance');

    expect(await screen.findByText('90%')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Arrived 9:20/)).toBeInTheDocument());
    expect(screen.getAllByText('Late').length).toBeGreaterThan(0);
  });
});
