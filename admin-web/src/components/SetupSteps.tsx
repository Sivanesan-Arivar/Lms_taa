import { Check } from 'lucide-react';

export interface SetupStep {
  label: string;
  done: boolean;
}

/** A short checklist of what is left before students can see a course or an assessment. */
export function SetupSteps({ title, steps }: { title: string; steps: SetupStep[] }) {
  const next = steps.findIndex((step) => !step.done);
  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-label={title}>
      <h2 className="text-sm font-semibold text-ink">
        {title}{' '}
        <span className="font-normal text-muted">
          {next === -1 ? '· all done' : `· step ${next + 1} of ${steps.length}`}
        </span>
      </h2>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => (
          <li
            key={step.label}
            aria-current={index === next ? 'step' : undefined}
            className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm ${
              step.done
                ? 'border-transparent bg-success-soft text-success'
                : index === next
                  ? 'border-primary bg-primary-soft font-medium text-primary-strong'
                  : 'border-line text-muted'
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                step.done ? 'bg-success text-white' : index === next ? 'bg-primary text-white' : 'bg-canvas text-muted'
              }`}
            >
              {step.done ? <Check size={14} aria-hidden="true" /> : index + 1}
            </span>
            {step.label}
            <span className="sr-only">{step.done ? ' (done)' : ' (to do)'}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
