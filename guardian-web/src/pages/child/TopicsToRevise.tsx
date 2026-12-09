// The child's topics to revise: how often they answer each topic right in marked tests and
// practice, weakest first. Read-only for the parent.
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import { Empty } from '../../components/Empty';
import { weakTopicListResponseSchema, type WeakTopic } from '../../contracts';
import { card } from '../../lib/styles';

const barColour = (accuracy: number, weak: boolean) => (weak ? 'bg-danger' : accuracy >= 80 ? 'bg-success' : 'bg-primary');

function sourceText(topic: WeakTopic): string {
  const parts: string[] = [];
  if (topic.fromTests > 0) parts.push(`${topic.fromTests} from tests`);
  if (topic.fromPractice > 0) parts.push(`${topic.fromPractice} from practice`);
  return parts.join(' · ');
}

function TopicRow({ topic }: { topic: WeakTopic }) {
  const value = Math.max(0, Math.min(100, Math.round(topic.accuracy)));
  const source = sourceText(topic);
  return (
    <li className="space-y-2 px-5 py-3" aria-label={`${topic.topic}, ${topic.subject}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-ink">{topic.topic}</span>
          <span className="block text-xs text-muted">
            {topic.subject} · {topic.correct} of {topic.answered} right
            {source ? ` · ${source}` : ''}
          </span>
        </span>
        {topic.weak && (
          <span className="rounded-full bg-danger-soft px-3 py-1 text-xs font-medium text-danger">To revise</span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
          <div className={`h-full rounded-full ${barColour(value, topic.weak)}`} style={{ width: `${value}%` }} />
        </div>
        <span className={`w-11 text-right text-sm font-semibold tabular-nums ${topic.weak ? 'text-danger' : 'text-ink'}`}>
          {value}%
        </span>
      </div>
    </li>
  );
}

export function TopicsToRevise({ childId }: { childId: string }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ['child-weak-topics', childId],
    queryFn: ({ signal }) => apiGet(`/guardian/children/${childId}/weak-topics`, weakTopicListResponseSchema, { signal }),
    retry: false,
  });
  const topics = data?.data ?? [];

  return (
    <section className={card} aria-labelledby="topics-title">
      <h2 id="topics-title" className="px-5 pt-5 text-base font-semibold text-ink">
        Topics to revise
      </h2>
      <p className="px-5 pt-1 text-sm text-muted">
        How often each topic is answered correctly in marked tests and practice, weakest first.
      </p>
      {isPending && <p className="px-5 py-4 text-sm text-muted">Loading…</p>}
      {isError && (
        <p role="alert" className="mx-5 my-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          The topics could not be loaded. Try again shortly.
        </p>
      )}
      {data && topics.length === 0 && <Empty>Nothing to show yet: no marked tests or practice answers.</Empty>}
      {topics.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {topics.map((topic) => (
            <TopicRow key={`${topic.subjectId ?? ''}|${topic.topic}`} topic={topic} />
          ))}
        </ul>
      )}
    </section>
  );
}
