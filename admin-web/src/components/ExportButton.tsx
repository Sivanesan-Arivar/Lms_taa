import { FileDown } from 'lucide-react';
import { useState } from 'react';
import { downloadCsv, type Cell } from '../lib/csv';
import { smallButton } from './ResourceSection';
import { showToast } from './Toaster';

/** Loads the rows when pressed (so the list is complete, not just the page on screen) and downloads them for Excel. */
export function ExportButton({ fileName, load, label = 'Export to Excel' }: { fileName: string; load: () => Promise<Cell[][]>; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={smallButton}
      onClick={async () => {
        setBusy(true);
        try {
          const rows = await load();
          downloadCsv(fileName, rows);
          showToast(`${Math.max(rows.length - 1, 0)} rows exported`);
        } catch {
          showToast('The export did not work. Try again.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <FileDown size={14} aria-hidden="true" /> {busy ? 'Exporting…' : label}
    </button>
  );
}
