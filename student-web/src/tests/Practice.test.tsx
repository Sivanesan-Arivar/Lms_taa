// Practice mode, the weak-topic list and question pictures, through the whole app with fetch stubbed.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { PracticeCatalog, PracticeQuestion, SessionInfo, WeakTopic } from '../contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'pat@north.example', fullName: 'Pat Example', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role: 'STUDENT' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};

const PHYSICS = '11111111-1111-4111-8111-111111111111';

const catalog: PracticeCatalog = {
  subjects: [
    {
      id: PHYSICS,
      name: 'Physics',
      questionCount: 2,
      topics: [
        { name: 'Gravitation', questionCount: 1 },
        { name: 'Laws of motion', questionCount: 1 },
      ],
    },
    { id: null, name: 'General', questionCount: 1, topics: [{ name: 'General', questionCount: 1 }] },
  ],
};

const questions: PracticeQuestion[] = [
  {
    id: 'q1',
    type: 'SINGLE_CHOICE',
    text: 'SI unit of force?',
    options: [
      { id: 'o1', text: 'Joule' },
      { id: 'o2', text: 'Newton' },
    ],
    subject: 'Physics',
    topic: 'Laws of motion',
    image: '/questions/q1/image?v=abc',
  },
  { id: 'q2', type: 'NUMERIC', text: 'g in m/s²?', options: [], subject: 'Physics', topic: 'Gravitation', image: null },
];

const topic = (overrides: Partial<WeakTopic>): WeakTopic => ({
  subjectId: PHYSICS,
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

interface StubOptions {
  catalog?: PracticeCatalog;
  weakTopics?: WeakTopic[];
}

function stub(options: StubOptions = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.endsWith('/student/practice')) return json({ data: options.catalog ?? catalog });
    if (url.endsWith('/student/practice/session') && method === 'POST') return json({ data: { questions } });
    if (url.endsWith('/student/practice/answers') && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as { questionId: string; selected?: string[]; text?: string };
      if (body.questionId === 'q1') {
        return json({ data: { correct: body.selected?.[0] === 'o2', correctOptionIds: ['o2'], numericAnswer: null, tolerance: 0 } });
      }
      return json({ data: { correct: body.text === '9.8', correctOptionIds: [], numericAnswer: 9.8, tolerance: 0.1 } });
    }
    if (url.endsWith('/student/weak-topics')) return json({ data: options.weakTopics ?? [] });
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

const sessionBodies = (fetchMock: ReturnType<typeof stub>) =>
  fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith('/practice/session'))
    .map(([, init]) => JSON.parse(String(init?.body)) as unknown);

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('practice mode', () => {
  it('starts a set, checks each answer at once and shows the score at the end', async () => {
    const fetchMock = stub();
    renderAt('/practice');

    fireEvent.click(await screen.findByRole('button', { name: /Physics/ }));
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Gravitation' } });
    fireEvent.click(screen.getByRole('radio', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));

    expect(await screen.findByText('SI unit of force?')).toBeInTheDocument();
    expect(sessionBodies(fetchMock)).toEqual([{ subjectId: PHYSICS, topic: 'Gravitation', count: 5 }]);
    expect(screen.getByText('Question 1 of 2 · Laws of motion')).toBeInTheDocument();
    const picture = screen.getByRole('img', { name: 'Picture for this question' });
    expect(picture.getAttribute('src')).toMatch(/\/api\/v1\/questions\/q1\/image\?v=abc$/);

    // Wrong choice: marked wrong, and the right one is shown.
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Joule' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Not quite.')).toBeInTheDocument();
    expect(screen.getByLabelText('Correct answer')).toBeInTheDocument();
    expect(screen.getByLabelText('Your answer, not correct')).toBeInTheDocument();
    const checked = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/practice/answers'));
    expect(checked?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });
    expect(JSON.parse(String(checked?.[1]?.body))).toEqual({ questionId: 'q1', selected: ['o1'] });

    // Numerical answer, right this time.
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.change(await screen.findByLabelText('Your answer'), { target: { value: '9.8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Right!')).toBeInTheDocument();
    expect(screen.getByText('The answer is 9.8 (± 0.1).')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Picture for this question' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'See my score' }));
    expect(await screen.findByLabelText('Your score')).toHaveTextContent('1 / 2');

    fireEvent.click(screen.getByRole('button', { name: 'Practise again' }));
    expect(await screen.findByText('Question 1 of 2 · Laws of motion')).toBeInTheDocument();
    expect(sessionBodies(fetchMock)).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Stop practising' }));
    expect(await screen.findByRole('button', { name: /Physics/ })).toBeInTheDocument();
  });

  it('shows the right number with its tolerance after a wrong numerical answer', async () => {
    stub();
    renderAt('/practice');

    fireEvent.click(await screen.findByRole('button', { name: /Physics/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Newton' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Right!')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.change(await screen.findByLabelText('Your answer'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));

    expect(await screen.findByText('Not quite.')).toBeInTheDocument();
    expect(screen.getByText('9.8 (± 0.1)')).toBeInTheDocument();
  });

  it('says so when the teachers have opened no questions for practice', async () => {
    stub({ catalog: { subjects: [] } });
    renderAt('/practice');

    expect(await screen.findByText(/Your teachers have not opened any questions for practice yet/)).toBeInTheDocument();
  });
});

describe('weak topics', () => {
  it('lists weak topics first, then the ones going well, and practises a topic', async () => {
    const fetchMock = stub({
      weakTopics: [
        topic({}),
        topic({ subjectId: null, subject: 'General', topic: 'Reasoning', answered: 3, correct: 1, accuracy: 33, fromTests: 3, fromPractice: 0, practiceQuestions: 0 }),
        topic({ topic: 'Laws of motion', answered: 10, correct: 9, accuracy: 90, fromTests: 0, fromPractice: 10, weak: false }),
      ],
    });
    renderAt('/practice?tab=weak');

    const revise = await screen.findByRole('region', { name: 'Topics to revise' });
    const gravitation = within(revise).getByRole('listitem', { name: 'Gravitation, Physics' });
    expect(gravitation).toHaveTextContent('2 of 5 right');
    expect(gravitation).toHaveTextContent('3 from tests · 2 from practice');
    expect(gravitation).toHaveTextContent('40%');
    // No practice questions on that topic, so nothing to start.
    const reasoning = within(revise).getByRole('listitem', { name: 'Reasoning, General' });
    expect(within(reasoning).queryByRole('button')).not.toBeInTheDocument();

    const well = screen.getByRole('region', { name: 'Doing well' });
    expect(within(well).getByText('Laws of motion')).toBeInTheDocument();
    expect(within(revise).queryByText('Laws of motion')).not.toBeInTheDocument();

    fireEvent.click(within(gravitation).getByRole('button', { name: /^Practise this topic\W+Gravitation$/ }));
    expect(await screen.findByText('SI unit of force?')).toBeInTheDocument();
    expect(sessionBodies(fetchMock)).toEqual([{ subjectId: PHYSICS, topic: 'Gravitation', count: 10 }]);
  });

  it('explains the list when nothing has been answered yet', async () => {
    stub({ weakTopics: [] });
    renderAt('/practice?tab=weak');

    expect(await screen.findByText('Nothing to show yet')).toBeInTheDocument();
  });

  it('shows the three weakest topics on the dashboard', async () => {
    stub({
      weakTopics: ['A', 'B', 'C', 'D'].map((name, index) => topic({ topic: `Topic ${name}`, accuracy: 10 + index * 10 })),
    });
    renderAt('/');

    const cardRegion = await screen.findByRole('region', { name: 'Topics to revise' });
    expect(within(cardRegion).getAllByRole('listitem')).toHaveLength(3);
    expect(within(cardRegion).queryByText('Topic D')).not.toBeInTheDocument();
    expect(within(cardRegion).getByRole('link', { name: 'See all and practise' })).toHaveAttribute('href', '/practice?tab=weak');
  });
});
