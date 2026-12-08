import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useState } from 'react';
import { ApiError, apiSend } from '../api/client';
import { importResultResponseSchema, MAX_IMPORT_ROWS, type ImportResult } from '../contracts';
import { downloadCsv, type Cell } from '../lib/csv';
import { readTable, toRecords } from '../lib/sheet';
import { Modal, ModalActions } from './Modal';
import { smallButton } from './ResourceSection';
import { showToast } from './Toaster';

export interface ImportSpec {
  /** For example "Import students". */
  title: string;
  description: string;
  /** API path, for example "/members/import". */
  path: string;
  /** Lists to refresh afterwards. */
  refresh: readonly (readonly unknown[])[];
  /** The template: headings, then example rows. */
  template: Cell[][];
  templateName: string;
  /** One spreadsheet row (keyed by simplified heading) to what the API expects. */
  toRow: (record: Record<string, string>) => unknown;
  /** How a row is shown in the preview. */
  preview: (record: Record<string, string>) => string;
}

const primaryButton =
  'inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-strong disabled:opacity-50';

/** Choose an Excel or CSV file, check what will be added, then add it and see what happened to each row. */
export function ImportDialog({ spec, onClose }: { spec: ImportSpec; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [records, setRecords] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [readError, setReadError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const send = useMutation({
    mutationFn: (rows: unknown[]) => apiSend('POST', spec.path, { rows }, importResultResponseSchema),
    onSuccess: async (response) => {
      setResult(response.data);
      showToast(`${response.data.created} added${response.data.skipped ? `, ${response.data.skipped} skipped` : ''}`);
      await Promise.all(spec.refresh.map((key) => queryClient.invalidateQueries({ queryKey: key })));
    },
  });

  async function choose(file: File | undefined) {
    if (!file) return;
    setReadError(null);
    setResult(null);
    setFileName(file.name);
    try {
      const rows = toRecords(await readTable(file));
      if (rows.length === 0) throw new Error('The file has no rows under its headings.');
      if (rows.length > MAX_IMPORT_ROWS) throw new Error(`At most ${MAX_IMPORT_ROWS} rows at a time; this file has ${rows.length}.`);
      setRecords(rows);
    } catch (error) {
      setRecords(null);
      setReadError(error instanceof Error ? error.message : 'This file could not be read. Save it as .xlsx or .csv and try again.');
    }
  }

  return (
    <Modal title={spec.title} description={spec.description} onClose={onClose} busy={send.isPending} size="lg">
      {!result && (
        <div className="space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink">
            <li>
              Download the template, fill it in Excel (one row each) and save it.{' '}
              <button type="button" onClick={() => downloadCsv(spec.templateName, spec.template)} className={`${smallButton} ml-1`}>
                <Download size={14} aria-hidden="true" /> Template
              </button>
            </li>
            <li>Choose the file below (.xlsx or .csv), check the preview, then import.</li>
          </ol>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line px-4 py-8 text-center hover:border-primary hover:bg-primary-soft">
            <FileSpreadsheet size={28} aria-hidden="true" className="text-primary" />
            <span className="text-sm font-medium text-ink">{fileName || 'Choose an Excel or CSV file'}</span>
            <input
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="sr-only"
              aria-label="Spreadsheet to import"
              onChange={(event) => void choose(event.target.files?.[0])}
            />
          </label>
          {readError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {readError}
            </p>
          )}
          {records && (
            <div>
              <p className="text-sm font-medium text-ink">
                {records.length} {records.length === 1 ? 'row' : 'rows'} found. First {Math.min(5, records.length)}:
              </p>
              <ol className="mt-2 divide-y divide-line rounded-xl border border-line text-sm">
                {records.slice(0, 5).map((record, index) => (
                  <li key={index} className="truncate px-3 py-2 text-ink">
                    <span className="text-muted">{index + 1}.</span> {spec.preview(record)}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {send.isError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {send.error instanceof ApiError ? send.error.message : 'The import did not go through. Try again.'}
            </p>
          )}
          <ModalActions>
            <button type="button" onClick={onClose} disabled={send.isPending} className={smallButton}>
              Cancel
            </button>
            <button
              type="button"
              disabled={!records || send.isPending}
              onClick={() => records && send.mutate(records.map(spec.toRow))}
              className={primaryButton}
            >
              <Upload size={16} aria-hidden="true" /> {send.isPending ? 'Importing…' : `Import ${records?.length ?? ''} rows`}
            </button>
          </ModalActions>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <p role="status" className="rounded-xl bg-success-soft px-4 py-3 text-sm text-ink">
            <strong>{result.created}</strong> added · <strong>{result.skipped}</strong> skipped
          </p>
          {result.skipped > 0 && (
            <div>
              <p className="text-sm font-medium text-ink">Rows that were skipped (row numbers as in your file, after the headings):</p>
              <ul className="mt-2 max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line text-sm">
                {result.rows
                  .filter((row) => row.status === 'SKIPPED')
                  .map((row) => (
                    <li key={row.row} className="px-3 py-2">
                      <span className="font-medium text-ink">Row {row.row}:</span> <span className="text-danger">{row.message}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <ModalActions>
            <button type="button" onClick={onClose} className={primaryButton}>
              Done
            </button>
          </ModalActions>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- What each import expects

const blankToUndefined = (value: string | undefined) => (value && value.trim() !== '' ? value.trim() : undefined);
const numberOr = (value: string | undefined, fallback?: number) => {
  const cleaned = blankToUndefined(value)?.replace(',', '.');
  if (cleaned === undefined) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

export const studentImport: ImportSpec = {
  title: 'Import students',
  description: 'Add many students at once from Excel. Without a password, each is emailed a link to set their own.',
  path: '/members/import',
  refresh: [['members'], ['classes']],
  templateName: 'students-template',
  template: [
    ['Full name', 'Email', 'Class', 'Password'],
    ['Kavya R', 'kavya.r@example.org', 'NEET 2027 A', ''],
    ['Arun S', 'arun.s@example.org', 'JEE 2027', ''],
  ],
  toRow: (record) => ({
    fullName: record.fullname ?? record.name ?? '',
    email: record.email ?? '',
    className: blankToUndefined(record.class ?? record.classname),
    password: blankToUndefined(record.password),
  }),
  preview: (record) => `${record.fullname ?? record.name ?? '?'} · ${record.email ?? '?'}${record.class ? ` · ${record.class}` : ''}`,
};

const TYPE_WORDS: Record<string, string> = {
  single: 'SINGLE_CHOICE',
  singlechoice: 'SINGLE_CHOICE',
  mcq: 'SINGLE_CHOICE',
  multiple: 'MULTIPLE_CHOICE',
  multiplechoice: 'MULTIPLE_CHOICE',
  truefalse: 'TRUE_FALSE',
  tf: 'TRUE_FALSE',
  numeric: 'NUMERIC',
  numerical: 'NUMERIC',
  integer: 'NUMERIC',
  written: 'SHORT_TEXT',
  shorttext: 'SHORT_TEXT',
};
const OPTION_KEYS = ['optiona', 'optionb', 'optionc', 'optiond', 'optione', 'optionf'];

export const questionImport: ImportSpec = {
  title: 'Import questions',
  description: 'Add many questions to the question bank from Excel: choice, true/false, numerical and written.',
  path: '/questions/import',
  refresh: [['questions']],
  templateName: 'questions-template',
  template: [
    ['Type', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct', 'Marks', 'Negative marks', 'Margin', 'Subject', 'Topic'],
    ['single', 'SI unit of force?', 'Joule', 'Newton', 'Watt', 'Pascal', 'B', 4, 1, '', 'Physics', 'Laws of motion'],
    ['multiple', 'Which are noble gases?', 'Neon', 'Nitrogen', 'Argon', 'Oxygen', 'A,C', 4, 1, '', 'Chemistry', 'Periodic table'],
    ['truefalse', 'Mitochondria make ATP.', '', '', '', '', 'True', 4, 1, '', 'Biology', 'Cell biology'],
    ['numeric', 'Acceleration due to gravity in m/s² (one decimal)?', '', '', '', '', 9.8, 4, 1, 0.05, 'Physics', 'Gravitation'],
    ['written', 'Explain Newton’s first law.', '', '', '', '', '', 5, 0, '', 'Physics', 'Laws of motion'],
  ],
  toRow: (record) => {
    const type = TYPE_WORDS[(record.type ?? '').toLowerCase().replace(/[^a-z]/g, '')] ?? record.type;
    const correctText = (record.correct ?? '').trim();
    const options = OPTION_KEYS.map((key) => record[key] ?? '').filter((value) => value !== '');
    const letters = correctText
      .toUpperCase()
      .split(/[\s,;/]+/)
      .filter(Boolean)
      .map((letter) => letter.charCodeAt(0) - 65);
    return {
      type,
      text: record.question ?? '',
      points: numberOr(record.marks, 1),
      negativePoints: numberOr(record.negativemarks, 0),
      topic: blankToUndefined(record.topic),
      subject: blankToUndefined(record.subject),
      ...(type === 'TRUE_FALSE' ? { correct: [/^(t|true|yes|1)$/i.test(correctText) ? 0 : 1] } : {}),
      ...(type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE' ? { options, correct: letters } : {}),
      ...(type === 'NUMERIC' ? { numericAnswer: numberOr(correctText), tolerance: numberOr(record.margin, 0) } : {}),
    };
  },
  preview: (record) => `${record.type ?? '?'} · ${record.question ?? '?'}${record.correct ? ` · answer ${record.correct}` : ''}`,
};
