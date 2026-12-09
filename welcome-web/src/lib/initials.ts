// A person's initials, for avatars when there is no photo.

/** Up to two capital letters: "Priya Raman" gives "PR". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
