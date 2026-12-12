// Modal that shows the exact print/export HTML in an iframe at true page size.
import { useRef } from 'react';

interface PrintPreviewProps {
  html: string;
  title: string;
  onClose: () => void;
  onDownload: () => void;
}

export function PrintPreview({ html, title, onClose, onDownload }: PrintPreviewProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Print preview" data-testid="print-preview">
      <div className="modal">
        <header>
          <h2>Print preview: {title}</h2>
          <div className="row buttons">
            <button type="button" data-testid="preview-print" onClick={() => frame.current?.contentWindow?.print()}>
              Print / Save as PDF
            </button>
            <button type="button" data-testid="preview-download" onClick={onDownload}>Download HTML</button>
            <button type="button" data-testid="preview-close" onClick={onClose}>Close</button>
          </div>
        </header>
        <iframe ref={frame} title="Print preview pages" data-testid="preview-frame" srcDoc={html} className="preview-frame" />
      </div>
    </div>
  );
}
