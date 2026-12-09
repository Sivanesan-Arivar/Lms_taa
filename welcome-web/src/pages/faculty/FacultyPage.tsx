// The Faculty page: a card per teacher, filtered by subject when there are several.
import { useState } from 'react';
import { FilterChips } from '../../components/FilterChips';
import type { SiteContent } from '../../contracts';
import { distinct } from '../../lib/distinct';
import { EmptyNote, PageHero, PageUnavailable, SitePageShell } from '../landing';
import { FacultyCard } from './FacultyCard';

export function FacultyPage({ content }: { content: SiteContent }) {
  const { faculty } = content;
  const [subject, setSubject] = useState<string | null>(null);

  if (!faculty.visible) {
    return (
      <SitePageShell content={content} current="faculty">
        <PageUnavailable />
      </SitePageShell>
    );
  }

  const subjects = distinct(faculty.items.map((member) => member.subject));
  const members = subject ? faculty.items.filter((member) => member.subject.trim() === subject) : faculty.items;

  return (
    <SitePageShell content={content} current="faculty">
      <PageHero value={faculty} />
      <section aria-label="Teachers" className="mx-auto max-w-6xl px-4 py-14">
        {faculty.items.length === 0 ? (
          <EmptyNote>Our teachers will be introduced here soon.</EmptyNote>
        ) : (
          <>
            {subjects.length >= 2 && (
              <div className="mb-10">
                <FilterChips label="Filter by subject" options={subjects} value={subject} onChange={setSubject} />
              </div>
            )}
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {members.map((member, index) => (
                <li key={`${member.name}-${index}`}>
                  <FacultyCard member={member} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </SitePageShell>
  );
}
