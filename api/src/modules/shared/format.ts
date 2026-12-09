// Conversions between stored values and API shapes: calendar dates, instants and people.
import type { Person } from '../../contracts/index.js';

export const DAY_MS = 86_400_000;

/** A YYYY-MM-DD calendar date as midnight UTC. */
export const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
export const fromDate = (value: Date) => value.toISOString().slice(0, 10);
export const iso = (value: Date | null) => (value ? value.toISOString() : null);

export const toPerson = (member: { id: string; user: { fullName: string; email: string } }): Person => ({
  membershipId: member.id,
  fullName: member.user.fullName,
  email: member.user.email,
});
