import { describe, expect, it } from 'vitest';
import { toRecords } from '../lib/sheet';
import { questionImport, studentImport } from './ImportDialog';

const rowsOf = (spec: typeof questionImport) =>
  toRecords(spec.template.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))))).map(spec.toRow);

describe('import templates', () => {
  it('turns the question template into question bank rows', () => {
    const [single, multiple, trueFalse, numeric, written] = rowsOf(questionImport);
    expect(single).toEqual({
      type: 'SINGLE_CHOICE',
      text: 'SI unit of force?',
      points: 4,
      negativePoints: 1,
      topic: 'Laws of motion',
      subject: 'Physics',
      options: ['Joule', 'Newton', 'Watt', 'Pascal'],
      correct: [1],
    });
    expect(multiple).toMatchObject({ type: 'MULTIPLE_CHOICE', correct: [0, 2] });
    expect(trueFalse).toMatchObject({ type: 'TRUE_FALSE', correct: [0] });
    expect(numeric).toMatchObject({ type: 'NUMERIC', numericAnswer: 9.8, tolerance: 0.05 });
    expect(written).toMatchObject({ type: 'SHORT_TEXT', points: 5, negativePoints: 0 });
  });

  it('turns the student template into student rows, leaving out empty passwords', () => {
    expect(rowsOf(studentImport)[0]).toEqual({ fullName: 'Kavya R', email: 'kavya.r@example.org', className: 'NEET 2027 A', password: undefined });
  });
});
