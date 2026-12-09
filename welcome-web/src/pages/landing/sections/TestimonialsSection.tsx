// The testimonial quotes.
import { Quote } from 'lucide-react';
import type { SiteContent } from '../../../contracts';
import { SectionHeading } from '../SectionHeading';

export function TestimonialsSection({ testimonials }: { testimonials: SiteContent['testimonials'] }) {
  return (
    <div className="bg-canvas">
      <div className="mx-auto max-w-6xl px-4 py-16">
        <SectionHeading value={testimonials} />
        <ul className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.items.map((item) => (
            <li
              key={`${item.name}-${item.quote.slice(0, 24)}`}
              className="site-card rounded-2xl border border-line bg-white p-6"
            >
              <figure>
                <Quote size={26} aria-hidden="true" className="text-accent" />
                <blockquote className="mt-3 text-sm text-ink">{item.quote}</blockquote>
                <figcaption className="mt-4 text-sm">
                  <span className="font-semibold text-ink">{item.name}</span>
                  {item.role && <span className="block text-xs text-muted">{item.role}</span>}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
