import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { Child, SessionInfo, StudentOverview } from '../contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'sam@north.example', fullName: 'Sam Parent', isSystemAdmin: false },
  memberships: [{ id: 'g1', academyId: 'a1', academyName: 'North Academy', role: 'GUARDIAN' }],
  activeMembershipId: 'g1',
  csrfToken: 'csrf-token-for-test',
};

const child = (membershipId: string, fullName: string): Child => ({
  membershipId,
  fullName,
  email: `${membershipId}@north.example`,
  relationship: 'Parent',
  classes: ['Grade 7A'],
});

function overviewOf(person: Child, quizTitle: string): StudentOverview {
  return {
    student: { membershipId: person.membershipId, fullName: person.fullName, email: person.email },
    classes: person.classes,
    courses: [],
    attendance: { summary: { present: 3, absent: 1, late: 0, excused: 0, total: 4 }, records: [] },
    assignments: [],
    results: [
      { attemptId: `t-${person.membershipId}`, title: quizTitle, status: 'GRADED', score: 9, maxScore: 10, submittedAt: '2026-12-01T09:00:00.000Z' },
      { attemptId: `w-${person.membershipId}`, title: 'Essay test', status: 'SUBMITTED', score: null, maxScore: 5, submittedAt: '2026-12-02T09:00:00.000Z' },
    ],
    upcoming: [],
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(children: Child[]) {
  const titles: Record<string, string> = { s1: 'Algebra quiz', s2: 'Geometry quiz' };
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.endsWith('/guardian/children')) return json({ data: children });
    const match = /\/guardian\/children\/([^/]+)\/overview$/.exec(url);
    const person = children.find((entry) => entry.membershipId === match?.[1]);
    if (person) return json({ data: overviewOf(person, titles[person.membershipId] ?? 'Quiz') });
    if (match) return json({ error: { code: 'NOT_FOUND', message: 'Student not found' } }, 404);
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

const overviewCalls = (fetchMock: ReturnType<typeof stub>) =>
  fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.endsWith('/overview'));

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Guardian view of a child', () => {
  it('shows the linked child on the overview', async () => {
    const fetchMock = stub([child('s1', 'Alex Example')]);
    renderAt('/');

    expect(await screen.findByText('Alex Example')).toBeInTheDocument();
    // 3 present out of 4 marked days.
    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(overviewCalls(fetchMock)).toEqual([expect.stringContaining('/guardian/children/s1/overview')]);
  });

  it('shows marks only for marked work', async () => {
    stub([child('s1', 'Alex Example')]);
    renderAt('/results');

    expect(await screen.findByText('Algebra quiz')).toBeInTheDocument();
    expect(screen.getByText('9 / 10')).toBeInTheDocument();
    expect(screen.getByText('Waiting to be marked')).toBeInTheDocument();
  });

  it('switches between linked children', async () => {
    const fetchMock = stub([child('s1', 'Alex Example'), child('s2', 'Robin Example')]);
    renderAt('/results');

    expect(await screen.findByText('Algebra quiz')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 's2' } });

    expect(await screen.findByText('Geometry quiz')).toBeInTheDocument();
    expect(screen.queryByText('Algebra quiz')).not.toBeInTheDocument();
    expect(overviewCalls(fetchMock).at(-1)).toContain('/guardian/children/s2/overview');
  });

  it('asks for nothing about a student when none is linked', async () => {
    const fetchMock = stub([]);
    renderAt('/attendance');

    expect(await screen.findByText('No student is linked to your account yet')).toBeInTheDocument();
    expect(overviewCalls(fetchMock)).toEqual([]);
  });
});
