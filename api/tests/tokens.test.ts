import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';
import { deriveCsrfToken, generateToken, hashToken, safeEqual } from '../src/lib/tokens.js';
import { sessionCookieOptions } from '../src/middleware/auth.js';

describe('tokens', () => {
  it('generates distinct 256-bit URL-safe tokens', () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('hashes a token to something that is not the token', () => {
    const token = generateToken();
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
  });

  it('derives a stable CSRF token that differs per session', () => {
    const one = generateToken();
    const two = generateToken();
    expect(deriveCsrfToken(one)).toBe(deriveCsrfToken(one));
    expect(deriveCsrfToken(one)).not.toBe(deriveCsrfToken(two));
    expect(deriveCsrfToken(one)).not.toBe(one);
  });

  it('compares strings without throwing on different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('passwords', () => {
  it('stores an Argon2id hash and verifies only the right password', async () => {
    const hash = await hashPassword('a long enough password');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'a long enough password')).toBe(true);
    expect(await verifyPassword(hash, 'a different password')).toBe(false);
  });

  it('treats a malformed stored hash as a failed verification', async () => {
    expect(await verifyPassword('not-a-hash', 'anything')).toBe(false);
  });
});

describe('session cookie', () => {
  const base = { DATABASE_URL: 'postgresql://unused' };

  it('is HttpOnly, SameSite=Lax and Secure by default in production', () => {
    const options = sessionCookieOptions(loadEnv({ ...base, NODE_ENV: 'production' }));
    expect(options).toMatchObject({ httpOnly: true, sameSite: 'lax', secure: true, path: '/' });
    expect(options.domain).toBeUndefined();
  });

  it('can drop Secure for plain-HTTP local use and take a shared parent domain', () => {
    const options = sessionCookieOptions(
      loadEnv({ ...base, NODE_ENV: 'production', COOKIE_SECURE: 'false', COOKIE_DOMAIN: '.example.org' }),
    );
    expect(options.secure).toBe(false);
    expect(options.domain).toBe('.example.org');
  });
});
