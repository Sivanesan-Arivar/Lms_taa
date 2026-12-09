// The child's coursework: assignments with their status and feedback, and published courses.
import { BookOpen } from 'lucide-react';
import { ChildPage } from '../../components/ChildContext';
import { Empty } from '../../components/Empty';
import { Pill } from '../../components/Pill';
import type { StudentOverview } from '../../contracts';
import { card } from '../../lib/styles';
import { assignmentStatus, formatWhen } from './status';

function Assignments({ assignments }: { assignments: StudentOverview['assignments'] }) {
  return (
    <section className={card} aria-labelledby="assignments-title">
      <h2 id="assignments-title" className="px-5 pt-5 text-base font-semibold text-ink">
        Assignments
      </h2>
      {assignments.length === 0 ? (
        <Empty>No assignment has been set yet.</Empty>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {assignments.map((item) => {
            const status = assignmentStatus(item);
            return (
              <li key={item.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    <span className="block text-sm font-medium text-ink">{item.title}</span>
                    <span className="block text-xs text-muted">Due {formatWhen(item.dueAt)}</span>
                  </span>
                  <Pill tone={status.tone}>{status.label}</Pill>
                </div>
                {item.submission?.feedback && (
                  <p className="mt-2 rounded-xl bg-canvas p-3 text-sm text-ink">
                    <span className="font-medium">Teacher's feedback: </span>
                    {item.submission.feedback}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Courses({ courses }: { courses: StudentOverview['courses'] }) {
  return (
    <section className={card} aria-labelledby="courses-title">
      <h2 id="courses-title" className="px-5 pt-5 text-base font-semibold text-ink">
        Courses
      </h2>
      {courses.length === 0 ? (
        <Empty>No course has been published for this class yet.</Empty>
      ) : (
        <ul className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <li key={course.id} className="flex items-center gap-3 rounded-xl bg-canvas p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <BookOpen size={20} aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-medium text-ink">{course.title}</span>
                <span className="block text-xs text-muted">
                  {course.lessonCount} lesson{course.lessonCount === 1 ? '' : 's'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CourseworkPage() {
  return (
    <ChildPage>
      {(overview) => (
        <>
          <Assignments assignments={overview.assignments} />
          <Courses courses={overview.courses} />
        </>
      )}
    </ChildPage>
  );
}
