import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { SessionInfo } from '../contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'pat@north.example', fullName: 'Pat Example', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'Thamarai Achievers Academy', role: 'ACADEMY_ADMIN' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const page = (data: unknown[]) => json({ data, meta: { page: 1, pageSize: 100, total: data.length } });

function stub() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) return json({ data: session });
      if (url.includes('/assessments?')) {
        return page([
          { id: 'x1', title: 'Physics test', instructions: '', durationMinutes: 30, opensAt: null, closesAt: null, status: 'PUBLISHED', classes: [{ id: 'c1', name: '7B' }], questionCount: 5, totalPoints: 10, attemptCount: 3, toGradeCount: 2 },
        ]);
      }
      if (url.includes('/assignments?')) {
        return page([
          { id: 'h1', title: 'Essay on rivers', instructions: '', dueAt: '2026-12-09T10:00:00.000Z', maxPoints: 20, status: 'PUBLISHED', classes: [{ id: 'c1', name: '7B' }], submissionCount: 4, toGradeCount: 1, images: [] },
        ]);
      }
      if (url.includes('/classes/c1/students')) return json({ data: [{ membershipId: 's1', fullName: 'Kavya R', email: 'kavya@example.org' }], meta: { page: 1, pageSize: 100, total: 1 } });
      if (url.includes('/classes?')) return page([{ id: 'c1', academicYearId: 'y1', academicYearName: '2026/27', name: '7B', studentCount: 1, teachers: [] }]);
      if (url.includes('/members?') || url.includes('/academic-years?')) return page([]);
      throw new TypeError('offline');
    }),
  );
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

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Marking', () => {
  it('lists exam answers and homework waiting to be marked, in one place', async () => {
    stub();
    renderAt('/grading');

    expect(await screen.findByText('3 pieces of work waiting to be marked.')).toBeInTheDocument();
    const exams = screen.getByRole('region', { name: 'Exams and quizzes' });
    expect(within(exams).getByRole('link', { name: 'Mark answers' })).toHaveAttribute('href', '/assessments/x1');
    const homework = screen.getByRole('region', { name: 'Homework (assignments)' });
    expect(within(homework).getByRole('link', { name: 'Mark homework' })).toHaveAttribute('href', '/assignments/h1');
    expect(screen.getAllByRole('link', { name: 'Marking' }).length).toBeGreaterThan(0);
  });

  it('has no system status panel on the dashboard', async () => {
    stub();
    renderAt('/');
    expect(await screen.findByText('What would you like to do?')).toBeInTheDocument();
    expect(screen.queryByText('System status')).not.toBeInTheDocument();
  });
});

describe('Classes', () => {
  it("opens a class's students in a window", async () => {
    stub();
    renderAt('/classes');

    fireEvent.click(await screen.findByRole('button', { name: 'Manage students in 7B' }));
    const dialog = screen.getByRole('dialog', { name: 'Students in 7B' });
    expect(await within(dialog).findByText('Kavya R')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Lists on a phone', () => {
  it('shows each record as a card with its buttons, instead of a wide table', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    stub();
    renderAt('/classes');

    const cards = await screen.findByRole('list', { name: 'Classes' });
    expect(await within(cards).findByText('7B')).toBeInTheDocument();
    expect(within(cards).getByText('Academic year')).toBeInTheDocument();
    expect(within(cards).getByRole('button', { name: 'Manage students in 7B' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
