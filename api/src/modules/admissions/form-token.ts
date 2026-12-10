// Spam protection for the website's admission form: a signed, timed token handed out with the
// form. An application is accepted only with a genuine token that is old enough (a person
// takes time to fill the form in) and not too old. Nothing is stored.
import { createHmac, randomBytes } from 'node:crypto';
import { safeEqual } from '../../lib/tokens.js';
import { invalid } from '../shared/errors.js';

/** A form left open longer than this must be reloaded. */
const MAX_AGE_MS = 24 * 60 * 60_000;

export interface FormTokens {
  /** A new token for a form shown now. */
  issue(now?: number): string;
  /** Throws a 400 unless the token is genuine, at least the minimum age and not expired. */
  check(token: string | undefined, now?: number): void;
}

/**
 * Tokens are signed with a key made when the API starts, so a restart asks open forms to be
 * reloaded. minFillMs is the shortest time between showing the form and sending it.
 */
export function formTokens(minFillMs: number, key: Buffer = randomBytes(32)): FormTokens {
  const sign = (issuedAt: string) => createHmac('sha256', key).update(`admission-form-v1.${issuedAt}`).digest('base64url');
  const expired = () => invalid('This form has expired. Reload the page and fill it in again.');

  return {
    issue(now = Date.now()) {
      const issuedAt = String(now);
      return `${issuedAt}.${sign(issuedAt)}`;
    },
    check(token, now = Date.now()) {
      const [issuedAt, signature, extra] = (token ?? '').split('.');
      if (!issuedAt || !signature || extra !== undefined || !/^\d{1,15}$/.test(issuedAt)) throw expired();
      if (!safeEqual(signature, sign(issuedAt))) throw expired();
      const age = now - Number(issuedAt);
      if (age > MAX_AGE_MS || age < 0) throw expired();
      if (age < minFillMs) throw invalid('That was very quick. Please check the form, then send it again.');
    },
  };
}
