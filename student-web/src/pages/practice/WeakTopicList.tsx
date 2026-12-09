// The student's revision list: topics to work on first, then the ones going well.
import { ListChecks, Play } from 'lucide-react';
import { EmptyState, Failed, Loading } from '../../components/Status';
import type { WeakTopic } from '../../contracts';
import { card } from '../../lib/styles';
import { accuracyColour, sourceText, splitTopics } from './practice';
import { useWeakTopics } from './queries';

export function AccuracyBar({ topic }: { topic: WeakTopic }) {
  const value = Math.max(0, Math.min(100, Math.round(topic.accuracy)));
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
        <div className={`h-full rounded-full ${accuracyColour(value, topic.weak)}`} style={{ width: `${value}%` }} />
      </div>
      <span className={`w-11 text-right text-sm font-semibold tabular-nums ${topic.weak ? 'text-danger' : 'text-ink'}`}>
        {value}%
      </span>
    </div>
  );
}

function TopicRow({ topic, onPractise }: { topic: WeakTopic; onPractise: (topic: WeakTopic) => void }) {
  return (
    <li className="space-y-2 py-3" aria-label={`${topic.topic}, ${topic.subject}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{topic.topic}</p>
          <p className="text-xs text-muted">
            {topic.subject} · {topic.correct} of {topic.answered} right
            {sourceText(topic) ? ` · ${sourceText(topic)}` : ''}
          </p>
        </div>
        {topic.practiceQuestions > 0 && (
          <button
            type="button"
            onClick={() => onPractise(topic)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft"
          >
            <Play size={14} aria-hidden="true" /> Practise this topic
            <span className="sr-only">: {topic.topic}</span>
          </button>
        )}
      </div>
      <AccuracyBar topic={topic} />
    </li>
  );
}

export function WeakTopicList({ onPractise }: { onPractise: (topic: WeakTopic) => void }) {
  const { data, isPending, isError } = useWeakTopics();
  if (isPending) return <Loading />;
  if (isError) return <Failed>Your topics could not be loaded. Try again shortly.</Failed>;

  const { weak, strong } = splitTopics(data.data);
  if (weak.length === 0 && strong.length === 0) {
    return (
      <EmptyState icon={ListChecks} title="Nothing to show yet">
        Once your tests are marked or you have practised a few questions, the topics to revise appear here.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-5">
      <section className={`${card} p-5`} aria-labelledby="topics-to-revise">
        <h3 id="topics-to-revise" className="text-base font-semibold text-ink">
          Topics to revise
        </h3>
        <p className="mt-1 text-sm text-muted">Weakest first. Practise these to lift your marks.</p>
        {weak.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No weak topics at the moment. Well done.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {weak.map((topic) => (
              <TopicRow key={`${topic.subjectId ?? ''}|${topic.topic}`} topic={topic} onPractise={onPractise} />
            ))}
          </ul>
        )}
      </section>

      {strong.length > 0 && (
        <section className={`${card} p-5`} aria-labelledby="doing-well">
          <h3 id="doing-well" className="text-base font-semibold text-ink">
            Doing well
          </h3>
          <ul className="mt-2 divide-y divide-line">
            {strong.map((topic) => (
              <TopicRow key={`${topic.subjectId ?? ''}|${topic.topic}`} topic={topic} onPractise={onPractise} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
