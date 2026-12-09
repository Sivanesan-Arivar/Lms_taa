import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { Attempt, SessionInfo } from '../contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'meena@north.example', fullName: 'Meena V', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'Thamarai Achievers Academy', role: 'TEACHER' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const attemptFor = (id: string, name: string): Attempt => ({
  id,
  assessment: { id: 'x1', title: 'Physics test', instructions: '' },
  student: { membershipId: `s-${id}`, fullName: name, email: `${id}@north.example` },
  status: 'SUBMITTED',
  startedAt: '2026-12-08T10:00:00.000Z',
  deadlineAt: '2026-12-08T11:00:00.000Z',
  serverNow: '2026-12-08T12:00:00.000Z',
  submittedAt: '2026-12-08T10:30:00.000Z',
  score: null,
  maxScore: 8,
  questions: [
    { id: 'q1', type: 'SINGLE_CHOICE', text: 'SI unit of force?', options: [{ id: 'o1', text: 'Newton' }], points: 4, negativePoints: 1, subject: 'Physics', topic: '', image: null, response: { selected: ['o1'] }, correct: ['o1'], awarded: 4 },
    { id: 'q2', type: 'SHORT_TEXT', text: 'Explain inertia.', options: [], points: 4, negativePoints: 0, subject: 'Physics', topic: '', image: null, response: { text: 'Objects resist change.' }, correct: [], awarded: null },
  ],
});

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('marking one after another', () => {
  it('shows only the answers to mark, gives full marks in one tap, and moves to the next student', async () => {
    const queue = [
      { kind: 'ATTEMPT', id: 't1', parentId: 'x1', title: 'Physics test', studentName: 'Kavya R', submittedAt: '2026-12-08T10:30:00.000Z' },
      { kind: 'ATTEMPT', id: 't2', parentId: 'x1', title: 'Physics test', studentName: 'Arun S', submittedAt: '2026-12-08T10:40:00.000Z' },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) return json({ data: session });
      if (url.endsWith('/marking/queue')) return json({ data: queue });
      if (url.endsWith('/attempts/t1/grades') && init?.method === 'POST') {
        queue.shift();
        return json({ data: { ...attemptFor('t1', 'Kavya R'), status: 'GRADED', score: 8 } });
      }
      if (url.endsWith('/attempts/t1')) return json({ data: attemptFor('t1', 'Kavya R') });
      if (url.endsWith('/attempts/t2')) return json({ data: attemptFor('t2', 'Arun S') });
      throw new TypeError('offline');
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/attempts/t1']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Kavya R' })).toBeInTheDocument();
    expect(screen.queryByText('SI unit of force?')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Full marks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and mark next' }));

    expect(await screen.findByRole('heading', { name: 'Arun S' })).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/attempts/t1/grades'));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ grades: [{ questionId: 'q2', awarded: 4 }] });
    await waitFor(() => expect(screen.queryByText('Kavya R')).not.toBeInTheDocument());
  });
});
