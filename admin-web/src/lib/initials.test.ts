import { describe, expect, it } from 'vitest';
import { initials } from './initials';

describe('avatar initials', () => {
  it('uses the first and last word, letters only', () => {
    expect(initials('Jane Cooper')).toBe('JC');
    expect(initials('Platform Administrator (preview)')).toBe('PP');
    expect(initials('  priya  ')).toBe('P');
    expect(initials('Ünal Öztürk')).toBe('ÜÖ');
    expect(initials('(1)')).toBe('');
  });
});
