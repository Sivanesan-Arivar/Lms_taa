import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import type { Question, SessionInfo } from '../contracts';

const session: SessionInfo = {
  user: { id: 'u1', email: 'teacher@north.example', fullName: 'Teacher', isSystemAdmin: false },
  memberships: [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role: 'TEACHER' }],
  activeMembershipId: 'm1',
  csrfToken: 'csrf-token-for-test',
};

const question = (patch: Partial<Question> = {}): Question => ({
  id: 'q1',
  type: 'SINGLE_CHOICE',
  text: 'SI unit of force?',
  subject: null,
  points: 4,
  negativePoints: 1,
  topic: 'Laws of motion',
  options: [
    { id: 'o1', text: 'Joule' },
    { id: 'o2', text: 'Newton' },
  ],
  correct: ['o2'],
  numericAnswer: null,
  tolerance: 0,
  locked: true,
  practice: false,
  image: null,
  ...patch,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(rows: Question[]) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) return json({ data: session });
    if (url.includes('/subjects')) return json({ data: [], meta: { page: 1, pageSize: 100, total: 0 } });
    if (url.endsWith('/practice') && method === 'PUT') {
      const { practice } = JSON.parse(String(init?.body)) as { practice: boolean };
      return json({ data: question({ practice }) });
    }
    if (url.endsWith('/questions') && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as { text: string; practice: boolean };
      return json({ data: question({ id: 'q2', text: body.text, practice: body.practice, locked: false }) }, 201);
    }
    if (url.endsWith('/questions/q2/image') && method === 'PUT') {
      return json({ data: question({ id: 'q2', locked: false, image: '/questions/q2/image?v=abc' }) });
    }
    if (url.includes('/questions')) return json({ data: rows, meta: { page: 1, pageSize: 100, total: rows.length } });
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderBank() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/question-bank']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const calls = (fetchMock: ReturnType<typeof stub>, method: string, ending: string) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith(ending) && init?.method === method);

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Question bank', () => {
  it('opens a question that a published test uses for practice', async () => {
    const fetchMock = stub([question()]);
    renderBank();

    const item = (await screen.findByText('SI unit of force?')).closest('li')!;
    expect(within(item).getByText('In use')).toBeInTheDocument();
    fireEvent.click(within(item).getByRole('button', { name: /Open for practice/ }));

    await waitFor(() => expect(calls(fetchMock, 'PUT', '/questions/q1/practice')).toHaveLength(1));
    expect(JSON.parse(String(calls(fetchMock, 'PUT', '/questions/q1/practice')[0]![1]?.body))).toEqual({ practice: true });
  });

  it('shows the picture and the practice badge of a question', async () => {
    stub([question({ practice: true, image: '/questions/q1/image?v=abc' })]);
    renderBank();
    const item = (await screen.findByText('SI unit of force?')).closest('li')!;
    expect(within(item).getByText('Practice')).toBeInTheDocument();
    expect(within(item).getByAltText('Picture for this question')).toHaveAttribute(
      'src',
      'http://localhost:4000/api/v1/questions/q1/image?v=abc',
    );
  });

  it('adds a practice question and then uploads its picture', async () => {
    const fetchMock = stub([]);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:preview', revokeObjectURL: () => undefined }));
    renderBank();

    fireEvent.click(await screen.findByRole('button', { name: /Add question/ }));
    const form = await screen.findByRole('form', { name: 'Add question' });
    fireEvent.change(within(form).getByLabelText('Question'), { target: { value: 'Which graph shows uniform motion?' } });
    const choices = within(form).getAllByRole('textbox', { name: /Choice/ });
    fireEvent.change(choices[0]!, { target: { value: 'A' } });
    fireEvent.change(choices[1]!, { target: { value: 'B' } });
    fireEvent.click(within(form).getAllByRole('radio')[0]!);
    fireEvent.click(within(form).getByLabelText(/Students may practise this question/));
    const picture = new File(['png'], 'graph.png', { type: 'image/png' });
    fireEvent.change(within(form).getByLabelText('Choose a picture for this question'), { target: { files: [picture] } });
    expect(await within(form).findByAltText('Picture for this question')).toHaveAttribute('src', 'blob:preview');

    fireEvent.click(within(form).getByRole('button', { name: 'Save question' }));
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/questions/q2/image')).toHaveLength(1));
    const created = JSON.parse(String(calls(fetchMock, 'POST', '/questions')[0]![1]?.body)) as { practice: boolean };
    expect(created.practice).toBe(true);
    const [, upload] = calls(fetchMock, 'PUT', '/questions/q2/image')[0]!;
    expect(upload?.body).toBe(picture);
    expect(upload?.headers).toMatchObject({ 'Content-Type': 'image/png', 'X-File-Name': 'graph.png' });
  });
});
