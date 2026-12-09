// Formatting helpers for admission dates and phone links.

export const formatDay = (value: string | null) =>
  value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';
export const today = () => new Date().toLocaleDateString('en-CA');
export const telHref = (phone: string) => {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${/^\d{10}$/.test(digits) ? `+91${digits}` : digits}`;
};
