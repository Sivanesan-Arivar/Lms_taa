import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from '../components/shell/NotificationBell';
import type { MyNotification } from '../contracts';
import { badgeText, bellLabel } from '../lib/notifications';
import { NotificationsPage } from '../pages/notifications/NotificationsPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const note = (id: string, title: string, readAt: string | null, about: MyNotification['about'] = null): MyNotification => ({
  id,
  title,
  body: `Body of ${title}\nSecond line <b>not bold</b>`,
  sentBy: 'Ms Rao',
  createdAt: '2026-12-08T09:30:00.000Z',
  readAt,
  about,
});

function stub(items: MyNotification[]) {
  let inbox = items;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/my/notifications') && method === 'GET') {
      return json({ data: { unread: inbox.filter((item) => item.readAt === null).length, items: inbox } });
    }
    if (url.endsWith('/my/notifications/read-all') && method === 'POST') {
      inbox = inbox.map((item) => ({ ...item, readAt: item.readAt ?? '2026-12-09T10:00:00.000Z' }));
      return new Response(null, { status: 204 });
    }
    const one = /\/my\/notifications\/([^/]+)\/read$/.exec(url);
    if (one && method === 'POST') {
      inbox = inbox.map((item) => (item.id === one[1] ? { ...item, readAt: '2026-12-09T10:00:00.000Z' } : item));
      return new Response(null, { status: 204 });
    }
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderWithBell() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/notifications']}>
        <NotificationBell />
        <NotificationsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const calls = (fetchMock: ReturnType<typeof stub>, suffix: string) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith(suffix) && init?.method === 'POST');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('notification badge text', () => {
  it('is hidden at 0, the count up to 9 and "9+" above', () => {
    expect(badgeText(0)).toBeNull();
    expect(badgeText(3)).toBe('3');
    expect(badgeText(9)).toBe('9');
    expect(badgeText(12)).toBe('9+');
  });

  it('names the unread count for screen readers', () => {
    expect(bellLabel(0)).toBe('Connect');
    expect(bellLabel(3)).toBe('Connect, 3 unread');
  });
});

describe('Notifications page', () => {
  it('shows an unread notification as plain text and marks everything read', async () => {
    const fetchMock = stub([
      note('n1', 'Exam moved', null, { membershipId: 's1', fullName: 'Alex Example' }),
      note('n2', 'Holiday', '2026-12-08T10:00:00.000Z'),
    ]);
    renderWithBell();

    expect(await screen.findByRole('button', { name: /Exam moved \(unread\)/ })).toBeInTheDocument();
    expect(screen.getByText('(unread)')).toBeInTheDocument();
    expect(screen.getAllByText(/From Ms Rao/)).toHaveLength(2);
    // A guardian sees which child the notification is about.
    expect(screen.getByText('About Alex Example')).toBeInTheDocument();
    // The body is shown as text: markup in it is not interpreted.
    expect(screen.getByText(/Body of Exam moved\s+Second line <b>not bold<\/b>/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect, 1 unread' })).toHaveAttribute('href', '/connect');

    fireEvent.click(screen.getByRole('button', { name: /Mark all as read/ }));

    await waitFor(() => expect(calls(fetchMock, '/my/notifications/read-all')).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Connect' })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Mark all as read/ })).not.toBeInTheDocument();
  });

  it('marks one notification read when it is opened', async () => {
    const fetchMock = stub([note('n1', 'Exam moved', null)]);
    renderWithBell();

    fireEvent.click(await screen.findByRole('button', { name: /Exam moved/ }));
    await waitFor(() => expect(calls(fetchMock, '/my/notifications/n1/read')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('(unread)')).not.toBeInTheDocument());
  });

  it('says so when there is nothing yet', async () => {
    stub([]);
    renderWithBell();

    expect(await screen.findByRole('heading', { name: 'No messages yet' })).toBeInTheDocument();
  });
});
