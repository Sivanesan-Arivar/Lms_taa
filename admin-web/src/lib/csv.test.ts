import { describe, expect, it } from 'vitest';
import { csvCell, fileSafe, toCsv } from './csv';

describe('CSV export', () => {
  it('quotes commas, quotes and line breaks, and keeps numbers as numbers', () => {
    expect(toCsv([['Name', 'Score'], ['R, Kavya', -1], ['Say "hi"', 4.5]])).toBe('Name,Score\r\n"R, Kavya",-1\r\n"Say ""hi""",4.5');
  });

  it('stops text from being read as a spreadsheet formula', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+91 98765')).toBe("'+91 98765");
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell(null)).toBe('');
  });

  it('makes safe file names', () => {
    expect(fileSafe('NEET mock 1 / Physics')).toBe('neet-mock-1-physics');
  });
});
