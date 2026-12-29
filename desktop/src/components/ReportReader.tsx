import React, { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { ExecutiveReport } from '../types';

/** The whole report as a page to read. The PDF is made from the same page. */
export function ReportReader({ roomId, report, onClose, onNotify }: { roomId: string; report: ExecutiveReport; onClose: () => void; onNotify: (msg: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const el = dialog.current!;
    if (!el.open) el.showModal();
    window.nateroAPI.reports.open({ roomId, reportId: report.id }).then((res) => (res.ok && res.url ? setUrl(res.url) : setError(res.error || 'This report could not be opened.')), (err) => setError(err.message));
  }, [roomId, report.id]);

  const save = async () => {
    setSaving(true);
    const res = await window.nateroAPI.reports.savePdf({ roomId, reportId: report.id }).catch((err: Error) => ({ ok: false, error: err.message, path: undefined }));
    setSaving(false);
    if (!res.ok) onNotify(res.error || 'The PDF was not saved.');
    else if (res.path) onNotify(`Saved: ${res.path}`);
  };

  return (
    <dialog ref={dialog} className="report-reader" aria-label={report.title} onClose={onClose}>
      <div className="report-reader__bar">
        <strong>{report.title}</strong>
        <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={save}>
          <Download size={16} /> {saving ? 'Making the PDF…' : 'Save as PDF'}
        </button>
        <button type="button" className="icon-btn" aria-label="Close the report" onClick={() => dialog.current?.close()}>
          <X size={18} />
        </button>
      </div>
      {error ? <div className="preview-error-card" role="alert">{error}</div> : url ? <iframe src={url} title={report.title} sandbox="allow-popups allow-popups-to-escape-sandbox" /> : <p role="status">Opening the report…</p>}
    </dialog>
  );
}
