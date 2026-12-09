// Course editor page: publish, set-up steps, classes and the lesson list.
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend, apiUpload } from '../../api/client';
import { BackLink } from '../../components/BackLink';
import { SetupSteps } from '../../components/SetupSteps';
import { smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import { courseDetailResponseSchema, mediaFileResponseSchema } from '../../contracts';
import { errorText } from '../../lib/errors';
import { ClassesCard } from './ClassesCard';
import { useCourseActions } from './hooks';
import { LessonCard } from './LessonCard';
import { LessonForm } from './LessonForm';
import { StatusBadge } from './StatusBadge';
import { createdLessonSchema } from './uploads';

export function CourseEditorPage() {
  const { id = '' } = useParams();
  const refresh = useCourseActions(id);
  const [adding, setAdding] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { data, isPending, error } = useQuery({
    queryKey: ['course', id],
    queryFn: ({ signal }) => apiGet(`/courses/${id}`, courseDetailResponseSchema, { signal }),
    retry: false,
  });
  const publish = useMutation({
    mutationFn: (status: 'DRAFT' | 'PUBLISHED') => apiSend('PATCH', `/courses/${id}`, { status }).then(() => status),
    onSuccess: (status) => {
      showToast(
        status === 'PUBLISHED'
          ? 'Published. Students of the ticked classes can see it now.'
          : 'Unpublished. Students no longer see it.',
      );
      return refresh();
    },
  });

  const back = <BackLink to="/courses">All courses</BackLink>;

  if (isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error instanceof ApiError && error.status === 404 ? 'This course does not exist.' : errorText(error)}
        </p>
      </div>
    );
  }
  const course = data.data;

  return (
    <div className="space-y-6">
      {back}
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-white p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-ink">{course.title}</h2>
            <StatusBadge status={course.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {course.subject?.name ?? 'No subject'} · {course.lessons.length} lesson{course.lessons.length === 1 ? '' : 's'}
          </p>
          {course.description && <p className="mt-2 max-w-3xl text-sm text-ink">{course.description}</p>}
          {publish.isError && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errorText(publish.error)}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={publish.isPending}
          onClick={() => publish.mutate(course.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')}
          className={
            course.status === 'PUBLISHED'
              ? smallButton
              : 'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-60'
          }
        >
          {course.status === 'PUBLISHED' ? 'Unpublish' : 'Publish to students'}
        </button>
      </section>

      <SetupSteps
        title="To get this course in front of students"
        steps={[
          { label: 'Add a lesson', done: course.lessons.length > 0 },
          { label: 'Upload a video or file', done: course.lessons.some((lesson) => lesson.files.length > 0) },
          { label: 'Tick the classes', done: course.classes.length > 0 },
          { label: 'Publish', done: course.status === 'PUBLISHED' },
        ]}
      />

      <ClassesCard key={course.classes.map((group) => group.id).join()} course={course} />

      <section aria-labelledby="course-lessons" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="course-lessons" className="text-base font-semibold text-ink">
            Lessons
          </h2>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-strong"
          >
            <Plus size={16} aria-hidden="true" /> Add lesson
          </button>
        </div>
        {adding && (
          <LessonForm
            title="Add lesson"
            submitLabel="Add lesson"
            withFile
            onCancel={() => setAdding(false)}
            onSubmit={async (values, file) => {
              setUploadError(null);
              const created = await apiSend('POST', `/courses/${course.id}/lessons`, values, createdLessonSchema);
              // The lesson exists from here on. A refused upload must not leave the form open,
              // or saving again would add the lesson twice.
              try {
                if (file) await apiUpload(`/lessons/${created.data.id}/files`, file, mediaFileResponseSchema);
                showToast(file ? 'Lesson added with its file' : 'Lesson added');
              } catch (cause) {
                setUploadError(`The lesson was added, but "${file?.name}" was not uploaded: ${errorText(cause)}`);
              }
              await refresh();
            }}
          />
        )}
        {uploadError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {uploadError}
          </p>
        )}
        {course.lessons.length === 0 && !adding && (
          <p className="rounded-2xl border border-dashed border-line bg-white px-5 py-8 text-center text-sm text-muted">
            This course has no lessons yet. Click "Add lesson" to write the first one and attach its video.
          </p>
        )}
        <ul className="space-y-4">
          {course.lessons.map((lesson) => (
            <LessonCard key={lesson.id} course={course} lesson={lesson} />
          ))}
        </ul>
      </section>
    </div>
  );
}
