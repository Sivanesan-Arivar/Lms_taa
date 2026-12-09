// The "Topics to revise" section on the child's results page, with fetch stubbed.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { Child, SessionInfo, StudentOverview, WeakTopic } from '../contracts';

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

const overviewOf = (person: Child): StudentOverview => ({
  student: { membershipId: person.membershipId, fullName: person.fullName, email: person.email },
  classes: person.classes,
  courses: [],
  attendance: { summary: { present: 0, absent: 0, late: 0, excused: 0, total: 0 }, records: [] },
  assignments: [],
  results: [],
  upcoming: [],
});

const topic = (overrides: Partial<WeakTopic>): WeakTopic => ({
  subjectId: 'p1',
  subject: 'Physics',
  topic: 'Gravitation',
  answered: 5,
  correct: 2,
  accuracy: 40,
  fromTests: 3,
  fromPractice: 2,
  practiceQuestions: 4,
  weak: true,
  ...overrides,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(children: Child[], topicsFor: Record<string, WeakTopic[]>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.endsWith('/guardian/children')) return json({ data: children });
    const overview = /\/guardian\/children\/([^/]+)\/overview$/.exec(url);
    const person = children.find((entry) => entry.membershipId === overview?.[1]);
    if (person) return json({ data: overviewOf(person) });
    const weak = /\/guardian\/children\/([^/]+)\/weak-topics$/.exec(url);
    if (weak && topicsFor[weak[1]!]) return json({ data: topicsFor[weak[1]!] });
    if (weak || overview) return json({ error: { code: 'NOT_FOUND', message: 'Student not found' } }, 404);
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

describe('Topics to revise', () => {
  it('lists the child’s topics weakest first with how often they are right', async () => {
    stub([child('s1', 'Alex Example')], {
      s1: [
        topic({}),
        topic({ topic: 'Laws of motion', answered: 10, correct: 9, accuracy: 90, fromTests: 0, fromPractice: 10, weak: false }),
      ],
    });
    renderAt('/results');

    const section = await screen.findByRole('region', { name: 'Topics to revise' });
    const rows = await within(section).findAllByRole('listitem');
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual(['Gravitation, Physics', 'Laws of motion, Physics']);
    expect(rows[0]).toHaveTextContent('2 of 5 right');
    expect(rows[0]).toHaveTextContent('3 from tests · 2 from practice');
    expect(rows[0]).toHaveTextContent('40%');
    expect(rows[0]).toHaveTextContent('To revise');
    expect(rows[1]).toHaveTextContent('90%');
    expect(rows[1]).not.toHaveTextContent('To revise');
    // Read-only: a parent cannot start practice.
    expect(within(section).queryByRole('button')).not.toBeInTheDocument();
  });

  it('says so when the child has nothing marked or practised yet', async () => {
    stub([child('s1', 'Alex Example')], { s1: [] });
    renderAt('/results');

    expect(await screen.findByText(/Nothing to show yet/)).toBeInTheDocument();
  });

  it('asks for the topics of the child being shown', async () => {
    const fetchMock = stub([child('s1', 'Alex Example'), child('s2', 'Robin Example')], {
      s1: [topic({ topic: 'Algebra', subject: 'Maths' })],
      s2: [topic({ topic: 'Geometry', subject: 'Maths' })],
    });
    renderAt('/results');

    expect(await screen.findByText('Algebra')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 's2' } });
    expect(await screen.findByText('Geometry')).toBeInTheDocument();
    expect(screen.queryByText('Algebra')).not.toBeInTheDocument();
    const calls = fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.endsWith('/weak-topics'));
    expect(calls.at(-1)).toContain('/guardian/children/s2/weak-topics');
  });
});
