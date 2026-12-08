import { readSheet } from 'read-excel-file/browser';

/** A spreadsheet as rows of text, the first row being the column headings. */
export type Table = string[][];

const cellText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
};

/** Splits CSV text into rows, honouring quoted cells with commas, quotes and line breaks. */
export function parseCsv(text: string): Table {
  const rows: Table = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value !== ''));
}

/** Reads the first sheet of an .xlsx file, or a .csv file, as rows of text. */
export async function readTable(file: File): Promise<Table> {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') return parseCsv(await file.text());
  const data = await readSheet(file);
  return data
    .map((row) => row.map(cellText))
    .filter((cells) => cells.some((value) => value !== ''));
}

/** Turns rows into records keyed by heading (lower case, spaces and punctuation ignored). */
export function toRecords(table: Table): Record<string, string>[] {
  const [headings, ...rows] = table;
  if (!headings) return [];
  const keys = headings.map((heading) => heading.toLowerCase().replace(/[^a-z0-9]/g, ''));
  return rows.map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? ''])));
}
