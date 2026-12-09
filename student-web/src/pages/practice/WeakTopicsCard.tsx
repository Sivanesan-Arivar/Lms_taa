// Dashboard card: the student's three weakest topics, linking to the revision list.
import { Link } from 'react-router-dom';
import { card } from '../../lib/styles';
import { AccuracyBar } from './WeakTopicList';
import { splitTopics } from './practice';
import { useWeakTopics } from './queries';

export function WeakTopicsCard() {
  const { data } = useWeakTopics();
  const weak = data ? splitTopics(data.data).weak.slice(0, 3) : [];
  // Nothing to say until there is a weak topic; loading and failures stay quiet on the dashboard.
  if (weak.length === 0) return null;

  return (
    <section className={`${card} p-5`} aria-labelledby="weak-topics-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="weak-topics-card" className="text-base font-semibold text-ink">
          Topics to revise
        </h2>
        <Link to="/practice?tab=weak" className="text-sm font-medium text-primary-strong hover:underline">
          See all and practise
        </Link>
      </div>
      <ul className="mt-3 space-y-3">
        {weak.map((topic) => (
          <li key={`${topic.subjectId ?? ''}|${topic.topic}`} className="space-y-1">
            <p className="text-sm text-ink">
              <span className="font-medium">{topic.topic}</span> <span className="text-xs text-muted">· {topic.subject}</span>
            </p>
            <AccuracyBar topic={topic} />
          </li>
        ))}
      </ul>
    </section>
  );
}
