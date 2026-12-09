// "My courses": a card for each published course of the student's classes.
import { BookOpen, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, Failed, Loading } from '../../components/Status';
import { useMyCourses } from './queries';

const covers = [
  'linear-gradient(135deg, #3145c4, #4f6af0)',
  'linear-gradient(135deg, #0f766e, #14b8a6)',
  'linear-gradient(135deg, #6d28d9, #a78bfa)',
  'linear-gradient(135deg, #b45309, #f59e0b)',
  'linear-gradient(135deg, #be185d, #f472b6)',
];
/** A cover colour that stays the same for a course from one visit to the next. */
function coverFor(courseId: string): string {
  let sum = 0;
  for (const character of courseId) sum += character.charCodeAt(0);
  return covers[sum % covers.length] ?? covers[0]!;
}

export function CoursesPage() {
  const { data, isPending, isError } = useMyCourses();
  const courses = data?.data ?? [];

  if (isPending) return <Loading />;
  if (isError) return <Failed>Your courses could not be loaded. Try again shortly.</Failed>;
  if (courses.length === 0) {
    return (
      <EmptyState icon={BookOpen} title="No courses yet">
        Courses appear here when your teachers publish them for your class.
      </EmptyState>
    );
  }

  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <li key={course.id}>
          <Link
            to={`/courses/${course.id}`}
            className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white"
          >
            <span
              aria-hidden="true"
              className="flex h-28 items-center justify-center text-white"
              style={{ backgroundImage: coverFor(course.id) }}
            >
              <BookOpen size={40} strokeWidth={1.5} />
            </span>
            <span className="flex flex-1 flex-col p-5">
              <h2 className="text-base font-semibold text-ink">{course.title}</h2>
              <p className="mt-0.5 text-xs font-medium text-primary-strong">{course.subject?.name ?? 'General'}</p>
              {course.description && <p className="mt-2 line-clamp-3 text-sm text-muted">{course.description}</p>}
              <p className="mt-auto flex items-center gap-1.5 pt-4 text-xs text-muted">
                <Layers size={14} aria-hidden="true" />
                {course.lessonCount} lesson{course.lessonCount === 1 ? '' : 's'}
              </p>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
