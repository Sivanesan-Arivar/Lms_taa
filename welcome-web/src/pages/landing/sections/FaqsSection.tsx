// Frequently asked questions as expandable panels.
import { Plus } from 'lucide-react';
import type { SiteContent } from '../../../contracts';
import { SectionHeading } from '../SectionHeading';

export function FaqsSection({ faqs }: { faqs: SiteContent['faqs'] }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <SectionHeading value={faqs} />
      <div className="mt-8 space-y-3">
        {faqs.items.map((item) => (
          <details key={item.question} className="site-faq rounded-2xl border border-line bg-white px-5 py-4">
            <summary className="flex items-center justify-between gap-4 text-[15px] font-semibold text-ink">
              {item.question}
              <span className="site-faq-mark flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary transition-transform">
                <Plus size={16} aria-hidden="true" />
              </span>
            </summary>
            <p className="mt-3 text-sm text-muted">{item.answer}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
