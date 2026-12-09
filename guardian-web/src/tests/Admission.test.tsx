import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MyApplication } from '../contracts';
import { AdmissionPage } from '../pages/admission/AdmissionPage';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

function renderWith(applications: MyApplication[]) {
  vi.stubGlobal('fetch', vi.fn(async () => json({ data: applications })));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <AdmissionPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

const application = (status: MyApplication['status']): MyApplication => ({
  id: 'a1',
  studentName: 'Kavya R',
  grade: 'Class 11',
  programme: 'NEET',
  status,
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:00.000Z',
});

describe('Admission page for parents', () => {
  it('shows where an application stands, in words and as steps', async () => {
    renderWith([application('ASSESSMENT')]);

    expect(await screen.findByRole('heading', { name: 'Kavya R' })).toBeInTheDocument();
    expect(screen.getByText('Test / visit', { selector: 'span.rounded-full' })).toBeInTheDocument();
    expect(screen.getByText('An entrance test or visit is being arranged.')).toBeInTheDocument();
    const steps = screen.getByRole('list', { name: 'Progress' });
    expect(steps).toHaveTextContent('Applied (done)');
    expect(steps).toHaveTextContent('Test / visit (done)');
    expect(steps).toHaveTextContent('Decision (to come)');
  });

  it('tells an admitted family that the student can sign in', async () => {
    renderWith([application('ADMITTED')]);
    expect(await screen.findByText(/Your child can now sign in with Student Login/)).toBeInTheDocument();
  });

  it('offers the admission form when there is no application', async () => {
    renderWith([]);
    expect(await screen.findByRole('link', { name: 'Apply for admission' })).toHaveAttribute('href', 'http://localhost:5170/admission');
  });
});
