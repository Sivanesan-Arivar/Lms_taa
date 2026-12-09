// Avatar initials from a person's full name.

/** Up to two initials for the avatar, for example "Jane Cooper" gives "JC". Letters only. */
export function initials(fullName: string): string {
  const words = fullName
    .replace(/[^\p{L}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
