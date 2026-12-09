// Queries and session checks shared by the management pages.
import { useQuery } from '@tanstack/react-query';
import { listAll } from '../../api/resources';
import { activeMembership } from '../../config/portals';
import { academicYearSchema, memberSchema } from '../../contracts';
import { useSession } from '../../session/SessionProvider';

export function useYearOptions() {
  const { data } = useQuery({
    queryKey: ['academic-years'],
    queryFn: ({ signal }) => listAll('/academic-years', academicYearSchema, signal),
    retry: false,
  });
  return (data?.rows ?? []).map((year) => ({ value: year.id, label: year.name }));
}

/** Only an academy administrator may change academic records; teachers read them. */
export function useCanWrite() {
  return activeMembership(useSession())?.role === 'ACADEMY_ADMIN';
}

export function useMemberOptions(role: 'STUDENT' | 'GUARDIAN' | 'TEACHER', enabled = true) {
  const { data } = useQuery({
    queryKey: ['members', role],
    queryFn: ({ signal }) => listAll(`/members?role=${role}`, memberSchema, signal),
    retry: false,
    enabled,
  });
  return (data?.rows ?? [])
    .filter((member) => member.status === 'ACTIVE')
    .map((member) => ({ value: member.id, label: `${member.fullName} (${member.email})` }));
}
