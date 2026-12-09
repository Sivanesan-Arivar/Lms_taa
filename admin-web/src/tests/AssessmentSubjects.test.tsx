import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { AssessmentDetail, Question, SessionInfo } from '../contracts';
import { groupBySubject, insertBySubject, isSplit, sectionsOf } from '../pages/assessments/sections';

const session: SessionInfo = {
  user: { id: 'u1', email: 'teacher@north.example', fullName: 'Teacher', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role: 'TEACHER' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};

const physics = { id: 's-phy', name: 'Physics' };
const chemistry = { id: 's-che', name: 'Chemistry' };

const question = (id: string, subject: { id: string; name: string } | null, points = 4): Question => ({
  id,
  type: 'SINGLE_CHOICE',
  text: `Question ${id}`,
  subject,
  points,
  negativePoints: 1,
  topic: '',
  options: [
    { id: 'o1', text: 'A' },
    { id: 'o2', text: 'B' },
  ],
  correct: ['o1'],
  numericAnswer: null,
  tolerance: 0,
  locked: false,
  practice: false,
  image: null,
});

const p1 = question('p1', physics);
const p2 = question('p2', physics);
const c1 = question('c1', chemistry);
const c2 = question('c2', chemistry);
const c3 = question('c3', chemistry);
const g1 = question('g1', null, 2);

describe('subject sections', () => {
  it('groups consecutive questions of one subject and adds up their marks', () => {
    expect(sectionsOf([p1, p2, c1, g1]).map((s) => [s.name, s.start, s.questions.length, s.points])).toEqual([
      ['Physics', 0, 2, 8],
      ['Chemistry', 2, 1, 4],
      ['General', 3, 1, 2],
    ]);
  });

  it('puts an added question after the last of its subject, or at the end', () => {
    expect(insertBySubject([p1, c1], [p2, g1, c2])).toEqual(['p1', 'p2', 'c1', 'c2', 'g1']);
  });

  it('notices a split subject and brings it back together, keeping the order inside it', () => {
    expect(isSplit([p1, c1, p2])).toBe(true);
    expect(isSplit([p1, p2, c1])).toBe(false);
    expect(groupBySubject([p1, c1, p2, c2]).map((q) => q.id)).toEqual(['p1', 'p2', 'c1', 'c2']);
  });
});

const detail = (questions: Question[]): AssessmentDetail => ({
  id: 'x1',
  title: 'NEET mock 1',
  instructions: '',
  durationMinutes: 180,
  opensAt: null,
  closesAt: null,
  status: 'DRAFT',
  classes: [],
  questionCount: questions.length,
  totalPoints: questions.reduce((sum, q) => sum + q.points, 0),
  attemptCount: 0,
  toGradeCount: 0,
  questions,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const page = (rows: unknown[]) => json({ data: rows, meta: { page: 1, pageSize: 100, total: rows.length } });

function stub(inExam: Question[], bank: Question[]) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.endsWith('/assessments/x1') && method === 'PATCH') return json({ data: detail(inExam) });
    if (url.endsWith('/assessments/x1')) return json({ data: detail(inExam) });
    if (url.includes('/assessments/x1/')) return page([]);
    if (url.includes('/questions')) return page(bank);
    if (url.includes('/classes') || url.includes('/subjects')) return page([]);
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderEditor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/assessments/x1']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const patches = (fetchMock: ReturnType<typeof stub>) =>
  fetchMock.mock.calls
    .filter(([url, init]) => String(url).endsWith('/assessments/x1') && init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(String(init?.body)) as { questionIds: string[] });

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Assessment editor, subject wise', () => {
  it('shows the questions in subject sections with their marks', async () => {
    stub([p1, p2, c1], [p1, p2, c1, c2]);
    renderEditor();

    const physicsSection = await screen.findByRole('region', { name: 'Physics section' });
    expect(within(physicsSection).getByText('2 questions · 8 points')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Chemistry section' })).getByText('Question c1')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Marks by subject' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('adds a bank question into its own subject, not at the end', async () => {
    const fetchMock = stub([p1, c1], [p1, c1, p2]);
    renderEditor();

    fireEvent.click(await screen.findByRole('button', { name: 'Add question: Question p2' }));
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ questionIds: ['p1', 'p2', 'c1'] }]));
  });

  it('filters the bank by subject and adds a whole subject at once', async () => {
    const fetchMock = stub([p1], [p1, p2, c1, c2, c3]);
    renderEditor();

    fireEvent.change(await screen.findByRole('combobox', { name: 'Subject' }), { target: { value: 'Chemistry' } });
    expect(screen.queryByRole('region', { name: 'Bank: Physics' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add all 3 Chemistry/ }));
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ questionIds: ['p1', 'c1', 'c2', 'c3'] }]));
  });

  it('brings a split subject back together', async () => {
    const fetchMock = stub([p1, c1, p2], []);
    renderEditor();

    const totals = within(await screen.findByRole('list', { name: 'Marks by subject' })).getAllByRole('listitem');
    expect(totals.map((item) => item.textContent)).toEqual(['Physics · 2 questions · 8 points', 'Chemistry · 1 question · 4 points']);
    fireEvent.click(screen.getByRole('button', { name: /Group by subject/ }));
    await waitFor(() => expect(patches(fetchMock)).toEqual([{ questionIds: ['p1', 'p2', 'c1'] }]));
  });
});
