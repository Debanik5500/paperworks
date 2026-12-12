// Left panel: saved-document library (open / delete / new / samples / import) and page thumbnails.
import type { LibraryEntry } from '../storage/db';
import type { Publication } from '../model/types';
import { PageView } from './PageView';

const THUMB_WIDTH_PX = 96;

interface SidebarProps {
  library: LibraryEntry[];
  currentId: string;
  pub: Publication;
  pageIndex: number;
  onOpen: (id: string) => void;
  onDeleteDoc: (id: string) => void;
  onNewDoc: () => void;
  onResetSamples: () => void;
  onImport: (file: File) => void;
  onSelectPage: (index: number) => void;
  onAddPage: () => void;
  onRemovePage: () => void;
}

export function Sidebar(props: SidebarProps) {
  const { library, currentId, pub, pageIndex, onOpen, onDeleteDoc, onNewDoc, onResetSamples, onImport, onSelectPage, onAddPage, onRemovePage } = props;
  const thumbPpm = THUMB_WIDTH_PX / pub.pageSize.width;
  return (
    <aside className="sidebar" aria-label="Documents and pages">
      <section>
        <h2>Documents</h2>
        <div className="row buttons">
          <button type="button" data-testid="new-doc" onClick={onNewDoc}>New</button>
          <button type="button" data-testid="reset-samples" onClick={onResetSamples}>Reset to samples</button>
        </div>
        <label className="file-button">
          Import project file
          <input
            type="file"
            data-testid="import-file"
            accept=".json,.paperworks.json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImport(file);
              e.target.value = '';
            }}
          />
        </label>
        <ul className="library" data-testid="library">
          {library.map((entry) => (
            <li key={entry.id} className={entry.id === currentId ? 'current' : ''}>
              <button type="button" className="doc-open" data-testid="library-open" data-doc-id={entry.id} onClick={() => onOpen(entry.id)}>
                <strong>{entry.title}</strong>
                <span className="kind">
                  {entry.pageCount} {entry.pageCount === 1 ? 'page' : 'pages'}
                </span>
              </button>
              <button type="button" className="icon danger" aria-label={`Delete ${entry.title}`} data-testid="library-delete" data-doc-id={entry.id} onClick={() => onDeleteDoc(entry.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Pages</h2>
        <ol className="thumbs" data-testid="thumbnails">
          {pub.pages.map((page, i) => (
            <li key={page.id}>
              <button type="button" className={`thumb${i === pageIndex ? ' current' : ''}`} data-testid="thumbnail" aria-label={`Page ${i + 1}`} onClick={() => onSelectPage(i)}>
                <PageView page={page} size={pub.pageSize} ppm={thumbPpm} />
              </button>
              <span className="thumb-label">{i + 1}</span>
            </li>
          ))}
        </ol>
        <div className="row buttons">
          <button type="button" data-testid="add-page" onClick={onAddPage}>Add page</button>
          <button type="button" data-testid="remove-page" onClick={onRemovePage} disabled={pub.pages.length <= 1}>Remove page</button>
        </div>
      </section>
    </aside>
  );
}
