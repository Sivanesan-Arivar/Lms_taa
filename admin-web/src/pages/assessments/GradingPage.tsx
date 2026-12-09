// Marking page: exams, quizzes and homework with work waiting for a teacher.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { markingPath, useMarkingQueue } from '../../api/marking';
import { listAll } from '../../api/resources';
import { Pill } from '../../components/Pill';
import { primaryButton, smallButton } from '../../components/styles';
import { assessmentSchema, assignmentSchema } from '../../contracts';
import { errorText } from '../../lib/errors';

/** Assessments with handed-in work, most urgent first. */
/**
 * Everything waiting to be marked, in one place: written answers in exams and quizzes (choice
 * questions are marked automatically) and handed-in homework.
 */
export function GradingPage() {
  const queue = useMarkingQueue();
  const assessments = useQuery({
    queryKey: ['assessments'],
    queryFn: ({ signal }) => listAll('/assessments', assessmentSchema, signal),
    retry: false,
  });
  const assignments = useQuery({
    queryKey: ['assignments'],
    queryFn: ({ signal }) => listAll('/assignments', assignmentSchema, signal),
    retry: false,
  });
  const taken = (assessments.data?.rows ?? [])
    .filter((assessment) => assessment.attemptCount > 0)
    .sort((a, b) => b.toGradeCount - a.toGradeCount);
  const handedIn = (assignments.data?.rows ?? [])
    .filter((assignment) => assignment.submissionCount > 0)
    .sort((a, b) => b.toGradeCount - a.toGradeCount);
  const waiting =
    taken.reduce((sum, item) => sum + item.toGradeCount, 0) + handedIn.reduce((sum, item) => sum + item.toGradeCount, 0);

  const section = (props: {
    id: string;
    title: string;
    text: string;
    pending: boolean;
    error: unknown;
    empty: string;
    children: React.ReactNode;
  }) => (
    <section className="rounded-2xl border border-line bg-white" aria-labelledby={props.id}>
      <div className="px-5 pt-5">
        <h3 id={props.id} className="text-base font-semibold text-ink">
          {props.title}
        </h3>
        <p className="mt-1 text-sm text-muted">{props.text}</p>
      </div>
      {props.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(props.error)}
        </p>
      ) : null}
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {props.pending && <li className="px-5 py-8 text-center text-sm text-muted">Loading…</li>}
        {!props.pending && !props.children && <li className="px-5 py-8 text-center text-sm text-muted">{props.empty}</li>}
        {props.children}
      </ul>
    </section>
  );

  const row = (item: { id: string; title: string; detail: string; toGradeCount: number; to: string; action: string }) => (
    <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="min-w-0">
        <Link to={item.to} className="text-sm font-medium text-primary-strong hover:underline">
          {item.title}
        </Link>
        <p className="mt-0.5 text-xs text-muted">{item.detail}</p>
      </div>
      <div className="flex items-center gap-2">
        {item.toGradeCount > 0 ? <Pill tone="warn">{item.toGradeCount} to mark</Pill> : <Pill tone="good">All marked</Pill>}
        {item.toGradeCount > 0 && (
          <Link to={item.to} className={smallButton}>
            {item.action}
          </Link>
        )}
      </div>
    </li>
  );

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="grading">
        <h2 id="grading" className="text-base font-semibold text-ink">
          Marking
        </h2>
        <p className="mt-1 text-sm text-muted">
          Everything students have handed in that needs a teacher. Choice questions in exams and quizzes are marked
          automatically; written answers and homework wait here.
        </p>
        {(queue.data?.length ?? 0) > 0 && (
          <Link to={markingPath(queue.data![0]!)} className={`${primaryButton} mt-4 inline-flex`}>
            Start marking ({queue.data!.length} waiting)
          </Link>
        )}
        <p className="mt-3 text-sm font-medium text-ink">
          {assessments.isPending || assignments.isPending
            ? 'Counting…'
            : waiting === 0
              ? 'Nothing is waiting to be marked.'
              : `${waiting} ${waiting === 1 ? 'piece' : 'pieces'} of work waiting to be marked.`}
        </p>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        {section({
          id: 'marking-assessments',
          title: 'Exams and quizzes',
          text: 'Open one to mark its written answers, student by student.',
          pending: assessments.isPending,
          error: assessments.error,
          empty: 'No student has taken an exam or quiz yet.',
          children:
            taken.length > 0
              ? taken.map((assessment) =>
                  row({
                    id: assessment.id,
                    title: assessment.title,
                    detail: `${assessment.attemptCount} taken · ${assessment.classes.map((group) => group.name).join(', ') || 'No class'}`,
                    toGradeCount: assessment.toGradeCount,
                    to: `/assessments/${assessment.id}`,
                    action: 'Mark answers',
                  }),
                )
              : null,
        })}
        {section({
          id: 'marking-assignments',
          title: 'Homework (assignments)',
          text: 'Open one to read what was handed in and give points and feedback.',
          pending: assignments.isPending,
          error: assignments.error,
          empty: 'No homework has been handed in yet.',
          children:
            handedIn.length > 0
              ? handedIn.map((assignment) =>
                  row({
                    id: assignment.id,
                    title: assignment.title,
                    detail: `${assignment.submissionCount} handed in · ${assignment.classes.map((group) => group.name).join(', ') || 'No class'}`,
                    toGradeCount: assignment.toGradeCount,
                    to: `/assignments/${assignment.id}`,
                    action: 'Mark homework',
                  }),
                )
              : null,
        })}
      </div>
    </div>
  );
}
