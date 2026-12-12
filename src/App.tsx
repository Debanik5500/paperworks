import { useEffect, useReducer, useRef, useState, type ChangeEvent } from 'react';
import { Editor } from './components/Editor';
import { Inspector } from './components/Inspector';
import { PrintPreview } from './components/PrintPreview';
import { Sidebar } from './components/Sidebar';
import { ppmForZoom } from './render/units';
import { buildPrintHtml } from './export/printHtml';
import { PAGE_SIZE_PRESETS, PX_PER_MM_AT_100, clamp, clampRectToPage, type Guide } from './model/geometry';
import { addFrame, addPage, duplicateFrames, mapFrame, moveFrames, newImageFrame, newId, newPublication, newShapeFrame, newTextFrame, removeFrames, removePage } from './model/ops';
import { historyReducer, initHistory } from './model/history';
import { isSafeImageSrc, parseProjectFile, serializeProjectFile } from './model/validate';
import { buildSamples } from './samples/samples';
import {
  deletePublication,
  listPublications,
  loadPublication,
  openPaperWorks,
  resetToSamples,
  savePublication,
  seedIfEmpty,
  type LibraryEntry,
  type PaperWorksDatabase,
} from './storage/db';
import type { Publication } from './model/types';

const SAVE_DELAY_MS = 500;
const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const SAMPLE_HARBOR = 'sample-harbor-notes';

type Notice = { kind: 'ok' | 'error'; messages: string[] } | null;

const now = () => new Date().toISOString();
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'publication';

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the file'));
    reader.readAsDataURL(file);
  });
}

function imageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error('The image could not be decoded'));
    img.src = src;
  });
}

export function App() {
  const [hist, dispatch] = useReducer(historyReducer, undefined, () =>
    initHistory(newPublication('Untitled publication', PAGE_SIZE_PRESETS[0], now())),
  );
  const pub = hist.present;
  const [db, setDb] = useState<PaperWorksDatabase | null>(null);
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [selection, setSelection] = useState<string[]>([]);
  const [draft, setDraft] = useState<Publication | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [zoom, setZoom] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [saveLabel, setSaveLabel] = useState('Loading...');
  const [notice, setNotice] = useState<Notice>(null);
  const [showPreview, setShowPreview] = useState(false);
  const versionRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  const page = clamp(pageIndex, 0, pub.pages.length - 1);
  const shown = draft ?? pub;
  const liveSelection = selection.filter((id) => pub.pages[page].frames.some((f) => f.id === id));
  const ppm = ppmForZoom(zoom);

  // ----- persistence -------------------------------------------------------
  async function persist(target: Publication, version: number) {
    if (!db) return;
    setSaveLabel('Saving...');
    try {
      await savePublication(db, target, now());
      if (versionRef.current === version) {
        setDirty(false);
        setSaveLabel(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
      }
      setLibrary(await listPublications(db));
    } catch (err) {
      setSaveLabel('Not saved');
      setNotice({ kind: 'error', messages: [`Save failed: ${(err as Error).message}`] });
    }
  }

  function scheduleSave(target: Publication) {
    versionRef.current += 1;
    const version = versionRef.current;
    setDirty(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void persist(target, version);
    }, SAVE_DELAY_MS);
  }

  function cancelPendingSave() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }

  async function flushPending() {
    if (!dirty) return;
    cancelPendingSave();
    await persist(pub, versionRef.current);
  }

  // ----- history-aware edits ----------------------------------------------
  function commit(next: Publication, key?: string) {
    dispatch({ type: 'commit', pub: next, key });
    scheduleSave(next);
  }

  function apply(fn: (p: Publication) => Publication, key?: string) {
    try {
      commit(fn(pub), key);
    } catch (err) {
      setNotice({ kind: 'error', messages: [(err as Error).message] });
    }
  }

  function undo() {
    const next = historyReducer(hist, { type: 'undo' });
    if (next === hist) return;
    dispatch({ type: 'undo' });
    scheduleSave(next.present);
  }

  function redo() {
    const next = historyReducer(hist, { type: 'redo' });
    if (next === hist) return;
    dispatch({ type: 'redo' });
    scheduleSave(next.present);
  }

  // ----- document management ----------------------------------------------
  function loadIntoEditor(doc: Publication) {
    dispatch({ type: 'replace', pub: doc });
    setDraft(null);
    setGuides([]);
    setPageIndex(0);
    setSelection([]);
    setDirty(false);
    versionRef.current += 1;
    setSaveLabel('Saved');
  }

  async function openDoc(id: string) {
    if (!db) return;
    try {
      await flushPending();
      const doc = await loadPublication(db, id);
      if (!doc) throw new Error('That publication no longer exists');
      loadIntoEditor(doc);
      setNotice(null);
    } catch (err) {
      setNotice({ kind: 'error', messages: [(err as Error).message] });
    }
  }

  async function createDoc(title: string, doc?: Publication) {
    if (!db) return;
    await flushPending();
    const fresh = doc ?? newPublication(title, PAGE_SIZE_PRESETS[0], now());
    const saved = await savePublication(db, fresh, now());
    loadIntoEditor(saved);
    setLibrary(await listPublications(db));
  }

  async function deleteDoc(id: string) {
    if (!db) return;
    if (id === pub.id) cancelPendingSave();
    await deletePublication(db, id);
    const entries = await listPublications(db);
    setLibrary(entries);
    if (id === pub.id) {
      if (entries[0]) await openDoc(entries[0].id);
      else await createDoc('Untitled publication');
    }
    setNotice({ kind: 'ok', messages: ['Publication deleted.'] });
  }

  async function resetSamples() {
    if (!db) return;
    cancelPendingSave();
    await resetToSamples(db, buildSamples());
    setLibrary(await listPublications(db));
    await openDoc(SAMPLE_HARBOR);
    setNotice({ kind: 'ok', messages: ['Restored the two sample publications.'] });
  }

  async function importFile(file: File) {
    if (!db) return;
    try {
      const parsed = parseProjectFile(await file.text());
      if (!parsed.ok) {
        setNotice({ kind: 'error', messages: ['Import failed:', ...parsed.errors] });
        return;
      }
      let doc = parsed.value;
      if (await loadPublication(db, doc.id)) doc = { ...doc, id: newId('pub') };
      await flushPending();
      await savePublication(db, doc, now());
      loadIntoEditor(doc);
      setLibrary(await listPublications(db));
      setNotice({ kind: 'ok', messages: [`Imported "${doc.title}" (${doc.pages.length} pages).`] });
    } catch (err) {
      setNotice({ kind: 'error', messages: [`Import failed: ${(err as Error).message}`] });
    }
  }

  // ----- boot ---------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const database = await openPaperWorks();
        await seedIfEmpty(database, buildSamples());
        const entries = await listPublications(database);
        if (cancelled) return;
        setDb(database);
        setLibrary(entries);
        setSaveLabel('Saved');
        if (entries[0]) {
          const doc = await loadPublication(database, entries[0].id);
          if (doc && !cancelled) loadIntoEditor(doc);
        }
      } catch (err) {
        if (!cancelled) {
          setSaveLabel('Not saved');
          setNotice({ kind: 'error', messages: [`Local storage is unavailable (${(err as Error).message}). Changes will not persist.`] });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----- page-level actions -------------------------------------------------
  function addItem(kind: 'text' | 'rect' | 'ellipse') {
    const { width, height } = pub.pageSize;
    const frame =
      kind === 'text'
        ? newTextFrame((width - 80) / 2, (height - 30) / 2)
        : newShapeFrame(kind === 'rect' ? 'rect' : 'ellipse', (width - 50) / 2, (height - 50) / 2);
    apply((p) => addFrame(p, page, frame));
    setSelection([frame.id]);
    if (kind === 'text') setTimeout(() => textAreaRef.current?.focus(), 0);
  }

  async function addImage(file: File) {
    try {
      if (!IMAGE_TYPES.includes(file.type)) throw new Error('Choose a PNG, JPEG, GIF or WebP image');
      if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be 3 MB or smaller');
      const src = await readAsDataUrl(file);
      if (!isSafeImageSrc(src)) throw new Error('That image could not be embedded');
      const { w: nw, h: nh } = await imageSize(src);
      const w = Math.min(70, pub.pageSize.width);
      const rect = clampRectToPage({ x: (pub.pageSize.width - w) / 2, y: (pub.pageSize.height - (w * nh) / nw) / 2, w, h: (w * nh) / nw }, pub.pageSize);
      const frame = newImageFrame(src, file.name.replace(/\.[^.]+$/, '').slice(0, 300) || 'Image', rect.x, rect.y, rect.w, rect.h);
      apply((p) => addFrame(p, page, frame));
      setSelection([frame.id]);
    } catch (err) {
      setNotice({ kind: 'error', messages: [(err as Error).message] });
    }
  }

  async function replaceImage(frameId: string, file: File) {
    try {
      if (!IMAGE_TYPES.includes(file.type)) throw new Error('Choose a PNG, JPEG, GIF or WebP image');
      if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be 3 MB or smaller');
      const src = await readAsDataUrl(file);
      if (!isSafeImageSrc(src)) throw new Error('That image could not be embedded');
      apply((p) => mapFrame(p, page, frameId, (f) => (f.kind === 'image' ? { ...f, src, alt: file.name.slice(0, 300) } : f)));
    } catch (err) {
      setNotice({ kind: 'error', messages: [(err as Error).message] });
    }
  }

  function deleteSelection() {
    if (liveSelection.length === 0) return;
    apply((p) => removeFrames(p, page, liveSelection));
    setSelection([]);
  }

  function duplicateSelection() {
    if (liveSelection.length === 0) return;
    try {
      const { pub: next, newIds } = duplicateFrames(pub, page, liveSelection);
      commit(next);
      setSelection(newIds);
    } catch (err) {
      setNotice({ kind: 'error', messages: [(err as Error).message] });
    }
  }

  function zoomBy(step: number) {
    const i = ZOOM_LEVELS.findIndex((z) => z >= zoom - 1e-6);
    const base = i === -1 ? ZOOM_LEVELS.length - 1 : i;
    const target = clamp(base + step, 0, ZOOM_LEVELS.length - 1);
    setZoom(ZOOM_LEVELS[target]);
  }

  function fitZoom() {
    const el = canvasRef.current;
    if (!el) return;
    const fit = Math.min((el.clientWidth - 48) / (pub.pageSize.width * PX_PER_MM_AT_100), (el.clientHeight - 48) / (pub.pageSize.height * PX_PER_MM_AT_100));
    setZoom(clamp(Math.floor(fit * 100) / 100, 0.25, 3));
  }

  // Fit newly opened documents to the window so the whole page is visible at first glance.
  useEffect(() => {
    fitZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pub.id]);

  // ----- keyboard -----------------------------------------------------------
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && key === 'd') {
        e.preventDefault();
        duplicateSelection();
      } else if (mod && key === 's') {
        e.preventDefault();
        void flushPending();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && liveSelection.length > 0) {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === 'Escape') {
        setSelection([]);
      } else if (e.key.startsWith('Arrow') && liveSelection.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const [dx, dy] = e.key === 'ArrowLeft' ? [-step, 0] : e.key === 'ArrowRight' ? [step, 0] : e.key === 'ArrowUp' ? [0, -step] : [0, step];
        commit(moveFrames(pub, page, liveSelection, dx, dy), `nudge:${liveSelection.join()}`);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ----- export -------------------------------------------------------------
  const exportHtml = () => download(`${slugify(pub.title)}.print.html`, 'text/html', buildPrintHtml(pub));
  const exportJson = () => download(`${slugify(pub.title)}.paperworks.json`, 'application/json', serializeProjectFile(pub));

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">PaperWorks</div>
        <div className="toolbar-group" role="toolbar" aria-label="Insert">
          <button type="button" data-testid="add-text" onClick={() => addItem('text')}>Text</button>
          <label className="file-button" data-testid="add-image-label">
            Image
            <input
              type="file"
              data-testid="add-image-input"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                const file = e.target.files?.[0];
                if (file) void addImage(file);
                e.target.value = '';
              }}
            />
          </label>
          <button type="button" data-testid="add-rect" onClick={() => addItem('rect')}>Rectangle</button>
          <button type="button" data-testid="add-ellipse" onClick={() => addItem('ellipse')}>Ellipse</button>
        </div>
        <div className="toolbar-group">
          <button type="button" data-testid="undo" onClick={undo} disabled={hist.past.length === 0}>Undo</button>
          <button type="button" data-testid="redo" onClick={redo} disabled={hist.future.length === 0}>Redo</button>
        </div>
        <div className="toolbar-group">
          <button type="button" data-testid="zoom-out" onClick={() => zoomBy(-1)} aria-label="Zoom out">−</button>
          <span className="zoom-label" data-testid="zoom-label">{zoomPercent}%</span>
          <button type="button" data-testid="zoom-in" onClick={() => zoomBy(1)} aria-label="Zoom in">+</button>
          <button type="button" data-testid="zoom-fit" onClick={fitZoom}>Fit</button>
        </div>
        <div className="toolbar-group grow">
          <button type="button" data-testid="save" onClick={() => { cancelPendingSave(); void persist(pub, versionRef.current); }} disabled={!db}>Save</button>
          <button type="button" data-testid="export-json" onClick={exportJson}>Export project</button>
          <button type="button" data-testid="export-html" onClick={exportHtml}>Export print HTML</button>
          <button type="button" data-testid="print-preview-open" onClick={() => setShowPreview(true)}>Print preview</button>
        </div>
        <span className="save-status" data-testid="save-status" role="status">
          {dirty ? 'Unsaved changes' : saveLabel}
        </span>
      </header>

      {notice && (
        <div className={`notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'} data-testid="notice">
          {notice.messages.map((m, i) => (
            <div key={i}>{m}</div>
          ))}
          <button type="button" className="icon" onClick={() => setNotice(null)} aria-label="Dismiss message">×</button>
        </div>
      )}

      <div className="workspace">
        <Sidebar
          library={library}
          currentId={pub.id}
          pub={pub}
          pageIndex={page}
          onOpen={(id) => void openDoc(id)}
          onDeleteDoc={(id) => void deleteDoc(id)}
          onNewDoc={() => void createDoc('Untitled publication')}
          onResetSamples={() => void resetSamples()}
          onImport={(file) => void importFile(file)}
          onSelectPage={(i) => {
            setPageIndex(i);
            setSelection([]);
          }}
          onAddPage={() => {
            try {
              commit(addPage(pub, page));
              setPageIndex(page + 1);
              setSelection([]);
            } catch (err) {
              setNotice({ kind: 'error', messages: [(err as Error).message] });
            }
          }}
          onRemovePage={() => {
            try {
              commit(removePage(pub, page));
              setPageIndex(Math.max(0, page - 1));
              setSelection([]);
            } catch (err) {
              setNotice({ kind: 'error', messages: [(err as Error).message] });
            }
          }}
        />

        <main className="canvas" ref={canvasRef} aria-label="Page canvas">
          <div className="canvas-inner">
            <p className="page-caption" data-testid="page-caption">
              Page {page + 1} of {pub.pages.length} · {pub.pageSize.width} × {pub.pageSize.height} mm
            </p>
            <Editor
              shown={shown}
              committed={pub}
              pageIndex={page}
              selection={liveSelection}
              ppm={ppm}
              guides={guides}
              onSelect={setSelection}
              onDraft={(next, g) => {
                setDraft(next);
                setGuides(g);
              }}
              onCommit={(next) => commit(next)}
              onEditText={(id) => {
                setSelection([id]);
                setTimeout(() => textAreaRef.current?.focus(), 0);
              }}
            />
          </div>
        </main>

        <Inspector
          pub={shown}
          pageIndex={page}
          selection={liveSelection}
          apply={apply}
          onSelect={setSelection}
          onDeleteSelection={deleteSelection}
          onDuplicateSelection={duplicateSelection}
          onReplaceImage={(id, file) => void replaceImage(id, file)}
          textAreaRef={textAreaRef}
        />
      </div>

      {showPreview && <PrintPreview html={buildPrintHtml(pub)} title={pub.title} onClose={() => setShowPreview(false)} onDownload={exportHtml} />}
    </div>
  );
}
