import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSiteContent } from './contracts';
import { AdmissionPage } from './pages/AdmissionPage';
import { LoginPage } from './pages/LoginPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

function stub(apply: () => Response, login: () => Response = () => json({ data: {} })) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/admissions/form')) return json({ data: { open: true, academyName: 'TAA' } });
    if (url.endsWith('/admissions/apply')) return apply();
    if (url.endsWith('/auth/login')) return login();
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function fill(password = 'a long parent password', confirm = password) {
  fireEvent.change(screen.getByLabelText("Student's full name"), { target: { value: 'Kavya R' } });
  fireEvent.change(screen.getByLabelText('Class this year'), { target: { value: 'Class 11' } });
  fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'NEET' } });
  fireEvent.change(screen.getByLabelText('Your full name'), { target: { value: 'Ravi K' } });
  fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '98765 43210' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'ravi@example.org' } });
  fireEvent.change(screen.getByLabelText(/Choose a password/), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Type the password again'), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('checkbox'));
}

describe('Admission', () => {
  it('is offered on the login page', () => {
    render(<LoginPage content={defaultSiteContent} />);
    expect(screen.getByRole('link', { name: 'New student? Apply for admission' })).toHaveAttribute('href', '/admission');
  });

  it('sends the application, signs the parent in and opens their portal', async () => {
    const fetchMock = stub(() => json({ data: { id: 'a1' } }, 201));
    const navigate = vi.fn();
    render(<AdmissionPage content={defaultSiteContent} navigate={navigate} />);

    fill();
    fireEvent.submit(screen.getByRole('form', { name: 'Admission application' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('http://localhost:5175/admission'));
    const applyCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/admissions/apply'));
    const body = JSON.parse(String(applyCall?.[1]?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ studentName: 'Kavya R', grade: 'Class 11', programme: 'NEET', email: 'ravi@example.org', consent: true });
    expect(body).not.toHaveProperty('confirm');
    expect(body).not.toHaveProperty('dateOfBirth');

    const loginCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/login'));
    expect(JSON.parse(String(loginCall?.[1]?.body))).toMatchObject({ portal: 'guardian', email: 'ravi@example.org' });
    expect(window.localStorage.getItem('welcome-site-content')).toBeNull();
  });

  it('stops before sending when the two passwords differ', async () => {
    const fetchMock = stub(() => json({ data: { id: 'a1' } }, 201));
    render(<AdmissionPage content={defaultSiteContent} />);

    fill('a long parent password', 'a different password');
    fireEvent.submit(screen.getByRole('form', { name: 'Admission application' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The two passwords are not the same.');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/admissions/apply'))).toBe(false);
  });

  it("shows the academy's reason when the application is refused", async () => {
    stub(() => json({ error: { code: 'CONFLICT', message: 'An account already uses this email address.' } }, 409));
    const navigate = vi.fn();
    render(<AdmissionPage content={defaultSiteContent} navigate={navigate} />);

    fill();
    fireEvent.submit(screen.getByRole('form', { name: 'Admission application' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('An account already uses this email address.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says so when online applications are closed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ data: { open: false, academyName: null } })));
    render(<AdmissionPage content={defaultSiteContent} />);
    expect(await screen.findByText(/Online applications are not open/)).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });
});
