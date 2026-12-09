// The family's application details and, once admitted, the student account card.
import { Link } from 'react-router-dom';
import { card, smallButton } from '../../components/styles';
import type { AdmissionDetail } from '../../contracts';
import { Detail } from './Detail';
import { formatDay, telHref } from './format';

export function ApplicationDetails({ item }: { item: AdmissionDetail }) {
  return (
    <>
      <section className={`${card} p-5`} aria-labelledby="applicant">
        <h3 id="applicant" className="text-base font-semibold text-ink">
          Application
        </h3>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Detail label="Student">{item.studentName}</Detail>
          <Detail label="Date of birth">{item.dateOfBirth ? formatDay(item.dateOfBirth) : ''}</Detail>
          <Detail label="Class this year">{item.grade}</Detail>
          <Detail label="Course">{item.programme}</Detail>
          <Detail label="Current school">{item.currentSchool}</Detail>
          <Detail label="Parent or guardian">{item.parentName}</Detail>
          <Detail label="Mobile">
            <a href={telHref(item.phone)} className="text-primary-strong hover:underline">
              {item.phone}
            </a>
          </Detail>
          <Detail label="Email (parent's sign-in)">
            <a href={`mailto:${item.email}`} className="text-primary-strong [overflow-wrap:anywhere] hover:underline">
              {item.email}
            </a>
          </Detail>
        </dl>
        {item.answers.length > 0 && (
          <dl className="mt-4 grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2">
            {item.answers.map((answer) => (
              <Detail key={answer.fieldId} label={answer.label}>
                {answer.value}
              </Detail>
            ))}
          </dl>
        )}
        {item.message && (
          <div className="mt-4">
            <p className="text-xs text-muted">Message from the family</p>
            <p className="mt-1 whitespace-pre-wrap rounded-xl bg-canvas p-3 text-sm text-ink">{item.message}</p>
          </div>
        )}
      </section>

      {item.student && (
        <section className={`${card} border-success p-5`} aria-labelledby="student-account">
          <h3 id="student-account" className="text-base font-semibold text-ink">
            Student account
          </h3>
          <p className="mt-1 text-sm text-muted">
            {item.student.fullName} signs in with Student Login as{' '}
            <span className="font-medium text-ink">{item.student.email}</span>, and is linked to {item.parentName}.
          </p>
          <Link to="/users" className={`${smallButton} mt-3`}>
            Open Users
          </Link>
        </section>
      )}
    </>
  );
}
