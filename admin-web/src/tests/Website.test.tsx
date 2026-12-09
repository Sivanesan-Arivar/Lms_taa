import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setCsrfToken } from '../api/client';
import { defaultSiteContent, type SessionInfo, type SiteContent } from '../contracts';

const session = (isSystemAdmin: boolean): SessionInfo => ({
  user: { id: 'u1', email: 'root@platform.example', fullName: 'Root Admin', isSystemAdmin },
  memberships: isSystemAdmin ? [] : [{ id: 'm1', academyId: 'a1', academyName: 'North Academy', role: 'ACADEMY_ADMIN' }],
  activeMembershipId: isSystemAdmin ? null : 'm1',
  csrfToken: 'csrf-token-for-test',
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(user: SessionInfo) {
  let content: SiteContent = defaultSiteContent;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/me')) return json({ data: user });
    if (url.endsWith('/site/content') && method === 'PUT') {
      content = JSON.parse(String(init?.body)) as SiteContent;
      return json({ data: content });
    }
    if (url.endsWith('/site/content')) return json({ data: content });
    if (url.endsWith('/site/images') && method === 'POST') {
      const image = {
        id: 'img-1',
        url: 'http://localhost:4000/api/v1/site/images/img-1',
        name: decodeURIComponent(String((init?.headers as Record<string, string>)['X-File-Name'])),
        mimeType: 'image/png',
        sizeBytes: 10,
        createdAt: '2026-12-09T10:00:00.000Z',
      };
      return json({ data: image }, 201);
    }
    if (url.includes('/site/images')) return json({ data: [], meta: { page: 1, pageSize: 100, total: 0 } });
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderWebsite() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/website']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const puts = (fetchMock: ReturnType<typeof stub>) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith('/site/content') && init?.method === 'PUT');

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(null);
});

describe('Website editor', () => {
  it('lets a platform administrator change the headline and a colour and publish them', async () => {
    const fetchMock = stub(session(true));
    renderWebsite();

    const save = await screen.findByRole('button', { name: /Save and publish/ });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Main colour'), { target: { value: '#112233' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Top banner' }));
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'Crack NEET with us' } });
    fireEvent.click(save);

    await waitFor(() => expect(puts(fetchMock)).toHaveLength(1));
    const [, init] = puts(fetchMock)[0]!;
    expect(init?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token-for-test' });
    const body = JSON.parse(String(init?.body)) as SiteContent;
    expect(body.hero.title).toBe('Crack NEET with us');
    expect(body.theme.primary).toBe('#112233');
    // Everything that was not touched is sent unchanged.
    expect(body.contact).toEqual(defaultSiteContent.contact);
  });

  it('keeps a save bar on screen while there are unpublished changes, and removes it once published', async () => {
    const fetchMock = stub(session(true));
    renderWebsite();
    await screen.findByRole('button', { name: /Save and publish/ });
    expect(screen.queryByText('Changes not published yet')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Footer' }));
    fireEvent.change(screen.getByLabelText('Copyright line'), { target: { value: 'TAA' } });
    expect(screen.getByText('Changes not published yet')).toBeInTheDocument();

    const buttons = screen.getAllByRole('button', { name: /Save and publish/ });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]!);

    await waitFor(() => expect(puts(fetchMock)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Changes not published yet')).not.toBeInTheDocument());
    expect(JSON.parse(String(puts(fetchMock)[0]![1]?.body)).footer.copyright).toBe('TAA');
  });

  it('adds an entry to a list, and refuses to publish a link that is not a link', async () => {
    const fetchMock = stub(session(true));
    renderWebsite();
    await screen.findByRole('button', { name: /Save and publish/ });

    fireEvent.click(screen.getByRole('tab', { name: 'Achievers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add achiever' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'A Student' } });
    fireEvent.change(screen.getByLabelText('Achievement'), { target: { value: 'NEET 650' } });

    fireEvent.click(screen.getByRole('tab', { name: 'Top banner' }));
    fireEvent.change(screen.getByLabelText('Main button address'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Save and publish/ })[0]!);

    expect(await screen.findByRole('alert')).toHaveTextContent('Top banner');
    expect(puts(fetchMock)).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Main button address'), { target: { value: '/login' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Save and publish/ })[0]!);
    await waitFor(() => expect(puts(fetchMock)).toHaveLength(1));
    const body = JSON.parse(String(puts(fetchMock)[0]![1]?.body)) as SiteContent;
    expect(body.achievers.items).toEqual([{ name: 'A Student', achievement: 'NEET 650', detail: '' }]);
  });

  it('shows the Faculty page with a teacher whose photo was uploaded', async () => {
    const fetchMock = stub(session(true));
    renderWebsite();
    await screen.findByRole('button', { name: /Save and publish/ });

    fireEvent.click(screen.getByRole('tab', { name: 'Faculty page' }));
    fireEvent.click(screen.getByLabelText('Show this page on the website'));
    fireEvent.click(screen.getByRole('button', { name: 'Add teacher' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'R. Kumar' } });
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Physics' } });
    const photo = new File(['png'], 'kumar.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Upload a picture for Photo (optional)'), { target: { files: [photo] } });
    await waitFor(() => expect(screen.getByDisplayValue('http://localhost:4000/api/v1/site/images/img-1')).toBeInTheDocument());

    fireEvent.click(screen.getAllByRole('button', { name: /Save and publish/ })[0]!);
    await waitFor(() => expect(puts(fetchMock)).toHaveLength(1));
    const body = JSON.parse(String(puts(fetchMock)[0]![1]?.body)) as SiteContent;
    expect(body.faculty.visible).toBe(true);
    expect(body.faculty.items).toEqual([
      { name: 'R. Kumar', subject: 'Physics', qualification: '', experience: '', photoUrl: 'http://localhost:4000/api/v1/site/images/img-1', bio: '' },
    ]);
  });

  it('refuses a file that is not a picture without uploading it', async () => {
    const fetchMock = stub(session(true));
    renderWebsite();
    await screen.findByRole('button', { name: /Save and publish/ });
    fireEvent.click(screen.getByRole('tab', { name: 'About page' }));
    const page = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
    fireEvent.change(screen.getByLabelText('Upload a picture for Picture beside the story (optional)'), { target: { files: [page] } });
    expect(await screen.findByText('logo.svg: choose a picture (PNG, JPEG, WebP or GIF).')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/site/images') && init?.method === 'POST')).toBe(false);
  });

  it('saves the search-engine title and the website address', async () => {
    const fetchMock = stub(session(true));
    renderWebsite();
    await screen.findByRole('button', { name: /Save and publish/ });

    fireEvent.click(screen.getByRole('tab', { name: 'Search engines' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'NEET coaching in Thanjavur' } });
    fireEvent.change(screen.getByLabelText('Website address'), { target: { value: 'https://www.example.org/' } });
    expect(screen.getByRole('figure', { name: 'Search result preview' })).toHaveTextContent('NEET coaching in Thanjavur');

    fireEvent.click(screen.getAllByRole('button', { name: /Save and publish/ })[0]!);
    await waitFor(() => expect(puts(fetchMock)).toHaveLength(1));
    const body = JSON.parse(String(puts(fetchMock)[0]![1]?.body)) as SiteContent;
    expect(body.seo).toMatchObject({ title: 'NEET coaching in Thanjavur', siteUrl: 'https://www.example.org' });
  });

  it('is not offered to an academy administrator', async () => {
    const fetchMock = stub(session(false));
    renderWebsite();

    expect(await screen.findByText('Only a platform administrator can edit the public website.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Website' })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/site/content'))).toBe(false);
  });
});
