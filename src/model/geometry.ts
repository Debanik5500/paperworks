import type { Frame, PageSize } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PageSizePreset {
  key: string;
  label: string;
  width: number;
  height: number;
}

export const PAGE_SIZE_PRESETS: PageSizePreset[] = [
  { key: 'a4', label: 'A4 portrait', width: 210, height: 297 },
  { key: 'a5', label: 'A5 portrait', width: 148, height: 210 },
  { key: 'letter', label: 'US Letter', width: 216, height: 279 },
  { key: 'a3', label: 'A3 poster', width: 297, height: 420 },
  { key: 'square', label: 'Square 210', width: 210, height: 210 },
];

export const MIN_PAGE_MM = 40;
export const MAX_PAGE_MM = 1000;
export const MIN_FRAME_MM = 2;
export const PT_TO_MM = 25.4 / 72;
export const PX_PER_MM_AT_100 = 96 / 25.4;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isValidPageSize(size: PageSize): boolean {
  const ok = (n: number) => Number.isFinite(n) && n >= MIN_PAGE_MM && n <= MAX_PAGE_MM;
  return ok(size.width) && ok(size.height);
}

/** Keeps a rectangle fully inside a page of the given size, shrinking it only if it is larger than the page. */
export function clampRectToPage(rect: Rect, page: PageSize): Rect {
  const w = Math.min(rect.w, page.width);
  const h = Math.min(rect.h, page.height);
  return {
    x: clamp(rect.x, 0, page.width - w),
    y: clamp(rect.y, 0, page.height - h),
    w,
    h,
  };
}

export function frameRect(f: Frame): Rect {
  return { x: f.x, y: f.y, w: f.w, h: f.h };
}

export function boundsOf(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

/** Returns the new x/y for each rect when aligned to the bounds (selection bbox or page). */
export function alignRects(rects: Rect[], mode: AlignMode, bounds: Rect): Array<{ x: number; y: number }> {
  return rects.map((r) => {
    switch (mode) {
      case 'left':
        return { x: bounds.x, y: r.y };
      case 'right':
        return { x: bounds.x + bounds.w - r.w, y: r.y };
      case 'hcenter':
        return { x: bounds.x + (bounds.w - r.w) / 2, y: r.y };
      case 'top':
        return { x: r.x, y: bounds.y };
      case 'bottom':
        return { x: r.x, y: bounds.y + bounds.h - r.h };
      case 'vcenter':
        return { x: r.x, y: bounds.y + (bounds.h - r.h) / 2 };
    }
  });
}

export interface Guide {
  axis: 'x' | 'y';
  /** Position along the axis in mm (x for vertical guides, y for horizontal guides). */
  pos: number;
  /** Extent of the guide along the other axis in mm. */
  from: number;
  to: number;
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: Guide[];
}

/**
 * Snaps a moving rectangle to page edges/centre and to the edges/centre of other frames.
 * Only the closest candidate per axis within `threshold` mm is used.
 */
export function computeSnap(moving: Rect, others: Rect[], page: PageSize, threshold: number): SnapResult {
  const pageRect: Rect = { x: 0, y: 0, w: page.width, h: page.height };
  const targets = [pageRect, ...others];

  const xLines = (r: Rect) => [r.x, r.x + r.w / 2, r.x + r.w];
  const yLines = (r: Rect) => [r.y, r.y + r.h / 2, r.y + r.h];
  const movingX = xLines(moving);
  const movingY = yLines(moving);

  let bestX: { d: number; pos: number; target: Rect } | null = null;
  let bestY: { d: number; pos: number; target: Rect } | null = null;

  for (const t of targets) {
    for (const tx of xLines(t)) {
      for (const mx of movingX) {
        const d = tx - mx;
        if (Math.abs(d) <= threshold && (!bestX || Math.abs(d) < Math.abs(bestX.d))) {
          bestX = { d, pos: tx, target: t };
        }
      }
    }
    for (const ty of yLines(t)) {
      for (const my of movingY) {
        const d = ty - my;
        if (Math.abs(d) <= threshold && (!bestY || Math.abs(d) < Math.abs(bestY.d))) {
          bestY = { d, pos: ty, target: t };
        }
      }
    }
  }

  const dx = bestX ? bestX.d : 0;
  const dy = bestY ? bestY.d : 0;
  const snapped: Rect = { x: moving.x + dx, y: moving.y + dy, w: moving.w, h: moving.h };
  const guides: Guide[] = [];

  if (bestX) {
    // Show the guide only for lines that now coincide exactly with the snapped rectangle.
    const span = boundsOf([snapped, bestX.target]);
    guides.push({ axis: 'x', pos: bestX.pos, from: span!.y, to: span!.y + span!.h });
  }
  if (bestY) {
    const span = boundsOf([snapped, bestY.target]);
    guides.push({ axis: 'y', pos: bestY.pos, from: span!.x, to: span!.x + span!.w });
  }
  return { dx, dy, guides };
}
