// Pure, immutable operations on a Publication. Every function returns a new object,
// so the history reducer can store snapshots without copying.
import {
  alignRects,
  boundsOf,
  clampRectToPage,
  frameRect,
  type AlignMode,
  type Rect,
} from './geometry';
import type { Frame, ImageFrame, Page, PageSize, Publication, ShapeFrame, TextFrame, TextStyle } from './types';

export const MAX_PAGES = 200;
export const MAX_FRAMES_PER_PAGE = 500;

let idCounter = 0;
export function newId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}${idCounter}`;
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'serif',
  sizePt: 12,
  bold: false,
  italic: false,
  align: 'left',
  lineHeight: 1.35,
  color: '#1d1d1b',
};

export function newPublication(title: string, pageSize: PageSize, now: string): Publication {
  return {
    id: newId('pub'),
    title,
    pageSize: { ...pageSize },
    pages: [{ id: newId('page'), frames: [] }],
    createdAt: now,
    updatedAt: now,
  };
}

export function newTextFrame(x: number, y: number, content = 'Type here'): TextFrame {
  return { id: newId('frame'), kind: 'text', name: 'Text', x, y, w: 80, h: 30, content, style: { ...DEFAULT_TEXT_STYLE } };
}

export function newImageFrame(src: string, alt: string, x: number, y: number, w = 60, h = 45): ImageFrame {
  return { id: newId('frame'), kind: 'image', name: 'Image', x, y, w, h, src, alt, fit: 'cover' };
}

export function newShapeFrame(shape: ShapeFrame['shape'], x: number, y: number): ShapeFrame {
  return {
    id: newId('frame'),
    kind: 'shape',
    name: shape === 'rect' ? 'Rectangle' : 'Ellipse',
    x,
    y,
    w: 50,
    h: 50,
    shape,
    fill: '#e8d9c0',
    stroke: '#1d1d1b',
    strokeWidth: 0.5,
  };
}

function withPage(pub: Publication, pageIndex: number, fn: (page: Page) => Page, now?: string): Publication {
  const page = pub.pages[pageIndex];
  if (!page) throw new RangeError(`No page at index ${pageIndex}`);
  const pages = pub.pages.slice();
  pages[pageIndex] = fn(page);
  return { ...pub, pages, ...(now ? { updatedAt: now } : {}) };
}

export function findFrame(pub: Publication, pageIndex: number, frameId: string): Frame | undefined {
  return pub.pages[pageIndex]?.frames.find((f) => f.id === frameId);
}

export function addFrame(pub: Publication, pageIndex: number, frame: Frame): Publication {
  return withPage(pub, pageIndex, (p) => {
    if (p.frames.length >= MAX_FRAMES_PER_PAGE) throw new RangeError('Page already has the maximum number of frames');
    return { ...p, frames: [...p.frames, frame] };
  });
}

/** Applies `fn` to the frame with the given id; the frame keeps its z-position. */
export function mapFrame(pub: Publication, pageIndex: number, frameId: string, fn: (f: Frame) => Frame): Publication {
  return withPage(pub, pageIndex, (p) => ({ ...p, frames: p.frames.map((f) => (f.id === frameId ? fn(f) : f)) }));
}

export function removeFrames(pub: Publication, pageIndex: number, ids: string[]): Publication {
  const set = new Set(ids);
  return withPage(pub, pageIndex, (p) => ({ ...p, frames: p.frames.filter((f) => !set.has(f.id)) }));
}

/** Duplicates the frames offset by 5 mm, placed directly above their originals. */
export function duplicateFrames(pub: Publication, pageIndex: number, ids: string[]): { pub: Publication; newIds: string[] } {
  const page = pub.pages[pageIndex];
  const newIds: string[] = [];
  const copies: Frame[] = [];
  for (const f of page.frames) {
    if (!ids.includes(f.id)) continue;
    const id = newId('frame');
    newIds.push(id);
    copies.push({ ...f, id, name: `${f.name} copy`, x: f.x + 5, y: f.y + 5 });
  }
  if (copies.length === 0) return { pub, newIds };
  const clamped = copies.map((c) => ({ ...c, ...clampRectToPage(frameRect(c), pub.pageSize) }));
  return { pub: withPage(pub, pageIndex, (p) => ({ ...p, frames: [...p.frames, ...clamped] })), newIds };
}

export function moveFrames(pub: Publication, pageIndex: number, ids: string[], dx: number, dy: number): Publication {
  const set = new Set(ids);
  return withPage(pub, pageIndex, (p) => ({
    ...p,
    frames: p.frames.map((f) => {
      if (!set.has(f.id)) return f;
      const r = clampRectToPage({ x: f.x + dx, y: f.y + dy, w: f.w, h: f.h }, pub.pageSize);
      return { ...f, x: r.x, y: r.y };
    }),
  }));
}

export function resizeFrame(pub: Publication, pageIndex: number, id: string, w: number, h: number): Publication {
  return mapFrame(pub, pageIndex, id, (f) => {
    const r = clampRectToPage({ x: f.x, y: f.y, w, h }, pub.pageSize);
    return { ...f, x: r.x, y: r.y, w: r.w, h: r.h };
  });
}

/**
 * Z-order change for the selected frames.
 * front/back move them to the top/bottom keeping their relative order.
 * forward/backward swap each selected frame with its neighbour when that neighbour is not selected.
 */
export function reorderFrames(pub: Publication, pageIndex: number, ids: string[], op: 'front' | 'back' | 'forward' | 'backward'): Publication {
  const set = new Set(ids);
  return withPage(pub, pageIndex, (p) => {
    const frames = p.frames.slice();
    if (op === 'front') return { ...p, frames: [...frames.filter((f) => !set.has(f.id)), ...frames.filter((f) => set.has(f.id))] };
    if (op === 'back') return { ...p, frames: [...frames.filter((f) => set.has(f.id)), ...frames.filter((f) => !set.has(f.id))] };
    if (op === 'forward') {
      for (let i = frames.length - 2; i >= 0; i--) {
        if (set.has(frames[i].id) && !set.has(frames[i + 1].id)) [frames[i], frames[i + 1]] = [frames[i + 1], frames[i]];
      }
    } else {
      for (let i = 1; i < frames.length; i++) {
        if (set.has(frames[i].id) && !set.has(frames[i - 1].id)) [frames[i], frames[i - 1]] = [frames[i - 1], frames[i]];
      }
    }
    return { ...p, frames };
  });
}

/** Aligns the selection to its own bounding box, or to the page when only one frame is selected. */
export function alignFrames(pub: Publication, pageIndex: number, ids: string[], mode: AlignMode): Publication {
  const page = pub.pages[pageIndex];
  const selected = page.frames.filter((f) => ids.includes(f.id));
  if (selected.length === 0) return pub;
  const rects = selected.map(frameRect);
  const bounds: Rect =
    selected.length === 1 ? { x: 0, y: 0, w: pub.pageSize.width, h: pub.pageSize.height } : boundsOf(rects)!;
  const positions = alignRects(rects, mode, bounds);
  const byId = new Map(selected.map((f, i) => [f.id, positions[i]]));
  return withPage(pub, pageIndex, (p) => ({
    ...p,
    frames: p.frames.map((f) => {
      const pos = byId.get(f.id);
      if (!pos) return f;
      const r = clampRectToPage({ x: pos.x, y: pos.y, w: f.w, h: f.h }, pub.pageSize);
      return { ...f, x: r.x, y: r.y };
    }),
  }));
}

export function addPage(pub: Publication, afterIndex: number): Publication {
  if (pub.pages.length >= MAX_PAGES) throw new RangeError(`A publication can have at most ${MAX_PAGES} pages`);
  const pages = pub.pages.slice();
  pages.splice(afterIndex + 1, 0, { id: newId('page'), frames: [] });
  return { ...pub, pages };
}

export function removePage(pub: Publication, index: number): Publication {
  if (pub.pages.length <= 1) throw new RangeError('A publication needs at least one page');
  return { ...pub, pages: pub.pages.filter((_, i) => i !== index) };
}

/** Changes the page size; frames that would fall outside are moved back inside the page. */
export function setPageSize(pub: Publication, size: PageSize): Publication {
  return {
    ...pub,
    pageSize: { width: size.width, height: size.height },
    pages: pub.pages.map((p) => ({
      ...p,
      frames: p.frames.map((f) => ({ ...f, ...clampRectToPage(frameRect(f), size) })),
    })),
  };
}

export function setTextStyle(frame: TextFrame, patch: Partial<TextStyle>): TextFrame {
  return { ...frame, style: { ...frame.style, ...patch } };
}
