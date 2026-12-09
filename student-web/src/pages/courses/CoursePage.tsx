// One course: the lesson being studied, with the list of lessons beside it.
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { BackLink } from '../../components/BackLink';
import { Failed, Loading } from '../../components/Status';
import { LessonList } from './LessonList';
import { LessonView } from './LessonView';
import { useMyCourse } from './queries';

/*
 * Course pages laid out after the supplied UI reference: the lesson being studied on the
 * left, the list of lessons in a rail on the right. Everything shown comes from the API,
 * which returns only published courses of the student's own classes.
 */
export function CoursePage() {
  const { id = '' } = useParams();
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, isPending, error } = useMyCourse(id);

  const back = <BackLink to="/courses">My courses</BackLink>;

  if (isPending) return <Loading />;
  if (error || !data) {
    return (
      <div className="space-y-4">
        {back}
        <Failed>
          {error instanceof ApiError && error.status === 404
            ? 'This course is not available to you.'
            : 'The course could not be loaded. Try again shortly.'}
        </Failed>
      </div>
    );
  }

  const course = data.data;
  const current = course.lessons.find((lesson) => lesson.id === openId) ?? course.lessons[0];

  return (
    <div className="space-y-5">
      {back}
      <header>
        <h2 className="text-2xl font-semibold text-ink">{course.title}</h2>
        <p className="mt-1 text-sm text-muted">
          {course.subject?.name ?? 'General'} · {course.lessons.length} lesson{course.lessons.length === 1 ? '' : 's'}
        </p>
        {course.description && <p className="mt-2 max-w-3xl text-sm text-ink">{course.description}</p>}
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        {current ? (
          <LessonView lesson={current} />
        ) : (
          <p className="rounded-2xl border border-dashed border-line bg-white px-5 py-12 text-center text-sm text-muted">
            Lessons will appear here when your teacher adds them.
          </p>
        )}
        <LessonList lessons={course.lessons} currentId={current?.id} onOpen={setOpenId} />
      </div>
    </div>
  );
}
