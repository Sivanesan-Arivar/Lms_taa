// Choosing what to practise: a subject, maybe one topic, and how many questions.
import { BookOpenCheck, Play } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, Failed, Loading } from '../../components/Status';
import { PRACTICE_SIZES, type PracticeCatalog } from '../../contracts';
import { card, primaryButton } from '../../lib/styles';
import type { PracticeChoice } from './practice';
import { usePracticeCatalog } from './queries';

type CatalogSubject = PracticeCatalog['subjects'][number];
const keyOf = (subject: CatalogSubject) => subject.id ?? 'general';

interface ChooserProps {
  starting: boolean;
  onStart: (choice: PracticeChoice, count: number) => void;
}

export function PracticeChooser({ starting, onStart }: ChooserProps) {
  const { data, isPending, isError } = usePracticeCatalog();
  const [subjectKey, setSubjectKey] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState<number>(10);

  if (isPending) return <Loading />;
  if (isError) return <Failed>The practice questions could not be loaded. Try again shortly.</Failed>;

  const subjects = data.data.subjects;
  if (subjects.length === 0) {
    return (
      <EmptyState icon={BookOpenCheck} title="No practice questions yet">
        Your teachers have not opened any questions for practice yet. Check back soon.
      </EmptyState>
    );
  }

  const subject = subjects.find((entry) => keyOf(entry) === subjectKey) ?? null;

  function pick(entry: CatalogSubject) {
    setSubjectKey(keyOf(entry));
    setTopic('');
  }

  return (
    <div className="space-y-5">
      <section className={`${card} p-5`} aria-labelledby="choose-subject">
        <h3 id="choose-subject" className="text-base font-semibold text-ink">
          1. Choose a subject
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.map((entry) => {
            const chosen = subject !== null && keyOf(entry) === keyOf(subject);
            return (
              <button
                key={keyOf(entry)}
                type="button"
                aria-pressed={chosen}
                onClick={() => pick(entry)}
                className={`rounded-2xl border p-4 text-left ${chosen ? 'border-primary bg-primary-soft' : 'border-line bg-white hover:border-primary'}`}
              >
                <span className="block text-sm font-semibold text-ink">{entry.name}</span>
                <span className="block text-xs text-muted">
                  {entry.questionCount} {entry.questionCount === 1 ? 'question' : 'questions'} · {entry.topics.length}{' '}
                  {entry.topics.length === 1 ? 'topic' : 'topics'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {subject && (
        <section className={`${card} space-y-4 p-5`} aria-labelledby="choose-set">
          <h3 id="choose-set" className="text-base font-semibold text-ink">
            2. Choose a topic and how many questions
          </h3>
          <label className="block text-sm text-ink">
            Topic
            <select
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              className="mt-1 block w-full max-w-sm rounded-lg border border-line bg-white px-3 py-2 text-sm"
            >
              <option value="">All topics ({subject.questionCount})</option>
              {subject.topics.map((entry) => (
                <option key={entry.name} value={entry.name}>
                  {entry.name} ({entry.questionCount})
                </option>
              ))}
            </select>
          </label>

          <fieldset>
            <legend className="text-sm text-ink">Number of questions</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {PRACTICE_SIZES.map((size) => (
                <label
                  key={size}
                  className={`cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium ${count === size ? 'bg-primary text-white' : 'border border-line bg-white text-ink hover:bg-primary-soft'}`}
                >
                  <input
                    type="radio"
                    name="practice-size"
                    value={size}
                    checked={count === size}
                    onChange={() => setCount(size)}
                    className="sr-only"
                  />
                  {size}
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            disabled={starting}
            onClick={() => onStart({ subjectId: subject.id, subjectName: subject.name, topic: topic || null }, count)}
            className={`${primaryButton} inline-flex items-center gap-2`}
          >
            <Play size={16} aria-hidden="true" /> {starting ? 'Starting…' : 'Start practice'}
          </button>
        </section>
      )}
    </div>
  );
}
