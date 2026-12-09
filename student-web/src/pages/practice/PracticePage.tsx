// Practice mode: questions by subject and topic, checked at once, and the student's weak-topic
// revision list ("My weak topics") with a way to practise each topic.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { Failed } from '../../components/Status';
import type { PracticeQuestion, WeakTopic } from '../../contracts';
import { errorText } from '../../lib/errors';
import { PracticeChooser } from './PracticeChooser';
import { PracticeSession } from './PracticeSession';
import { WeakTopicList } from './WeakTopicList';
import { sessionRequest, type PracticeChoice } from './practice';
import { useStartPractice } from './queries';

type Tab = 'practise' | 'weak';

interface Running {
  /** Changes with every new set, so the session starts again from question 1. */
  round: number;
  choice: PracticeChoice;
  count: number;
  questions: PracticeQuestion[];
}

const titleOf = (choice: PracticeChoice) => (choice.topic ? `${choice.subjectName} · ${choice.topic}` : choice.subjectName);

export function PracticePage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'weak' ? 'weak' : 'practise';
  const [running, setRunning] = useState<Running | null>(null);
  const start = useStartPractice();

  function begin(choice: PracticeChoice, count: number) {
    start.mutate(sessionRequest(choice, count), {
      onSuccess: (response) =>
        setRunning((current) => ({ round: (current?.round ?? 0) + 1, choice, count, questions: response.data.questions })),
    });
  }

  function practiseTopic(topic: WeakTopic) {
    begin({ subjectId: topic.subjectId, subjectName: topic.subject, topic: topic.topic }, 10);
  }

  function showTab(next: Tab) {
    setRunning(null);
    start.reset();
    setParams(next === 'weak' ? { tab: 'weak' } : {}, { replace: true });
  }

  const tabs: { value: Tab; label: string }[] = [
    { value: 'practise', label: 'Practise' },
    { value: 'weak', label: 'My weak topics' },
  ];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary p-6 text-white">
        <h2 className="text-xl font-semibold">Practice</h2>
        <p className="mt-1 text-sm">
          Answer questions at your own pace and see the right answer straight away. Nothing here counts towards your marks.
        </p>
      </section>

      {start.isError && (
        <Failed>
          {start.error instanceof ApiError && start.error.status === 404
            ? 'There are no practice questions for that choice yet.'
            : errorText(start.error)}
        </Failed>
      )}

      {running ? (
        <PracticeSession
          key={running.round}
          title={titleOf(running.choice)}
          questions={running.questions}
          restarting={start.isPending}
          onAgain={() => begin(running.choice, running.count)}
          onBack={() => showTab(tab)}
        />
      ) : (
        <>
          <div role="tablist" aria-label="Practice" className="flex flex-wrap gap-2">
            {tabs.map((entry) => (
              <button
                key={entry.value}
                type="button"
                role="tab"
                aria-selected={tab === entry.value}
                onClick={() => showTab(entry.value)}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium ${tab === entry.value ? 'bg-primary text-white' : 'border border-line bg-white text-ink hover:bg-primary-soft'}`}
              >
                {entry.label}
              </button>
            ))}
          </div>

          {tab === 'weak' ? (
            <WeakTopicList onPractise={practiseTopic} />
          ) : (
            <PracticeChooser starting={start.isPending} onStart={begin} />
          )}
        </>
      )}
    </div>
  );
}
