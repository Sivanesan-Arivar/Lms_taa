import { describe, expect, it } from 'vitest';
import { parseCsv, toRecords } from './sheet';

describe('reading spreadsheets', () => {
  it('reads CSV with quoted commas, quotes and blank lines', () => {
    const table = parseCsv('\uFEFFFull name,Email\r\n"R, Kavya",kavya@example.org\r\n\r\n"Say ""hi""",x@example.org\n');
    expect(table).toEqual([
      ['Full name', 'Email'],
      ['R, Kavya', 'kavya@example.org'],
      ['Say "hi"', 'x@example.org'],
    ]);
  });

  it('keys rows by their heading, whatever the spacing or case', () => {
    expect(toRecords([['Full Name', 'Option A'], ['Kavya', 'Newton']])).toEqual([{ fullname: 'Kavya', optiona: 'Newton' }]);
  });
});
