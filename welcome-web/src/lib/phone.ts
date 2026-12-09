// Builds tel: links from the phone numbers in the site content.

/** A dialling link. Ten-digit numbers are Indian mobile numbers without the country code. */
export function telHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${/^\d{10}$/.test(digits) ? `+91${digits}` : digits}`;
}
