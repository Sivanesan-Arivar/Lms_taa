import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ADMISSION_FORM, defaultSiteContent, type AdmissionFormSettings } from '../contracts';
import { AdmissionPage } from '../pages/admission/AdmissionPage';
import { LoginPage } from '../pages/login/LoginPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

function stub(
  apply: () => Response,
  login: () => Response = () => json({ data: {} }),
  form: AdmissionFormSettings | null = null,
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/admissions/form')) return json({ data: { open: true, academyName: 'TAA', form, formToken: 'form-token-1' } });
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

  it('sends the spam-protection token with an empty trap field, which people never see', async () => {
    const fetchMock = stub(() => json({ data: { id: 'a1' } }, 201));
    render(<AdmissionPage content={defaultSiteContent} navigate={vi.fn()} />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole('textbox', { name: 'Website' })).toBeNull();

    fill();
    fireEvent.submit(screen.getByRole('form', { name: 'Admission application' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/admissions/apply'))).toBe(true));
    const applyCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/admissions/apply'));
    expect(JSON.parse(String(applyCall?.[1]?.body))).toMatchObject({ formToken: 'form-token-1', website: '' });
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
    vi.stubGlobal('fetch', vi.fn(async () => json({ data: { open: false, academyName: null, form: null, formToken: 'form-token-1' } })));
    render(<AdmissionPage content={defaultSiteContent} />);
    expect(await screen.findByText(/Online applications are not open/)).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it("shows the form the academy set up and sends the answers to its own questions", async () => {
    const form: AdmissionFormSettings = {
      ...DEFAULT_ADMISSION_FORM,
      title: 'Join the 2027 batch',
      intro: 'Seats are limited.',
      programmes: ['NEET', 'JEE'],
      askCurrentSchool: false,
      questions: [
        { id: 'marks', label: 'Class 10 marks (%)', type: 'number', required: true, help: 'Your best estimate.', options: [] },
        { id: 'heard', label: 'How did you hear about us?', type: 'select', required: false, help: '', options: ['Friend', 'Newspaper'] },
      ],
    };
    const fetchMock = stub(() => json({ data: { id: 'a1' } }, 201), undefined, form);
    const navigate = vi.fn();
    render(<AdmissionPage content={defaultSiteContent} navigate={navigate} />);

    expect(await screen.findByRole('heading', { name: 'Join the 2027 batch' })).toBeInTheDocument();
    expect(screen.getByText('Seats are limited.')).toBeInTheDocument();
    const courseOptions = Array.from((screen.getByLabelText('Course') as HTMLSelectElement).options).map((option) => option.value);
    expect(courseOptions).toEqual(['', 'NEET', 'JEE', 'Not sure yet']);
    expect(screen.queryByLabelText(/Current school/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Date of birth/)).toBeInTheDocument();

    expect(screen.getByRole('group', { name: 'A few more questions' })).toBeInTheDocument();
    const marks = screen.getByLabelText('Class 10 marks (%)');
    expect(marks).toHaveAttribute('type', 'number');
    expect(marks).toBeRequired();
    expect(screen.getByText('Your best estimate.')).toBeInTheDocument();
    const heard = screen.getByLabelText(/How did you hear about us\?/);
    expect(heard).not.toBeRequired();
    expect(Array.from((heard as HTMLSelectElement).options).map((option) => option.textContent)).toEqual(['Choose…', 'Friend', 'Newspaper']);

    fill();
    fireEvent.change(marks, { target: { value: '92.5' } });
    fireEvent.change(heard, { target: { value: 'Friend' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Admission application' }));

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const applyCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/admissions/apply'));
    const body = JSON.parse(String(applyCall?.[1]?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ programme: 'NEET', answers: { marks: '92.5', heard: 'Friend' } });
    expect(body).not.toHaveProperty('currentSchool');
  });

  it('shows the academy\'s message once the application is received', async () => {
    stub(
      () => json({ data: { id: 'a1' } }, 201),
      () => json({ error: { code: 'UNAUTHORIZED', message: 'No' } }, 401),
      { ...DEFAULT_ADMISSION_FORM, title: 'Admissions 2027', successMessage: 'We will call you within two days.' },
    );
    render(<AdmissionPage content={defaultSiteContent} navigate={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Admissions 2027' });

    fill();
    fireEvent.submit(screen.getByRole('form', { name: 'Admission application' }));

    expect(await screen.findByText('We will call you within two days.')).toBeInTheDocument();
  });
});
