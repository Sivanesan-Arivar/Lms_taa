import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSiteContent, type SiteContent } from '../contracts';
import { LandingPage } from '../pages/landing/LandingPage';
import { LoginPage } from '../pages/login/LoginPage';

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('Welcome website', () => {
  it('shows the saved content and a Login button that opens the login page', () => {
    render(<LandingPage content={defaultSiteContent} />);

    expect(screen.getByRole('heading', { level: 1, name: defaultSiteContent.hero.title })).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: 'Thamarai Achievers Academy' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('heading', { name: 'Coaching for competitive examinations' })).toBeInTheDocument();
  });

  it('lists Online Classroom, then Courses, then Results first in the menu', () => {
    render(<LandingPage content={defaultSiteContent} />);

    const menu = screen.getByRole('navigation', { name: 'Sections' });
    const labels = within(menu).getAllByRole('link').map((link) => link.textContent);
    expect(labels.slice(0, 3)).toEqual(['Online Classroom', 'Courses', 'Results']);
  });

  it('follows what the administrator saved: text, hidden sections and empty lists', () => {
    const content: SiteContent = {
      ...defaultSiteContent,
      hero: { ...defaultSiteContent.hero, title: 'Edited in the admin panel' },
      sections: defaultSiteContent.sections.map((section) =>
        section.key === 'faqs' ? { ...section, visible: false } : section,
      ),
    };
    render(<LandingPage content={content} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Edited in the admin panel' })).toBeInTheDocument();
    expect(screen.queryByText('How do I get my login?')).not.toBeInTheDocument();
    // Achievers and testimonials have no entries, so they are not shown or linked at all.
    expect(screen.queryByRole('link', { name: 'Achievers' })).not.toBeInTheDocument();
    expect(screen.queryByText('What students and parents say')).not.toBeInTheDocument();
  });
});

describe('Phone menu', () => {
  it('opens with every section and both logins, and closes with Escape or a choice', () => {
    render(<LandingPage content={defaultSiteContent} />);

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const menu = screen.getByRole('navigation', { name: 'Menu' });
    expect(within(menu).getByRole('link', { name: 'Courses' })).toHaveAttribute('href', '#programmes');
    expect(within(menu).getByRole('link', { name: /Admissions/ })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Student Login' })).toHaveAttribute('href', '/login?portal=student');
    expect(within(menu).getByRole('link', { name: 'Parent Login' })).toHaveAttribute('href', '/login?portal=guardian');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu' })).getByRole('link', { name: 'FAQs' }));
    expect(screen.queryByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument();
  });
});

describe('Login page', () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: ' student@north.example ' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a password' } });
  };

  it('signs a student in through the API and sends them to the student portal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const navigate = vi.fn();
    render(<LoginPage content={defaultSiteContent} navigate={navigate} />);

    expect(screen.getByRole('radio', { name: /Student Login/ })).toHaveAttribute('aria-checked', 'true');
    fill();
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('http://localhost:5174/'));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/api/v1/auth/login');
    expect(init.credentials).toBe('include');
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'student@north.example',
      password: 'a password',
      portal: 'student',
    });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('sends a parent to the guardian portal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    const navigate = vi.fn();
    window.history.replaceState(null, '', '/login?portal=guardian');
    render(<LoginPage content={defaultSiteContent} navigate={navigate} />);

    expect(screen.getByRole('radio', { name: /Parent Login/ })).toHaveAttribute('aria-checked', 'true');
    fill();
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('http://localhost:5175/'));
  });

  it('offers only Student and Parent, and sends old staff links to the staff portal', async () => {
    const navigate = vi.fn();
    window.history.replaceState(null, '', '/login');
    const { unmount } = render(<LoginPage content={defaultSiteContent} navigate={navigate} />);
    expect(screen.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      expect.stringContaining('Student Login'),
      expect.stringContaining('Parent Login'),
    ]);
    expect(screen.queryByRole('radio', { name: /Teacher Login/ })).toBeNull();
    expect(screen.queryByText(/Platform administrator/)).toBeNull();
    unmount();

    window.history.replaceState(null, '', '/login?portal=teacher');
    render(<LoginPage content={defaultSiteContent} navigate={navigate} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('http://localhost:5173/login'));
  });

  it("shows the API's reason and stays on the page when sign-in is refused", async () => {
    const body = { error: { code: 'UNAUTHENTICATED', message: 'Email or password is incorrect' } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 401 })));
    const navigate = vi.fn();
    render(<LoginPage content={defaultSiteContent} navigate={navigate} />);

    fill();
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
    expect(navigate).not.toHaveBeenCalled();
  });
});
