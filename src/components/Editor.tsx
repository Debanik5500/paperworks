// Page canvas interactions: select, multi-select, move with snapping guides, and resize.
// Drags are previewed through `onDraft` and turned into one history entry on release.
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { computeSnap, frameRect, MIN_FRAME_MM, type Guide, type Rect } from '../model/geometry';
import { moveFrames, resizeFrame } from '../model/ops';
import type { Publication } from '../model/types';
import { PageView } from './PageView';

export const SNAP_PX = 6;
const DRAG_START_PX = 3;

interface EditorProps {
  /** Publication as shown (includes any live drag preview). */
  shown: Publication;
  /** Last committed publication; drags start from it. */
  committed: Publication;
  pageIndex: number;
  selection: string[];
  ppm: number;
  guides: Guide[];
  onSelect: (ids: string[]) => void;
  onDraft: (pub: Publication | null, guides: Guide[]) => void;
  onCommit: (pub: Publication) => void;
  onEditText: (id: string) => void;
}

interface DragState {
  mode: 'move' | 'resize';
  ids: string[];
  primary: string;
  startX: number;
  startY: number;
  origin: Rect;
  base: Publication;
  moved: boolean;
}

export function Editor(props: EditorProps) {
  const { shown, committed, pageIndex, selection, ppm, guides, onSelect, onDraft, onCommit, onEditText } = props;
  const drag = useRef<DragState | null>(null);
  const latest = useRef<Publication | null>(null);
  const page = shown.pages[pageIndex];
  const selectedFrames = page.frames.filter((f) => selection.includes(f.id));
  const handleFrame = selectedFrames.length === 1 ? selectedFrames[0] : null;

  function startDrag(e: ReactPointerEvent<HTMLDivElement>, mode: DragState['mode'], ids: string[], primary: string) {
    const frame = committed.pages[pageIndex].frames.find((f) => f.id === primary);
    if (!frame) return;
    drag.current = { mode, ids, primary, startX: e.clientX, startY: e.clientY, origin: frameRect(frame), base: committed, moved: false };
    latest.current = null;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (handleFrame && target.closest('[data-testid="resize-handle"]')) {
      startDrag(e, 'resize', [handleFrame.id], handleFrame.id);
      return;
    }
    const id = target.closest<HTMLElement>('[data-frame-id]')?.dataset.frameId;
    if (!id) {
      if (!e.shiftKey) onSelect([]);
      return;
    }
    let next: string[];
    if (e.shiftKey) next = selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id];
    else next = selection.includes(id) ? selection : [id];
    if (next.join() !== selection.join()) onSelect(next);
    if (next.includes(id)) startDrag(e, 'move', next, id);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const px = e.clientX - d.startX;
    const py = e.clientY - d.startY;
    if (!d.moved) {
      if (Math.hypot(px, py) < DRAG_START_PX) return;
      d.moved = true;
    }
    const dx = px / ppm;
    const dy = py / ppm;
    if (d.mode === 'resize') {
      const next = resizeFrame(d.base, pageIndex, d.primary, Math.max(MIN_FRAME_MM, d.origin.w + dx), Math.max(MIN_FRAME_MM, d.origin.h + dy));
      latest.current = next;
      onDraft(next, []);
      return;
    }
    const others = d.base.pages[pageIndex].frames.filter((f) => !d.ids.includes(f.id)).map(frameRect);
    const snap = computeSnap({ ...d.origin, x: d.origin.x + dx, y: d.origin.y + dy }, others, d.base.pageSize, SNAP_PX / ppm);
    const next = moveFrames(d.base, pageIndex, d.ids, dx + snap.dx, dy + snap.dy);
    latest.current = next;
    onDraft(next, snap.guides);
  }

  function finishDrag() {
    const d = drag.current;
    drag.current = null;
    const result = latest.current;
    latest.current = null;
    onDraft(null, []);
    if (!d || !d.moved || !result) return;
    const before = JSON.stringify(d.base.pages[pageIndex].frames);
    if (JSON.stringify(result.pages[pageIndex].frames) !== before) onCommit(result);
  }

  return (
    <PageView
      testId="editor-page"
      page={page}
      size={shown.pageSize}
      ppm={ppm}
      selection={selection}
      guides={guides}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-frame-id]');
        if (el?.dataset.kind === 'text' && el.dataset.frameId) onEditText(el.dataset.frameId);
      }}
    >
      {handleFrame && (
        <div
          data-testid="resize-handle"
          className="resize-handle"
          style={{ left: (handleFrame.x + handleFrame.w) * ppm, top: (handleFrame.y + handleFrame.h) * ppm }}
        />
      )}
    </PageView>
  );
}
