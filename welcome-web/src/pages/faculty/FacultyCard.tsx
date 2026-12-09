// One teacher's card: photo or initials, name, subject, qualification, experience and a short bio.
import { Briefcase, GraduationCap } from 'lucide-react';
import type { SiteContent } from '../../contracts';
import { initials } from '../../lib/initials';

export type FacultyMember = SiteContent['faculty']['items'][number];

export function FacultyCard({ member }: { member: FacultyMember }) {
  return (
    <article className="site-card flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white">
      <div className="relative aspect-[4/3] bg-primary-soft">
        {member.photoUrl ? (
          <img
            src={member.photoUrl}
            alt={`Photo of ${member.name}`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="site-band flex h-full w-full items-center justify-center">
            <span aria-hidden="true" className="flex h-24 w-24 items-center justify-center rounded-full bg-white/15 text-3xl font-semibold text-white ring-4 ring-white/25">
              {initials(member.name)}
            </span>
          </div>
        )}
        {member.subject && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white px-3 py-1 text-xs font-semibold text-accent shadow-md">
            {member.subject}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-ink">{member.name}</h3>
        {(member.qualification || member.experience) && (
          <ul className="mt-2 space-y-1.5 text-sm text-ink">
            {member.qualification && (
              <li className="flex items-start gap-2">
                <GraduationCap size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
                <span>{member.qualification}</span>
              </li>
            )}
            {member.experience && (
              <li className="flex items-start gap-2">
                <Briefcase size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
                <span>{member.experience}</span>
              </li>
            )}
          </ul>
        )}
        {member.bio && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted">{member.bio}</p>}
      </div>
    </article>
  );
}
