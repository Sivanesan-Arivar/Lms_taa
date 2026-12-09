// The "Course content" rail: every lesson of a course, with the open one highlighted.
import { PlayCircle } from 'lucide-react';
import type { Lesson } from '../../contracts';

interface LessonListProps {
  lessons: Lesson[];
  currentId: string | undefined;
  onOpen: (lessonId: string) => void;
}

export function LessonList({ lessons, currentId, onOpen }: LessonListProps) {
  return (
    <nav aria-label="Lessons" className="rounded-2xl border border-line bg-white p-4">
      <h2 className="px-1 text-sm font-semibold text-ink">Course content</h2>
      <ol className="mt-3 space-y-1.5">
        {lessons.map((lesson) => {
          const active = lesson.id === currentId;
          return (
            <li key={lesson.id}>
              <button
                type="button"
                onClick={() => onOpen(lesson.id)}
                aria-current={active ? 'true' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                  active ? 'bg-primary text-white' : 'text-ink hover:bg-primary-soft'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    active ? 'bg-white/20' : 'bg-primary-soft text-primary-strong'
                  }`}
                >
                  {active ? <PlayCircle size={16} aria-hidden="true" /> : lesson.position}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">{lesson.title}</span>
                {lesson.files.length > 0 && (
                  <span className={`shrink-0 text-xs ${active ? '' : 'text-muted'}`}>
                    {lesson.files.length} file{lesson.files.length === 1 ? '' : 's'}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
