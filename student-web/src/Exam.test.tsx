import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { setCsrfToken } from './api/client';
import type { Attempt, SessionInfo } from './contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'pat@north.example', fullName: 'Pat Example', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role: 'STUDENT' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};

function attempt(overrides: Partial<Attempt> = {}): Attempt {
  const now = Date.now();
  return {
    id: 't1',
    assessment: { id: 'x1', title: 'Unit 1 quiz', instructions: 'Answer every question.' },
    student: { membershipId: 'm1', fullName: 'Pat Example', email: 'pat@north.example' },
    status: 'IN_PROGRESS',
    startedAt: new Date(now - 60_000).toISOString(),
    deadlineAt: new Date(now + 10 * 60_000).toISOString(),
    serverNow: new Date(now).toISOString(),
    submittedAt: null,
    score: null,
    maxScore: 2,
    questions: [
      {
        id: 'q1',
        type: 'SINGLE_CHOICE',
        text: '2 + 2 = ?',
        options: [
          { id: 'o1', text: 'Three' },
          { id: 'o2', text: 'Four' },
        ],
        points: 2,
        response: null,
      },
    ],
    ...overrides,
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(initial: Attempt, afterSubmit: Attempt) {
  let current = initial;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.endsWith('/student/attempts/t1/answers') && method === 'POST') return new Response(null, { status: 204 });
    if (url.endsWith('/student/attempts/t1/submit') && method === 'POST') {
      current = afterSubmit;
      return json({ data: current });
    }
    if (url.endsWith('/student/attempts/t1')) return json({ data: current });
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderAttempt() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/assessments/attempt/t1']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('sitting an assessment', () => {
  it('shows the time left, saves an answer with the CSRF token and hands in after confirmation', async () => {
    const fetchMock = stub(attempt(), attempt({ status: 'SUBMITTED', submittedAt: new Date().toISOString() }));
    renderAttempt();

    const timer = await screen.findByRole('timer', { name: 'Time left' });
    expect(timer.textContent?.trim()).toMatch(/^(10:00|09:5\d)$/);

    fireEvent.click(screen.getByRole('radio', { name: 'Four' }));
    await waitFor(() => expect(screen.getByText('Saved')).toBeInTheDocument());
    const saved = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/answers'));
    expect(saved?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });
    expect(JSON.parse(String(saved?.[1]?.body))).toEqual({ questionId: 'q1', selected: ['o2'] });

    // Handing in asks first; nothing is sent until the student confirms.
    fireEvent.click(screen.getByRole('button', { name: 'Hand in' }));
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/submit'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, hand in' }));

    expect(await screen.findByText('Handed in · waiting for marks')).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Four' })).toBeDisabled();
  });

  it('hands the work in by itself when the time has run out', async () => {
    const expired = attempt({ deadlineAt: new Date(Date.now() - 1_000).toISOString() });
    const fetchMock = stub(expired, attempt({ status: 'GRADED', score: 0, submittedAt: new Date().toISOString() }));
    renderAttempt();

    expect(await screen.findByText('Your mark')).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/submit'))).toHaveLength(1);
  });

  it('shows the marks and the correct answers once the work is marked', async () => {
    const base = attempt();
    const graded = attempt({
      status: 'GRADED',
      score: 0,
      submittedAt: new Date().toISOString(),
      questions: [{ ...base.questions[0]!, response: { selected: ['o1'] }, correct: ['o2'], awarded: 0 }],
    });
    stub(graded, graded);
    renderAttempt();

    expect(await screen.findByText('Your mark')).toBeInTheDocument();
    expect(screen.getByLabelText('Correct answer')).toBeInTheDocument();
    expect(screen.getByLabelText('Your answer, not correct')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hand in' })).not.toBeInTheDocument();
  });
});
